/**
 * 业务核心：把 REST API 与 MCP 两条通道收在同一层，供工具层（index.js）和
 * 前端（src/ui.js）共用。任何一边都不直接碰 HTTP，逻辑只写一次。
 */
import { join } from 'node:path'
import { homedir } from 'node:os'
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises'
import { AcemApi, AcemError } from './api.js'
import { readConfig, writeConfig, maskKey, readLibrary, addLibraryEntry, removeLibraryEntry, deleteFile } from './store.js'
import { McpClient, renderToolResult } from './mcp.js'
import { OAUTH, registerClient, beginAuthorization, startCallbackServer, exchangeCode, refreshToken } from './oauth.js'

export const CRED_FILE = join(homedir(), '.dsh', 'ace-music', 'credentials.json')

const MCP_MODEL = { 'acemusic1.0': 'acemusic-v1', 'acemusic1.1-preview': 'acemusic-v1.1' }
const API_MODEL = { 'acemusic-v1': 'acemusic1.0', 'acemusic-v1.1': 'acemusic1.1-preview' }

function slug(text, fallback = 'song') {
  const s = String(text ?? '').trim().replace(/[\/\\:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').slice(0, 60)
  return s || fallback
}

/** MCP 工具的返回：优先 structuredContent，其次 JSON 文本，最后把文本原样给出。 */
export function mcpResult(result) {
  const structured = result?.structuredContent ?? null
  const text = renderToolResult(result)
  let parsed = null
  if (structured === null) {
    const trimmed = text.trim()
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try { parsed = JSON.parse(trimmed) } catch { parsed = null }
    }
  }
  return { structured, parsed, text }
}

/** 从 MCP 文本里尽量抠出歌曲 id（没有 structuredContent 时的兜底）。 */
function idsFrom(text) {
  const ids = new Set()
  for (const m of String(text).matchAll(/\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/gi)) ids.add(m[1])
  for (const m of String(text).matchAll(/"(?:song_)?id"\s*:\s*"([^"]+)"/g)) ids.add(m[1])
  return [...ids]
}

export function createService({ port = 8765, log = () => {} } = {}) {
  let cachedConfig = null
  let apiClient = null
  let apiClientKey = ''
  let creds = null
  let mcpClient = null
  let loginPending = null

  async function config() {
    cachedConfig = await readConfig()
    return cachedConfig
  }
  async function cfg() { return cachedConfig ?? config() }

  async function setConfig(patch) {
    const next = await writeConfig(patch)
    cachedConfig = null
    apiClient = null
    return next
  }

  async function api() {
    const c = await cfg()
    if (!apiClient || apiClientKey !== c.apiKey + '|' + c.baseUrl) {
      apiClient = new AcemApi({ getKey: async () => (await cfg()).apiKey, baseUrl: c.baseUrl })
      apiClientKey = c.apiKey + '|' + c.baseUrl
    }
    return apiClient
  }

  // ─────────────── MCP 通道（OAuth 令牌 + Streamable HTTP） ───────────────
  async function readCreds() {
    if (creds) return creds
    try { creds = JSON.parse(await readFile(CRED_FILE, 'utf8')) } catch { creds = null }
    return creds
  }
  async function writeCreds(value) {
    await mkdir(join(homedir(), '.dsh', 'ace-music'), { recursive: true, mode: 0o700 })
    await writeFile(CRED_FILE, JSON.stringify(value, null, 2), { mode: 0o600 })
    creds = value
    mcpClient = null
  }
  async function clearCreds() {
    creds = null
    mcpClient = null
    try { await unlink(CRED_FILE) } catch { /* 本来就没有 */ }
  }

  async function accessToken() {
    const c = await readCreds()
    if (!c?.access_token && !c?.refresh_token) {
      throw Object.assign(new Error('还没有登录 ACE Music（MCP 走 OAuth），先在界面上点「登录」'), { code: 'NOT_LOGGED_IN' })
    }
    const expiring = c.expires_at && Date.now() > c.expires_at - 60_000
    if (c.access_token && !expiring) return c.access_token
    if (!c.refresh_token) throw Object.assign(new Error('登录已过期，请重新登录'), { code: 'NOT_LOGGED_IN' })
    const refreshed = await refreshToken({ refreshToken: c.refresh_token, clientId: c.client_id })
    const next = {
      ...c,
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token || c.refresh_token,
      expires_at: Date.now() + (refreshed.expires_in || 3600) * 1000,
      scope: refreshed.scope || c.scope,
    }
    await writeCreds(next)
    return next.access_token
  }

  async function mcp() {
    if (mcpClient) return mcpClient
    await accessToken()
    mcpClient = new McpClient({ url: OAUTH.resource, token: accessToken })
    return mcpClient
  }

  async function mcpCall(name, args = {}) {
    const client = await mcp()
    try {
      const result = await client.callTool(name, args)
      return mcpResult(result)
    } catch (err) {
      if (err?.code === 'UNAUTHORIZED') { mcpClient = null; creds = null }
      throw err
    }
  }

  /** 启动登录：本地起回调服务，返回授权链接；回调完成时把令牌落盘。 */
  async function login() {
    if (loginPending) return loginPending
    const server = await startCallbackServer(port)
    const clientId = await registerClient(server.redirectUri)
    const auth = beginAuthorization(clientId, server.redirectUri)
    loginPending = (async () => {
      try {
        const code = await server.waitForCode(300_000)
        const token = await exchangeCode({ code, clientId, verifier: auth.verifier, redirectUri: server.redirectUri })
        await writeCreds({
          client_id: clientId,
          access_token: token.access_token,
          refresh_token: token.refresh_token,
          expires_at: Date.now() + (token.expires_in || 3600) * 1000,
          scope: token.scope,
        })
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err?.message ?? String(err) }
      } finally {
        loginPending = null
        await server.close()
      }
    })()
    return { url: auth.url, redirectUri: server.redirectUri }
  }

  async function loginResult() {
    if (!loginPending) return { pending: false }
    return { pending: true }
  }

  // ───────────────────────────── 生成 ─────────────────────────────
  function normalizeParams(input = {}) {
    const params = {
      model: API_MODEL[input.model] || input.model || 'acemusic1.0',
      caption: String(input.caption ?? input.style ?? '').trim(),
      lyrics: String(input.lyrics ?? '').trim(),
    }
    if (input.title) params.title = String(input.title)
    if (input.instrumental) params.instrumental = true
    const dur = Number(input.duration_sec ?? input.duration ?? 0)
    if (dur >= 30) params.duration_sec = Math.min(360, Math.round(dur))
    const formats = Array.isArray(input.formats) ? input.formats : ['mp3']
    params.formats = formats.filter((f) => ['mp3', 'wav', 'flac'].includes(f))
    if (!params.formats.length) params.formats = ['mp3']
    if (input.abc && String(input.abc).trim()) params.abc = String(input.abc)
    return params
  }

  /** 解析真正要用的通道：显式指定的优先，否则看配置里的 mode。 */
  async function resolveBackend(explicit) {
    if (explicit === 'api' || explicit === 'mcp') return explicit
    const c = await cfg()
    if (c.mode === 'api' || c.mode === 'mcp') return c.mode
    return 'auto'
  }

  /**
   * 提交一次生成。返回 { backend, jobId, ids?, status, priceUsd?, note? }。
   * wait=true 时等到结束并返回完整任务。
   */
  async function generate(input, { backend: explicitBackend, wait = false, timeoutMs = 900_000, onUpdate = null } = {}) {
    const params = normalizeParams(input)
    if (!params.caption) throw new AcemError('缺少 style / caption（风格描述）', { status: 400, type: 'invalid_request' })
    let backend = await resolveBackend(explicitBackend)
    const notes = []

    const runMcp = async () => {
      const mcpParams = {
        style: params.caption,
        lyrics: params.lyrics,
        model: MCP_MODEL[params.model] || 'acemusic-v1',
      }
      if (params.title) mcpParams.title = params.title
      if (params.abc) {
        if (mcpParams.model !== 'acemusic-v1.1') throw new AcemError('ABC 谱只能用 v1.1（MCP 里是 acemusic-v1.1）', { status: 400 })
        mcpParams.score = { abc: params.abc }
      }
      if (params.duration_sec && mcpParams.model === 'acemusic-v1') mcpParams.duration_sec = params.duration_sec
      const res = await mcpCall('create_song', mcpParams)
      const payload = res.structured || res.parsed || {}
      const songs = payload.songs || payload.items || []
      let ids = songs.map((s) => s.id || s.song_id).filter(Boolean)
      if (!ids.length) ids = idsFrom(res.text)
      if (!ids.length) throw new Error('MCP 没有返回歌曲 id：' + res.text.slice(0, 300))
      return { backend: 'mcp', ids, jobId: ids.join(','), status: 'queued', priceUsd: null }
    }

    if (backend === 'mcp') {
      const job = await runMcp()
      return wait ? { ...job, ...(await waitMcp(job.ids, { timeoutMs, onUpdate })) } : job
    }

    try {
      const submitted = await api().then((a) => a.submitSong({
        model: params.model,
        caption: params.caption,
        ...(params.lyrics ? { lyrics: params.lyrics } : {}),
        ...(params.instrumental ? { instrumental: true } : {}),
        ...(params.duration_sec ? { duration_sec: params.duration_sec } : {}),
        ...(params.abc ? { abc: params.abc } : {}),
        formats: params.formats,
      }))
      const job = { backend: 'api', jobId: submitted.task_id, taskId: submitted.task_id, ids: [], status: submitted.status ?? 'queued', priceUsd: submitted.price_usd ?? null, notes }
      if (!wait) return job
      const task = await api().then((a) => a.waitForTask(submitted.task_id, { timeoutMs, onUpdate }))
      return { ...job, ...normalizeTask(task) }
    } catch (err) {
      // auto 模式下，REST 这条路的「资格类」失败都退回 MCP：
      // 402 余额不足、403 未开通/被禁用（邀请制常见）、401 key 失效。
      // 400 之类是参数问题，换通道也一样失败，所以不兜底。
      const entitlement = err?.insufficientCredit || err?.status === 401 || err?.status === 403
      if (backend === 'auto' && entitlement) {
        const has = (await readCreds())?.refresh_token
        if (has) {
          const why = err.status === 403 ? 'REST 未开通/被禁用（邀请制）'
            : err.status === 401 ? 'REST key 无效'
              : 'API 余额不足（' + (err.availableUsd ?? '0.00') + ' USD）'
          notes.push(why + '，已自动改用 MCP 订阅额度')
          const job = await runMcp()
          job.notes = notes
          return wait ? { ...job, ...(await waitMcp(job.ids, { timeoutMs, onUpdate })) } : job
        }
      }
      throw err
    }
  }

  /** 把 API 任务压成前端/工具都认的形状。 */
  function normalizeTask(task) {
    const songs = (task?.result?.songs ?? []).map((s) => ({
      audioUrl: s.audio_url,
      wavUrl: s.wav_url ?? null,
      flacUrl: s.flac_url ?? null,
      durationSec: s.duration_sec ?? null,
    }))
    return {
      status: task?.status,
      priceUsd: task?.price_usd ?? null,
      songs,
      warnings: task?.result?.warnings ?? [],
      expiresAt: task?.result?.expires_at ?? null,
      error: task?.error ?? null,
      task,
    }
  }

  /** MCP 歌曲页面公开给播放器用的音轨（浏览器能直接播，但不属于"下载"权限）。 */
  const MCP_PREVIEW = (id) => 'https://acemusic.ai/data/' + id + '.mp3'

  function mcpSongView(s) {
    return {
      id: s.id,
      title: s.title ?? null,
      status: s.status,
      durationSec: s.duration_sec ?? s.length_sec ?? null,
      pageUrl: s.song_page ?? s.page_url ?? null,
      coverUrl: s.cover_url ?? null,
      audioUrl: s.audio_url ?? (s.id ? MCP_PREVIEW(s.id) : null),
      style: s.style ?? null,
    }
  }

  /** 列出 MCP 账号里的歌（走 list_songs，一次一页）。 */
  async function mcpListSongs({ limit = 10, cursor = null } = {}) {
    const args = { limit }
    if (cursor) args.cursor = cursor
    const res = await mcpCall('list_songs', args)
    const payload = res.structured || res.parsed || null
    const list = Array.isArray(payload) ? payload : (payload?.songs ?? payload?.items ?? [])
    return { songs: list.map(mcpSongView), cursor: payload?.next_cursor ?? null }
  }

  /** MCP 的 create_song 只回 id，歌曲状态要另外轮询 get_song。 */
  async function mcpSongs(ids) {
    if (!ids?.length) return []
    const res = await mcpCall('get_song', { ids })
    const payload = res.structured || res.parsed || null
    const list = Array.isArray(payload) ? payload : (payload?.songs ?? payload?.items ?? [])
    return list.map(mcpSongView)
  }

  async function waitMcp(ids, { timeoutMs = 900_000, intervalMs = 20_000, onUpdate = null } = {}) {
    const deadline = Date.now() + timeoutMs
    let songs = []
    while (Date.now() < deadline) {
      songs = await mcpSongs(ids)
      if (onUpdate) onUpdate({ songs })
      const done = songs.length > 0 && songs.every((s) => s.status === 'ready' || s.status === 'failed')
      if (done) break
      await new Promise((r) => setTimeout(r, Math.min(intervalMs, Math.max(0, deadline - Date.now()))))
    }
    const failed = songs.filter((s) => s.status === 'failed')
    return {
      status: failed.length ? (failed.length === songs.length ? 'failed' : 'succeeded') : (songs.length ? 'succeeded' : 'timeout'),
      songs,
    }
  }

  // ───────────────────────────── 保存 / 曲库 ─────────────────────────────
  async function saveApiTask(taskOrId, { title } = {}) {
    const c = await cfg()
    const client = await api()
    const task = typeof taskOrId === 'string' ? await client.getTask(taskOrId) : taskOrId
    if (task?.status !== 'succeeded') throw new AcemError('任务尚未成功，不能保存', { status: 0, type: 'not_ready' })
    const name = slug(title || task?.result?.songs?.[0]?.title || 'song') + '-' + String(task.task_id).slice(0, 8)
    const out = await client.saveTaskResult(task, { outDir: c.outDir, baseName: name })
    const entry = {
      id: 'api:' + task.task_id,
      backend: 'api',
      title: title || name,
      taskId: task.task_id,
      model: task?.result?.model ?? null,
      caption: task?.result?.caption ?? null,
      durationSec: out.song?.duration_sec ?? null,
      priceUsd: task.price_usd ?? null,
      files: out.files,
      warnings: out.warnings,
      createdAt: new Date().toISOString(),
      pageUrl: 'https://acemusic.ai/',
    }
    await addLibraryEntry(entry)
    return entry
  }

  /**
   * MCP 歌曲入库：先问 download_song 要链接（仅付费档），拿不到就退化成「收藏」——
   * 记下歌页与公开试听地址，曲库照样能播，只是没有本地文件。
   */
  async function saveMcpSong(songId, { title, meta = {} } = {}) {
    const c = await cfg()
    if (!meta.pageUrl || meta.durationSec == null) {
      try {
        const fresh = (await mcpSongs([songId]))[0]
        meta = { ...fresh, ...meta }
      } catch { /* 拿不到就用传入的 */ }
    }
    const res = await mcpCall('download_song', { id: songId, format: 'mp3' })
    const payload = res.structured || res.parsed || {}
    const url = payload.download_url || payload.url
    if (!url) {
      const freePlan = /paid plan|upgrade|Free plan/i.test(res.text)
      const entry = {
        id: 'mcp:' + songId,
        backend: 'mcp',
        title: title || meta.title || 'MCP 歌曲',
        songId,
        files: {},
        previewUrl: MCP_PREVIEW(songId),
        pageUrl: meta.pageUrl || ('https://acemusic.ai/song/' + songId),
        durationSec: meta.durationSec ?? null,
        coverUrl: meta.coverUrl ?? null,
        note: freePlan ? 'Free 档不提供下载链接；曲库只存歌页与试听地址，升级订阅后可存本地文件。' : 'MCP 没有给出下载地址，已存为收藏。',
        createdAt: new Date().toISOString(),
      }
      await addLibraryEntry(entry)
      return entry
    }
    const name = slug(title || payload.file_name || 'song') + '-' + String(songId).slice(0, 8)
    const file = join(c.outDir, name + '.mp3')
    await mkdir(c.outDir, { recursive: true })
    const dl = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(600_000) })
    if (!dl.ok) throw new Error('下载失败 HTTP ' + dl.status)
    await writeFile(file, Buffer.from(await dl.arrayBuffer()))
    const entry = {
      id: 'mcp:' + songId,
      backend: 'mcp',
      title: title || payload.file_name || name,
      songId,
      files: { mp3: file },
      createdAt: new Date().toISOString(),
      pageUrl: payload.page_url ?? null,
    }
    await addLibraryEntry(entry)
    return entry
  }

  async function library() { return readLibrary() }

  async function removeLibraryEntryById(id) {
    const hit = await removeLibraryEntry(id)
    for (const file of Object.values(hit?.files ?? {})) await deleteFile(file)
    return hit
  }

  // ───────────────────────────── 状态 ─────────────────────────────
  async function status({ probe = false } = {}) {
    const c = await cfg()
    const cred = await readCreds()
    const out = {
      mode: c.mode,
      baseUrl: c.baseUrl,
      outDir: c.outDir,
      api: { configured: Boolean(c.apiKey), key: maskKey(c.apiKey) },
      mcp: { loggedIn: Boolean(cred?.access_token || cred?.refresh_token), expiresAt: cred?.expires_at ?? null, scope: cred?.scope ?? null },
    }
    if (probe && c.apiKey) {
      try {
        const list = await (await api()).listTasks({ limit: 1 })
        out.api.ok = true
        out.api.tasks = Array.isArray(list.tasks) ? list.tasks.length : 0
      } catch (err) {
        out.api.ok = false
        out.api.error = err?.message ?? String(err)
        out.api.errorType = err?.type ?? null
        out.api.status = err?.status ?? null
      }
    }
    return out
  }

  return {
    config: cfg,
    setConfig,
    api,
    status,
    generate,
    normalizeParams,
    mcpSongs,
    mcpListSongs,
    waitMcp,
    saveApiTask,
    saveMcpSong,
    library,
    removeLibraryEntry: removeLibraryEntryById,
    login,
    loginResult,
    /** 注销后清掉内存里的令牌与客户端，避免继续用旧 token。 */
    resetMcp: async () => { mcpClient = null; creds = null },
    mcpCall,
    mcpTools: async () => (await mcp()).listTools(),
    mcpAccount: async () => {
      const res = await mcpCall('get_account', {})
      return res.structured || res.parsed || { text: res.text }
    },
    renderToolResult,
    log,
  }
}
