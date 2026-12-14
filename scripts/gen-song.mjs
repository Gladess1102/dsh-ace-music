#!/usr/bin/env node
/**
 * gen-song.mjs —— 一个文件跑完 ACE Music REST API 的「提交 → 轮询 → 下载」。
 *
 * 用法：
 *   node scripts/gen-song.mjs --style "Lo-fi hip hop, mellow male vocal, dusty drums" \
 *     --lyrics-file lyrics.txt --out out/coffee --duration 40 [--model acemusic1.0]
 *
 * 参数：
 *   --style <text>          风格描述（caption，英文效果最好，≤2000 字符）必填
 *   --lyrics <text>         歌词；带 [Verse]/[Chorus] 分段标签
 *   --lyrics-file <path>    从文件读歌词
 *   --instrumental          纯音乐（歌词不唱）
 *   --model <id>            acemusic1.0（默认）| acemusic1.1-preview
 *   --formats <list>        mp3,wav,flac；默认 mp3
 *   --duration <sec>        30–360；不填由模型按歌词决定
 *   --abc <path>            ABC 谱文件（仅 acemusic1.1-preview）
 *   --out <path>            输出基名，默认 ./song-<时间戳>；mp3 存为 <out>.mp3
 *   --title <text>          写进结果 json 的曲名
 *   --timeout <sec>         轮询上限，默认 900
 *   --resume <task_id>      不提交，直接轮询已知任务
 *   --api-key <key>         覆盖环境变量/配置文件里的 key
 *   --base <url>            API 根地址，默认 https://api.acemusic.ai
 *
 * Key 解析顺序：--api-key → $ACE_API_KEY（或 $ACE_MUSIC_API_KEY）→ ~/.dsh/ace-music/config.json
 * 依赖：Node 20+，零第三方包。
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'

const argv = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = argv.indexOf('--' + name)
  if (i === -1) return fallback
  const v = argv[i + 1]
  return v === undefined || v.startsWith('--') ? true : v
}
const has = (name) => argv.includes('--' + name)

function die(msg) { console.error('✖ ' + msg); process.exit(1) }
const log = (...a) => console.error(...a)

const CONFIG_FILE = resolve(homedir(), '.dsh/ace-music/config.json')
async function config() {
  try { return JSON.parse(await readFile(CONFIG_FILE, 'utf8')) } catch { return {} }
}
const cfg = await config()

const base = String(flag('base', process.env.ACE_API_BASE_URL || cfg.baseUrl || 'https://api.acemusic.ai')).replace(/\/+$/, '')
const apiKey = flag('api-key', process.env.ACE_API_KEY || process.env.ACE_MUSIC_API_KEY || cfg.apiKey)
if (!apiKey) die('没有 API key：传 --api-key，或设置 ACE_API_KEY，或写进 ' + CONFIG_FILE)

const style = flag('style', '')
const lyricsInline = flag('lyrics', '')
const lyricsFile = flag('lyrics-file', '')
let lyrics = ''
if (lyricsFile) lyrics = await readFile(resolve(String(lyricsFile)), 'utf8')
else if (typeof lyricsInline === 'string') lyrics = lyricsInline
lyrics = lyrics.trim()

const model = String(flag('model', 'acemusic1.0'))
const formats = String(flag('formats', 'mp3')).split(',').map((s) => s.trim()).filter(Boolean)
const duration = flag('duration', null)
const abcPath = flag('abc', '')
const title = String(flag('title', '') || '')
const timeoutSec = Number(flag('timeout', 900)) || 900
const resumeTask = flag('resume', '')

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const outBase = resolve(String(flag('out', 'song-' + stamp)))

const headers = { Authorization: 'Bearer ' + apiKey }

/** 带超时的 fetch，非 2xx 抛出带 body 的错误。 */
async function http(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(options.timeoutMs ?? 120_000) })
  const text = await res.text()
  return { res, text }
}

async function api(path, options = {}) {
  const { res, text } = await http(base + path, {
    ...options,
    headers: { ...headers, ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) },
  })
  if (!res.ok) {
    let err = null
    try { err = JSON.parse(text).error } catch { /* 非 JSON */ }
    const e = new Error('HTTP ' + res.status + ': ' + (err?.message || text.slice(0, 300)))
    e.status = res.status
    e.error = err
    throw e
  }
  return JSON.parse(text)
}

let task
if (resumeTask) {
  task = { task_id: String(resumeTask), status: 'running' }
  log('↻ 续跑任务 ' + task.task_id + '（不重新提交）')
} else {
  if (!style) die('缺少 --style（风格描述）')
  const params = { model, caption: String(style), formats }
  if (lyrics) params.lyrics = lyrics
  if (has('instrumental')) params.instrumental = true
  if (duration !== null && duration !== true) params.duration_sec = Number(duration)
  if (abcPath) {
    if (typeof abcPath !== 'string') die('--abc 需要一个文件路径')
    params.abc = await readFile(resolve(abcPath), 'utf8')
  }
  const idempotencyKey = String(flag('idempotency-key', randomUUID()))
  log('⚡ 提交生成任务：' + model + '，' + (lyrics ? lyrics.split('\n').filter(Boolean).length + ' 行歌词' : '纯音乐'))
  try {
    task = await api('/v1/tasks', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ capability: 'song_generate', params }),
    })
  } catch (err) {
    if (err.status === 402) {
      die('API 余额不足：这首要 $' + (err.error?.price_usd ?? '?') + '，可用 $' + (err.error?.available_usd ?? '0.00') +
        '。API 余额与网页订阅是两套账，到 acemusic.ai 控制台充值后重试；这次没有扣费。')
    }
    if (err.status === 401) die('API key 无效或已被吊销：' + err.message)
    if (err.status === 403) die('这个功能没在该 key 上开启，或 key 被禁用：' + err.message)
    die(err.message)
  }
  log('   task_id=' + task.task_id + '  价格=' + (task.price_usd ?? '?') + ' USD  Idempotency-Key=' + idempotencyKey)
}

const deadline = Date.now() + timeoutSec * 1000
let wait = resumeTask ? 0 : 5000
let retryWait = 5000
let lastStatus = ''
while (task.status === 'queued' || task.status === 'running') {
  const left = deadline - Date.now()
  if (left <= 0) {
    log('⏱ 轮询达到上限（' + timeoutSec + 's）。任务仍在服务端运行，可用 --resume ' + task.task_id + ' 继续等，不要重新提交。')
    process.exit(2)
  }
  await new Promise((r) => setTimeout(r, Math.min(wait, Math.max(0, left))))
  if (task.status !== lastStatus) log('   ' + task.status + ' …')
  lastStatus = task.status
  let res, text
  try {
    ({ res, text } = await http(base + '/v1/tasks/' + task.task_id, {
      headers, timeoutMs: Math.min(30_000, Math.max(1000, deadline - Date.now())),
    }))
  } catch {
    wait = retryWait; retryWait = Math.min(retryWait * 2, 60_000); continue
  }
  if (res.status === 429 || res.status >= 500) {
    let after
    try { after = JSON.parse(text).error?.retry_after_sec } catch { /* ignore */ }
    wait = typeof after === 'number' && after > 0 ? after * 1000 : retryWait
    retryWait = Math.min(retryWait * 2, 60_000)
    continue
  }
  if (!res.ok) die('查询失败 HTTP ' + res.status + '：' + text.slice(0, 300))
  task = JSON.parse(text)
  wait = 5000; retryWait = 5000
}

if (task.status !== 'succeeded') {
  console.error('✖ 任务失败：' + JSON.stringify(task.error ?? task))
  process.exit(1)
}

const song = task.result.songs[0]
log('✔ 完成：' + song.duration_sec + 's，实付 ' + task.price_usd + ' USD')
for (const w of task.result.warnings || []) log('  ⚠ ' + w)

await mkdir(dirname(outBase), { recursive: true })
const saved = []
const targets = [['mp3', song.audio_url], ['wav', song.wav_url], ['flac', song.flac_url]]
for (const [fmt, url] of targets) {
  if (!url) continue
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(300_000) })
  if (!r.ok) { log('  ⚠ ' + fmt + ' 下载失败 HTTP ' + r.status + '（链接 7 天内有效，请尽快重下）'); continue }
  const buf = Buffer.from(await r.arrayBuffer())
  const file = outBase + '.' + fmt
  await writeFile(file, buf)
  saved.push({ format: fmt, file, bytes: buf.length })
  log('  ↓ ' + file + '（' + (buf.length / 1024 / 1024).toFixed(2) + ' MB）')
}

const meta = {
  title: title || undefined,
  task_id: task.task_id,
  model,
  caption: style || undefined,
  lyrics: lyrics || undefined,
  duration_sec: song.duration_sec,
  price_usd: task.price_usd,
  created_at: task.created_at,
  expires_at: task.result.expires_at,
  urls: { mp3: song.audio_url, wav: song.wav_url ?? null, flac: song.flac_url ?? null },
  warnings: task.result.warnings ?? [],
  saved,
  saved_at: new Date().toISOString(),
}
await writeFile(outBase + '.json', JSON.stringify(meta, null, 2), 'utf8')
console.log(JSON.stringify({ ok: true, task_id: task.task_id, files: saved.map((s) => s.file), meta: outBase + '.json' }, null, 2))
