/**
 * 工作台的业务接口层：一套方法，两个入口共用——
 *  1. 浏览器直连（src/ui.js 的 /api/rpc）；
 *  2. DSH 面板（index.js 注册到 connection.fetch 的 /api/ace-music/rpc）。
 * 这样前端只有一份，不必为宿主再写一套接口。
 */
export function createHandlers(service) {
  const api = {
    /** 首屏：状态 + 曲库 */
    async state() {
      const [status, lib] = await Promise.all([service.status(), service.library()])
      return { ok: true, status, library: lib.entries, count: lib.entries.length }
    },

    async status(params = {}) {
      return { ok: true, status: await service.status({ probe: params.probe === true }) }
    },

    async config(params = {}) {
      const patch = {}
      for (const key of ['mode', 'apiKey', 'baseUrl', 'outDir']) {
        if (params[key] !== undefined && params[key] !== '') patch[key] = params[key]
      }
      if (patch.apiKey === '****') delete patch.apiKey
      if (Object.keys(patch).length) await service.setConfig(patch)
      return { ok: true, status: await service.status() }
    },

    /** 提交生成（REST 或 MCP，由 body.backend / 配置决定） */
    async generate(params = {}) {
      const job = await service.generate(params, { backend: params.backend })
      return { ok: true, job }
    },

    async task(params = {}) {
      if (!params.id) throw Object.assign(new Error('缺少 id'), { status: 400 })
      const client = await service.api()
      const task = await client.getTask(String(params.id))
      return {
        ok: true,
        task: {
          taskId: task.task_id,
          capability: task.capability,
          status: task.status,
          priceUsd: task.price_usd,
          createdAt: task.created_at,
          songs: (task?.result?.songs ?? []).map((s) => ({
            audioUrl: s.audio_url, wavUrl: s.wav_url ?? null, flacUrl: s.flac_url ?? null, durationSec: s.duration_sec ?? null,
          })),
          warnings: task?.result?.warnings ?? [],
          expiresAt: task?.result?.expires_at ?? null,
          error: task.error,
        },
      }
    },

    async save(params = {}) {
      if (!params.taskId) throw Object.assign(new Error('缺少 taskId'), { status: 400 })
      return { ok: true, entry: await service.saveApiTask(String(params.taskId), { title: params.title }) }
    },

    async tasks(params = {}) {
      const client = await service.api()
      const page = await client.listTasks({ limit: Math.min(50, Number(params.limit) || 10) })
      return { ok: true, tasks: page.tasks ?? [], nextCursor: page.next_cursor ?? null }
    },

    async library() {
      const lib = await service.library()
      return { ok: true, entries: lib.entries }
    },

    async 'library/remove'(params = {}) {
      const hit = await service.removeLibraryEntry(String(params.id))
      return { ok: Boolean(hit), removed: hit }
    },

    // ── MCP 通道 ──
    async 'mcp/login'() {
      const { url } = await service.login()
      return { ok: true, url }
    },

    async 'mcp/account'() {
      try {
        return { ok: true, account: await service.mcpAccount() }
      } catch (err) {
        return { ok: false, error: err?.message ?? String(err) }
      }
    },

    async 'mcp/generate'(params = {}) {
      const job = await service.generate(params, { backend: 'mcp' })
      return { ok: true, job }
    },

    async 'mcp/job'(params = {}) {
      const ids = Array.isArray(params.ids) ? params.ids : String(params.ids || '').split(',').filter(Boolean)
      return { ok: true, songs: await service.mcpSongs(ids) }
    },

    async 'mcp/songs'(params = {}) {
      try {
        const page = await service.mcpListSongs({ limit: Math.min(30, Number(params.limit) || 10) })
        return { ok: true, songs: page.songs, nextCursor: page.cursor }
      } catch (err) {
        return { ok: false, error: err?.message ?? String(err), songs: [] }
      }
    },

    async 'mcp/save'(params = {}) {
      if (!params.id) throw Object.assign(new Error('缺少歌曲 id'), { status: 400 })
      return { ok: true, entry: await service.saveMcpSong(String(params.id), { title: params.title, meta: params.meta }) }
    },
  }

  /** 统一分发：未知方法报 404 语义，业务错误带上 detail 给前端判别（如 402）。 */
  async function handle(method, params = {}) {
    const fn = api[method]
    if (typeof fn !== 'function') throw Object.assign(new Error('未知接口 ' + method), { status: 404 })
    return fn(params)
  }

  return { handle, methods: Object.keys(api) }
}
