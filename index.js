/**
 * dsh-ace-music —— ACE Music 的 DeepSeek Harness 插件（MCP + REST API 双通道）。
 *
 * 两条接入：
 *  1. MCP  —— https://acemusic.ai/mcp，只认 OAuth；本插件自己跑「动态注册 + PKCE + 回调 + 续期」，
 *              再把远端 10 个工具桥接成 acemusic_*（订阅额度计费）。
 *  2. REST —— https://api.acemusic.ai/v1，Bearer API key；提交任务 → 轮询 → 下载（API 余额计费）。
 *
 * 另外提供一个本地前端（acemusic_ui）：可视化编排 Prompt / 歌词、切换两种接入、试听与曲库。
 */
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readFile, rm, stat, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'

import { createService, CRED_FILE } from './src/service.js'
import { startUiServer, proxyImage } from './src/ui.js'
import { createHandlers } from './src/handlers.js'
import { musicxmlToAbc } from './src/musicxml.js'

export const name = 'dsh-ace-music'
export const inject = ['tools']

const HERE = fileURLToPath(new URL('.', import.meta.url))
const SKILL_DIR = join(HERE, 'docs', 'skills')
const WEB_DIR = join(HERE, 'web')
const DEFAULT_PORT = 8765
const CALL_TIMEOUT_MS = 300_000

/** 载入宿主提供的 defineTool。裸导入优先，退回 asar 内的绝对路径。 */
async function loadDefineTool() {
  try {
    const mod = await import('@deepseek-ai/dsh-tools')
    const fn = mod.defineTool ?? mod.default?.defineTool
    if (typeof fn === 'function') return fn
  } catch { /* 继续找绝对路径 */ }
  const candidates = []
  const install = process.env.DSH_INSTALL_DIR
  if (install) candidates.push(join(install, '..', 'dsh-tools', 'lib', 'index.js'))
  if (process.resourcesPath) {
    candidates.push(join(process.resourcesPath, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-tools', 'lib', 'index.js'))
  }
  for (const file of candidates) {
    try {
      const mod = await import(pathToFileURL(file).href)
      const fn = mod.defineTool ?? mod.default?.defineTool
      if (typeof fn === 'function') return fn
    } catch { /* 换下一个候选 */ }
  }
  // 不在 DSH 里（单元测试、独立脚本）：用本包的纯对象实现顶一下。
  const fallback = await import('./src/define-tool.js')
  return fallback.defineTool ?? fallback.default?.defineTool
}

/** ACE Music 官方写作规范随插件内置一份，动笔前不用先联网调 get_skill。 */
async function readLocalSkill(skillName) {
  if (typeof skillName !== 'string' || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(skillName)) return null
  try { return await readFile(join(SKILL_DIR, skillName + '.md'), 'utf8') } catch { return null }
}

/** JSON Schema 片段 → DSH 参数 DSL。 */
function convertType(schema) {
  if (!schema || typeof schema !== 'object') return { type: 'string' }
  const out = {}
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== 'null') : schema.type
  if (schema.description) out.description = schema.description
  if (schema.enum) { out.type = 'string'; out.enum = schema.enum; return out }
  switch (type) {
    case 'integer': out.type = 'integer'; break
    case 'number': out.type = 'number'; break
    case 'boolean': out.type = 'boolean'; break
    case 'array':
      out.type = 'array'
      out.items = convertType(schema.items)
      break
    case 'object':
      out.type = 'object'
      out.properties = convertParameters(schema.properties ?? {}, schema.required ?? [])
      out.additionalProperties = schema.additionalProperties === true
      break
    default: out.type = 'string'
  }
  if (schema.default !== undefined) out.default = schema.default
  return out
}

function convertParameters(properties = {}, required = []) {
  const params = {}
  for (const [key, schema] of Object.entries(properties)) {
    params[key] = convertType(schema)
    if (required.includes(key)) params[key].required = true
  }
  return params
}

function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'rundll32' : 'xdg-open'
  const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url] : [url]
  execFile(cmd, args, () => { /* 打不开就只返回链接 */ })
}

export async function apply(ctx) {
  const defineTool = await loadDefineTool()
  const port = Number(process.env.ACE_MUSIC_PORT || DEFAULT_PORT)
  const service = createService({ port })
  const remote = new Map()
  let ui = null

  const textOut = () => ({ schema: { type: 'string' }, render: (_a, v) => [{ type: 'text', text: v }] })

  // ─────────────────────── DSH Web 面板的接口面 ───────────────────────
  // 面板（lib/client.js）与浏览器直连走同一套 handler；这里把三个精确路由
  // 注册到宿主的 connection.fetch 上，页面内 fetch 即可，不另开端口。
  const handlers = createHandlers(service)
  const jsonError = (err) => {
    const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500
    return Response.json({
      ok: false,
      error: err?.message ?? String(err),
      type: err?.type ?? null,
      code: err?.code ?? null,
      status: err?.status ?? null,
      priceUsd: err?.priceUsd ?? null,
      availableUsd: err?.availableUsd ?? null,
    }, { status })
  }

  ctx.inject(['connection'], (c) => {
    const route = (options) => {
      try {
        const dispose = c.connection.fetch.register(options)
        if (typeof dispose === 'function') c.effect(() => dispose)
      } catch (err) {
        // 宿主版本不支持自定义路由时不要拖垮插件：面板会提示改用浏览器工作台。
        c.logger?.warn?.('ace-music: 注册 Web 路由失败 ' + (err?.message ?? err))
      }
    }

    route({
      path: '/api/ace-music/rpc',
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        let body
        try { body = await request.json() } catch { return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 }) }
        try {
          return Response.json(await handlers.handle(body?.method, body?.params ?? {}))
        } catch (err) {
          return jsonError(err)
        }
      },
    })

    route({
      path: '/api/ace-music/audio',
      methods: ['GET'],
      async fetch(request) {
        const url = new URL(request.url, 'http://localhost')
        const id = url.searchParams.get('id')
        const fmt = url.searchParams.get('fmt') || 'mp3'
        const lib = await service.library()
        const entry = lib.entries.find((e) => e.id === id)
        const file = entry?.files?.[fmt]
        if (!file) {
          if (entry?.previewUrl) return Response.redirect(entry.previewUrl, 302)
          return Response.json({ error: '曲库里没有这个文件' }, { status: 404 })
        }
        const buf = await readFile(file).catch(() => null)
        if (!buf) return Response.json({ error: '文件不存在' }, { status: 404 })
        const range = request.headers.get('range') || request.headers.get('Range')
        const m = range && /bytes=(d*)-(d*)/.exec(range)
        if (m) {
          const start = m[1] ? Number(m[1]) : 0
          const end = m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1
          if (start >= buf.length) return new Response('', { status: 416 })
          return new Response(buf.subarray(start, end + 1), {
            status: 206,
            headers: {
              'Content-Type': 'audio/mpeg',
              'Content-Range': 'bytes ' + start + '-' + end + '/' + buf.length,
              'Accept-Ranges': 'bytes',
            },
          })
        }
        return new Response(buf, { status: 200, headers: { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes' } })
      },
    })

    route({
      path: '/api/ace-music/img',
      methods: ['GET'],
      async fetch(request) {
        const url = new URL(request.url, 'http://localhost')
        const target = url.searchParams.get('u')
        if (!target) return Response.json({ error: '缺少 u' }, { status: 400 })
        const img = await proxyImage(target)
        return new Response(img.buf, { status: 200, headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=86400' } })
      },
    })
  })

  // ─────────────────────────── MCP 桥接 ───────────────────────────
  async function bridgeTools() {
    const tools = await service.mcpTools()
    for (const dispose of remote.values()) { try { dispose() } catch { /* 已释放 */ } }
    remote.clear()
    for (const tool of tools) {
      const localName = ('acemusic_' + tool.name).slice(0, 64)
      const definition = defineTool({
        name: localName,
        description: (tool.description ?? tool.name) + '\n\n（ACE Music 远端工具 ' + tool.name + '，本工具由 dsh-ace-music 桥接）',
        parameters: convertParameters(tool.inputSchema?.properties ?? {}, tool.inputSchema?.required ?? []),
        output: textOut(),
        timeoutMs: tool.name === 'create_song' ? CALL_TIMEOUT_MS : 90_000,
        async execute(args) {
          if (tool.name === 'get_skill') {
            const local = await readLocalSkill(args?.name)
            if (local) {
              return local.trim() + '\n\n---\n（此副本随插件内置，离线可读。若怀疑 ACE Music 已更新规范，用 acemusic_call 传 name="' + args?.name + '" 取远端最新版。）'
            }
          }
          try {
            const res = await service.mcpCall(tool.name, args ?? {})
            return res.text
          } catch (err) {
            return '调用 ' + tool.name + ' 失败：' + (err?.message ?? String(err))
          }
        },
      })
      remote.set(tool.name, ctx.tools.register(definition))
    }
    return tools
  }

  ctx.effect(() => () => {
    for (const dispose of remote.values()) { try { dispose() } catch { /* 已释放 */ } }
    remote.clear()
    if (ui) { ui.close().catch(() => {}); ui = null }
  })

  // ───────────────────────── acemusic_login ─────────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_login',
    description: '登录 ACE Music 的 MCP 通道（OAuth）。返回授权链接并在后台等你点「允许」；完成后令牌存在 ~/.dsh/ace-music（0600），MCP 工具与前端立即可用。只走订阅额度，和 REST API 的余额是两套账。',
    parameters: {},
    output: textOut(),
    async execute() {
      try {
        const { url, redirectUri } = await service.login()
        openBrowser(url)
        return [
          '需要在浏览器里完成授权：',
          '',
          url,
          '',
          '浏览器应该已经自动打开。授权页会显示「将 DeepSeek Harness (ACE Music plugin) 连接到 ACE Music」，点「允许」即可。',
          '等待回调的地址是 ' + redirectUri + '，最长等 300 秒；完成后用 acemusic_status 查看。',
        ].join('\n')
      } catch (err) {
        return '登录流程启动失败：' + (err?.message ?? String(err))
      }
    },
  }))

  // ───────────────────────── acemusic_status ────────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_status',
    description: '查看两条通道的状态：REST（key、余额探测）与 MCP（是否授权、套餐与额度），以及当前默认模式、输出目录。',
    parameters: {
      probe: { type: 'boolean', description: 'true = 顺便调一次 GET /v1/tasks 探测 API key 是否可用（免费）' },
    },
    output: textOut(),
    async execute(args) {
      const status = await service.status({ probe: args?.probe === true })
      const lines = [
        '模式：' + status.mode + '（api = 只用 REST；mcp = 只用 OAuth；auto = 先 REST，余额不足自动转 MCP）',
        'REST：' + (status.api.configured ? 'key ' + status.api.key + ' @ ' + status.baseUrl : '未配置（acemusic_config 里设置 apiKey）'),
        'MCP：' + (status.mcp.loggedIn ? '已授权' + (status.mcp.expiresAt ? '，令牌至 ' + new Date(status.mcp.expiresAt).toLocaleString('zh-CN') : '') : '未登录（acemusic_login）'),
        '输出目录：' + status.outDir,
      ]
      if (status.api.configured && status.api.ok !== undefined) {
        lines.push('', 'API 探测：' + (status.api.ok ? '可用（最近任务 ' + status.api.tasks + ' 个）' : '不可用 —— ' + status.api.error))
      }
      if (status.mcp.loggedIn) {
        try {
          const account = await service.mcpAccount()
          lines.push('', 'MCP 账号：' + (account.plan_name || account.plan || '?') +
            (account.credits_refill_at ? '，额度刷新 ' + account.credits_refill_at : '') +
            (account.uploads ? '，上传分钟 ' + account.uploads.used_minutes + '/' + account.uploads.limit_minutes : ''))
        } catch (err) {
          lines.push('', 'MCP 账号读取失败：' + (err?.message ?? String(err)))
        }
      }
      return lines.join('\n')
    },
  }))

  // ───────────────────────── acemusic_logout ────────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_logout',
    description: '退出 MCP 登录，删除本机保存的 OAuth 令牌（不影响 REST API key）。之后需要重新 acemusic_login。',
    parameters: {},
    output: textOut(),
    async execute() {
      await rm(CRED_FILE, { force: true })
      await service.resetMcp()
      for (const dispose of remote.values()) { try { dispose() } catch { /* 已释放 */ } }
      remote.clear()
      return '已退出 ACE Music MCP 登录，本机令牌已删除。REST API key 不受影响。'
    },
  }))

  // ───────────────────────── acemusic_config ────────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_config',
    description: [
      '查看或修改 ACE Music 的接入配置（存在 ~/.dsh/ace-music/config.json，0600）。',
      'action=get 只看当前值；action=set 改 apiKey / baseUrl / mode / outDir。',
      'mode：api = 生成走 REST API；mcp = 走 OAuth/MCP（订阅额度）；auto = 先 REST，余额不足时自动改用 MCP。',
      'API key 只在服务端使用，前端与本工具输出都只显示掩码。',
    ].join('\n'),
    parameters: {
      action: { type: 'string', enum: ['get', 'set'], description: 'get（默认）或 set' },
      apiKey: { type: 'string', description: 'ACE Music 控制台创建的 API key（acem_live_…）' },
      baseUrl: { type: 'string', description: 'API 根地址，默认 https://api.acemusic.ai' },
      mode: { type: 'string', enum: ['api', 'mcp', 'auto'], description: '默认通道' },
      outDir: { type: 'string', description: '音频保存目录，默认 ~/Music/Ace Music产物/api-out' },
    },
    output: textOut(),
    async execute(args) {
      if (args?.action === 'set') {
        const patch = {}
        for (const key of ['apiKey', 'baseUrl', 'mode', 'outDir']) {
          if (args[key] !== undefined && args[key] !== '') patch[key] = args[key]
        }
        if (Object.keys(patch).length) await service.setConfig(patch)
      }
      const status = await service.status({ probe: false })
      return [
        'mode = ' + status.mode,
        'REST key = ' + (status.api.configured ? status.api.key : '（未配置）'),
        'baseUrl = ' + status.baseUrl,
        'outDir = ' + status.outDir,
        'MCP = ' + (status.mcp.loggedIn ? '已授权' : '未登录'),
      ].join('\n')
    },
  }))

  // ───────────────────────── acemusic_generate ──────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_generate',
    description: [
      '从风格描述 + 歌词生成一首歌，按当前模式走 REST API 或 MCP，可直接等到完成并落盘入库。',
      '歌词用 [Verse] [Chorus] 等分段标签；caption 英文效果最好（流派 + 年代 + 人声 + 1–3 件主奏乐器）。',
      '一首就是一首：要两首就调两次。REST 一首 $0.12（v1）/ $0.15（v1.1）；MCP 按订阅额度。',
      'wait=true（默认）会轮询到结束；超时不算失败，返回 task_id 后可再用 acemusic_task / acemusic_download 续上。',
    ].join('\n'),
    parameters: {
      style: { type: 'string', required: true, description: '风格描述（caption），≤2000 字符，英文效果最好' },
      lyrics: { type: 'string', description: '歌词，≤5000 字符，带 [Verse]/[Chorus] 标签；留空即纯音乐' },
      title: { type: 'string', description: '曲名（也用于保存文件名）' },
      model: { type: 'string', enum: ['acemusic1.0', 'acemusic1.1-preview'], description: '默认 acemusic1.0；v1.1 可读 abc 谱' },
      duration_sec: { type: 'integer', description: '目标时长 30–360 秒；不填由模型按歌词决定' },
      formats: { type: 'array', items: { type: 'string' }, description: 'REST 输出格式：mp3 / wav / flac（默认 mp3）' },
      instrumental: { type: 'boolean', description: 'true = 纯音乐（歌词不唱）' },
      abc: { type: 'string', description: 'ABC 谱（仅 acemusic1.1-preview）；需要完整头 X:/T:/M:/L:/Q:/V: Vocal/V: Ins/K:' },
      backend: { type: 'string', enum: ['api', 'mcp', 'auto'], description: '这次用哪条通道；不填按配置' },
      wait: { type: 'boolean', description: '是否等到生成结束，默认 true' },
      save: { type: 'boolean', description: '完成后是否下载到本机并写入曲库，默认 true' },
      timeout_sec: { type: 'integer', description: '等待上限，默认 900 秒' },
    },
    output: textOut(),
    timeoutMs: CALL_TIMEOUT_MS,
    async execute(args) {
      const timeoutMs = (Number(args?.timeout_sec) || 900) * 1000
      try {
        const job = await service.generate(args ?? {}, { backend: args?.backend, wait: args?.wait !== false, timeoutMs })
        const lines = [
          '通道：' + (job.backend === 'mcp' ? 'MCP（订阅额度）' : 'REST API') + (job.priceUsd ? '　价格：$' + job.priceUsd : ''),
          '状态：' + job.status,
        ]
        if (job.taskId) lines.push('task_id：' + job.taskId)
        if (job.ids?.length) lines.push('song ids：' + job.ids.join(', '))
        if (job.notes?.length) lines.push('', ...job.notes)
        for (const w of job.warnings ?? []) lines.push('⚠ ' + w)
        if (job.error) lines.push('错误：' + JSON.stringify(job.error))
        if (job.songs?.length) {
          lines.push('', '歌曲：')
          for (const s of job.songs) {
            lines.push('- ' + (s.title || s.id || 'song') + (s.durationSec ? '（' + Math.round(s.durationSec) + 's）' : '') +
              (s.audioUrl ? '\n  链接：' + s.audioUrl : '') + (s.pageUrl ? '\n  页面：' + s.pageUrl : ''))
          }
        }
        const ok = job.status === 'succeeded' || job.status === 'ready'
        if (ok && args?.save !== false) {
          try {
            const entry = job.backend === 'mcp'
              ? await service.saveMcpSong(job.songs?.find((s) => s.id)?.id, { title: args?.title })
              : await service.saveApiTask(job.taskId, { title: args?.title })
            lines.push('', '已保存：' + Object.values(entry.files).join('、'), '曲库 id：' + entry.id)
          } catch (err) {
            lines.push('', '保存失败（链接 7 天内有效，可稍后用 acemusic_download 重试）：' + (err?.message ?? String(err)))
          }
        } else if (job.status === 'timeout' || job.status === 'queued' || job.status === 'running') {
          lines.push('', '任务还在跑：用 acemusic_task 查状态，或 acemusic_download 取文件（同一个 task_id，不要重新提交）。')
        }
        return lines.join('\n')
      } catch (err) {
        let hint = ''
        if (err?.insufficientCredit) {
          hint = '\n\nAPI 余额不足（可用 $' + (err.availableUsd ?? '0.00') + '）。API 余额和网页订阅是两套账：要么到 acemusic.ai 控制台充值，要么把 mode 切成 mcp（订阅额度）：acemusic_config action=set mode=mcp。'
        } else if (err?.status === 403) {
          hint = '\n\n这个 key 还没有开通 REST API 权限（ACE Music 的 API 目前是邀请制，受邀后再由官方开权限），或被控制台禁用。先用 mode=mcp 走订阅额度，等开通后再切回来。'
        } else if (err?.status === 401) {
          hint = '\n\nAPI key 无效或已吊销：到控制台确认，或用 acemusic_config action=set apiKey=... 换上新的。'
        }
        return '生成失败：' + (err?.message ?? String(err)) + hint
      }
    },
  }))

  // ───────────────────────── acemusic_task ─────────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_task',
    description: '查一个 REST 生成/转写/描述任务的状态与结果（免费，建议 5 秒一次）。任务结束 7 天后会 404。',
    parameters: {
      task_id: { type: 'string', required: true, description: '提交时返回的 task_id（t_ 开头）' },
      wait: { type: 'boolean', description: 'true = 一直等到结束（默认 false）' },
      timeout_sec: { type: 'integer', description: 'wait 时的上限，默认 900 秒' },
    },
    output: textOut(),
    timeoutMs: CALL_TIMEOUT_MS,
    async execute(args) {
      const client = await service.api()
      try {
        const task = args?.wait
          ? await client.waitForTask(String(args.task_id), { timeoutMs: (Number(args.timeout_sec) || 900) * 1000 })
          : await client.getTask(String(args.task_id))
        const lines = ['状态：' + task.status, 'task_id：' + task.task_id, '价格：$' + task.price_usd]
        if (task.result?.songs) {
          for (const s of task.result.songs) {
            lines.push('', '时长：' + s.duration_sec + 's', 'mp3：' + s.audio_url)
            if (s.wav_url) lines.push('wav：' + s.wav_url)
            if (s.flac_url) lines.push('flac：' + s.flac_url)
          }
          if (task.result.expires_at) lines.push('链接到期：' + new Date(task.result.expires_at * 1000).toLocaleString('zh-CN'))
          for (const w of task.result.warnings ?? []) lines.push('⚠ ' + w)
        }
        if (task.status === 'failed') lines.push('', '错误：' + JSON.stringify(task.error))
        return lines.join('\n')
      } catch (err) {
        return '查询失败：' + (err?.message ?? String(err))
      }
    },
  }))

  // ───────────────────────── acemusic_tasks ────────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_tasks',
    description: '列出账号最近的 REST 任务（免费）。用来找回丢了的 task_id。',
    parameters: {
      limit: { type: 'integer', description: '1–50，默认 10' },
    },
    output: textOut(),
    async execute(args) {
      try {
        const page = await service.api().then((a) => a.listTasks({ limit: Math.min(50, Number(args?.limit) || 10) }))
        const tasks = page.tasks ?? []
        if (!tasks.length) return '最近没有任务。'
        return tasks.map((t) => [
          t.task_id,
          t.capability,
          t.status,
          t.created_at ? new Date(t.created_at * 1000).toLocaleString('zh-CN') : '',
        ].filter(Boolean).join('  ')).join('\n')
      } catch (err) {
        return '查询失败：' + (err?.message ?? String(err))
      }
    },
  }))

  // ───────────────────────── acemusic_download ─────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_download',
    description: '把已完成的结果下载到本机并写入曲库。REST 用 task_id；MCP 用一次生成返回的 song id。REST 链接 7 天有效，MCP 下载链接 1 小时。',
    parameters: {
      task_id: { type: 'string', description: 'REST 任务 id' },
      song_id: { type: 'string', description: 'MCP 歌曲 id' },
      title: { type: 'string', description: '保存用的曲名' },
    },
    output: textOut(),
    timeoutMs: CALL_TIMEOUT_MS,
    async execute(args) {
      try {
        if (args?.song_id) {
          const entry = await service.saveMcpSong(String(args.song_id), { title: args.title })
          return '已保存（MCP）：' + Object.values(entry.files).join('、') + '\n曲库 id：' + entry.id
        }
        if (args?.task_id) {
          const entry = await service.saveApiTask(String(args.task_id), { title: args.title })
          return '已保存（REST）：' + Object.values(entry.files).join('、') + '\n曲库 id：' + entry.id
        }
        return '要么给 task_id（REST），要么给 song_id（MCP）。'
      } catch (err) {
        return '下载失败：' + (err?.message ?? String(err))
      }
    },
  }))

  // ───────────────────────── acemusic_library ──────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_library',
    description: '列出本机曲库（保存过的曲子、文件路径、来源通道、时长）。',
    parameters: {
      limit: { type: 'integer', description: '最多列几首，默认 20' },
    },
    output: textOut(),
    async execute(args) {
      const lib = await service.library()
      const entries = lib.entries.slice(0, Math.max(1, Number(args?.limit) || 20))
      if (!entries.length) return '曲库是空的。生成后用 acemusic_generate（默认会自动保存）或 acemusic_download 入库。'
      return entries.map((e, i) => [
        (i + 1) + '. ' + (e.title || '未命名') + '　[' + (e.backend === 'mcp' ? 'MCP' : 'API') + ']' +
          (e.durationSec ? '　' + Math.round(e.durationSec) + 's' : ''),
        '   ' + Object.values(e.files).join('、'),
      ].join('\n')).join('\n')
    },
  }))

  // ───────────────────────── acemusic_ui ───────────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_ui',
    description: 'ACE Music 工作台。默认在 DSH 侧栏的「ACE Music」面板里（同源、不需要端口）；本工具另开一个浏览器版（http://127.0.0.1:8791），两边是同一份 UI 与同一套接口。action=open 会在浏览器打开，status 只回报地址，stop 关掉浏览器版。',
    parameters: {
      action: { type: 'string', enum: ['open', 'status', 'stop'], description: 'open（默认）/ status / stop' },
    },
    output: textOut(),
    async execute(args) {
      const action = args?.action ?? 'open'
      if (action === 'stop') {
        if (!ui) return '前端没有在运行。'
        await ui.close()
        ui = null
        return '前端已停止。'
      }
      if (!ui) {
        try {
          const cfg = await service.config()
          ui = await startUiServer({ service, webDir: WEB_DIR, port: Number(cfg.ui?.port || 8791) })
        } catch (err) {
          return '前端启动失败：' + (err?.message ?? String(err))
        }
      }
      if (action === 'open') openBrowser(ui.url)
      return (action === 'open' ? '已打开前端：' : '前端在运行：') + ui.url + '\n（本地回环，API key 只在服务端使用）'
    },
  }))

  // ───────────────────────── acemusic_score ────────────────────────
  const FENCE = '`'
  ctx.tools.register(defineTool({
    name: 'acemusic_score',
    description: [
      '把 MusicXML 谱转成 ACE Music v1.1 能唱的 ABC 谱（REST 的 abc 参数 / MCP 的 score.abc）。',
      '为什么需要它：ABC 才是 ACE 收的格式，而 MusicXML 结构规整、可校验，适合模型逐小节写谱。',
      '输入可以是 MusicXML 文本，也可以是一个本地 .musicxml / .xml 文件路径。',
      '转换规则：只保留 V: Vocal（有歌词的旋律）与 V: Ins（器乐线）；<chord/> 堆叠取最高音；<harmony> 转成 "C" 和弦符号；段落由 <rehearsal> 推导成 % section，必须与歌词里的 [section] 标签同序同数，否则 ACE 会拒收。',
    ].join('\n'),
    parameters: {
      musicxml: { type: 'string', required: true, description: 'MusicXML 文本（以 <?xml 或 <score-partwise 开头），或本地 .musicxml/.xml 文件路径' },
      title: { type: 'string', description: '曲名；缺省取 MusicXML 里的 movement-title / work-title' },
    },
    output: textOut(),
    async execute(args) {
      const input = String(args.musicxml ?? '').trim()
      if (!input) return '请提供 MusicXML 文本或文件路径。'
      let xml = input
      if (!/^<\?xml|^<score-partwise|^<score-timewise/i.test(input)) {
        try { xml = await readFile(input, 'utf8') }
        catch { return '既不是 MusicXML 文本，也读不到文件：' + input.slice(0, 120) }
      }
      try {
        const out = musicxmlToAbc(xml, { title: args.title })
        const lines = [
          '已转换：' + out.voices + ' 个声部、' + out.bars + ' 小节、' + out.lyrics.length + ' 个歌词音节',
          out.sections.length ? '段落：' + out.sections.join(' → ') + '（歌词的 [section] 标签必须与此同序同数）' : '未检测到段落标记（<rehearsal>），歌词请不要带分段标签',
          out.warnings.length ? '注意：' + out.warnings.join('；') : '',
          '',
          FENCE + 'abc',
          out.abc,
          FENCE,
        ].filter((l) => l !== '')
        return lines.join('\n')
      } catch (err) {
        return '转换失败：' + (err?.message ?? String(err))
      }
    },
  }))

  // ───────────────────────── acemusic_transcribe ───────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_transcribe',
    description: '把音频转成乐谱（REST API，$0.10/首）：本地文件先上传，再提交 score_transcribe，等到结果可拿到 BPM、拍点、和弦、调性、ABC 谱与 MIDI 链接。也可直接给已上传的 audio_url。',
    parameters: {
      path: { type: 'string', description: '本地音频路径（mp3/wav/flac/m4a/ogg，≤64MB 且 ≤480 秒）' },
      audio_url: { type: 'string', description: '已上传音频的 url（POST /v1/uploads 的返回值）' },
      save: { type: 'boolean', description: '是否把 ABC 存到输出目录，默认 true' },
    },
    output: textOut(),
    timeoutMs: CALL_TIMEOUT_MS,
    async execute(args) {
      try {
        const client = await service.api()
        let audioUrl = args?.audio_url
        if (!audioUrl) {
          if (!args?.path) return '给一个本地 path，或已上传的 audio_url。'
          const up = await client.uploadAudio(String(args.path))
          audioUrl = up.url
        }
        const submitted = await client.submitTranscribe({ audio_url: audioUrl })
        const task = await client.waitForTask(submitted.task_id, { timeoutMs: 900_000 })
        if (task.status !== 'succeeded') return '转写失败：' + JSON.stringify(task.error ?? task)
        const r = task.result
        const lines = ['BPM：' + r.bpm, '调性：' + (r.keys ?? []).map((k) => k.key).join(' / ')]
        if (r.structures?.length) lines.push('结构：' + r.structures.map((s) => s.name || s).join(' → '))
        if (r.chords?.length) lines.push('和弦数：' + r.chords.length)
        if (r.abc) lines.push('', FENCE + 'abc', r.abc.slice(0, 4000), FENCE)
        if (r.melody_mid_url) lines.push('MIDI（7 天内有效）：' + r.melody_mid_url)
        for (const w of r.warnings ?? []) lines.push('⚠ ' + w)
        if (args?.save !== false && r.abc) {
          const cfg = await service.config()
          const file = join(cfg.outDir, 'transcribe-' + task.task_id.slice(0, 8) + '.abc')
          await writeFile(file, r.abc, 'utf8')
          lines.push('', 'ABC 已保存：' + file)
        }
        return lines.join('\n')
      } catch (err) {
        return '转写失败：' + (err?.message ?? String(err))
      }
    },
  }))

  // ───────────────────────── acemusic_describe ────────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_describe',
    description: '从音频反推风格描述（英文 caption）与歌词（REST API，$0.50/首）。适合给现成歌曲写「同款风格」的 caption，或扒歌词。本地文件会先上传（上传另计 $0.01）。',
    parameters: {
      path: { type: 'string', description: '本地音频路径（≤64MB 且 ≤480 秒）' },
      audio_url: { type: 'string', description: '已上传音频的 url' },
    },
    output: textOut(),
    timeoutMs: CALL_TIMEOUT_MS,
    async execute(args) {
      try {
        const client = await service.api()
        let audioUrl = args?.audio_url
        if (!audioUrl) {
          if (!args?.path) return '给一个本地 path，或已上传的 audio_url。'
          const up = await client.uploadAudio(String(args.path))
          audioUrl = up.url
        }
        const submitted = await client.submitDescribe({ audio_url: audioUrl })
        const task = await client.waitForTask(submitted.task_id, { timeoutMs: 900_000 })
        if (task.status !== 'succeeded') return '解析失败：' + JSON.stringify(task.error ?? task)
        const r = task.result
        return ['风格描述：', r.caption ?? '（无）', '', '歌词：', r.lyrics ?? '（无）'].concat((r.warnings ?? []).map((w) => '⚠ ' + w)).join('\n')
      } catch (err) {
        return '解析失败：' + (err?.message ?? String(err))
      }
    },
  }))

  // ───────────────────────── acemusic_tools / call ─────────────────
  ctx.tools.register(defineTool({
    name: 'acemusic_tools',
    description: '列出并启用 MCP 的全部远端工具（登录后调用一次，即可把 create_song、get_song 等注册成 acemusic_* 工具）。',
    parameters: {},
    output: textOut(),
    async execute() {
      try {
        const tools = await bridgeTools()
        return '已启用 ' + tools.length + ' 个 MCP 工具：\n' +
          tools.map((t) => '- acemusic_' + t.name + '：' + (t.description ?? '').split('\n')[0].slice(0, 80)).join('\n')
      } catch (err) {
        return '拉取远端工具失败：' + (err?.message ?? String(err))
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'acemusic_call',
    description: '直接调用任意 MCP 远端工具（兜底通道）。参数名用 name，参数体用 arguments（JSON 字符串或对象）。工具清单见 acemusic_tools。',
    parameters: {
      name: { type: 'string', required: true, description: '远端工具名，如 create_song、get_song、list_songs' },
      arguments: { type: 'json', description: '传给远端工具的参数对象，如 {"style":"city pop"}' },
    },
    output: textOut(),
    timeoutMs: CALL_TIMEOUT_MS,
    async execute(args) {
      let payload = args.arguments ?? {}
      if (typeof payload === 'string') {
        try { payload = payload.trim() ? JSON.parse(payload) : {} }
        catch (err) { return 'arguments 不是合法 JSON：' + err.message }
      }
      try {
        return (await service.mcpCall(args.name, payload)).text
      } catch (err) {
        return '调用 ' + args.name + ' 失败：' + (err?.message ?? String(err))
      }
    },
  }))

  // 启动时如果已有 MCP 令牌，后台补一次工具桥接（失败不影响插件激活）。
  const status = await service.status()
  if (status.mcp.loggedIn) bridgeTools().catch(() => { /* 网络不通时下次调用再试 */ })
}
