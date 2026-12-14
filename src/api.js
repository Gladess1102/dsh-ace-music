/**
 * ACE Music REST API 客户端（https://api.acemusic.ai/v1）。
 *
 * 文档要点（2026-12 实测）：
 *  - 认证 Authorization: Bearer <API key>；积分与网页订阅彼此独立，API 余额为 0 时返回 402。
 *  - 生成是异步任务：POST /v1/tasks -> GET /v1/tasks/{id} 轮询 -> 结果里是 7 天有效的下载链接。
 *  - 提交时带 Idempotency-Key（请求头），超时/5xx 用同一个 key 重试不会重复扣费。
 */
import { createWriteStream } from 'node:fs'
import { mkdir, readFile, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { randomUUID } from 'node:crypto'
import { JSON_CT, request } from './net.js'

export const DEFAULT_BASE = 'https://api.acemusic.ai'
export const MODELS = ['acemusic1.0', 'acemusic1.1-preview']
export const FORMATS = ['mp3', 'wav', 'flac']

export class AcemError extends Error {
  constructor(message, extra = {}) {
    super(message)
    this.name = 'AcemError'
    Object.assign(this, extra)
  }
  /** 余额不足：可以提示充值，或改用 MCP 走订阅额度。 */
  get insufficientCredit() { return this.status === 402 || this.type === 'insufficient_credit' }
}

function parseError(status, body) {
  let err = null
  try { err = JSON.parse(body)?.error ?? null } catch { /* 非 JSON 错误体 */ }
  const message = err?.message || ('HTTP ' + status + ' ' + String(body).slice(0, 200))
  return new AcemError(message, {
    status,
    type: err?.type,
    code: err?.code,
    retryable: err?.retryable,
    priceUsd: err?.price_usd,
    availableUsd: err?.available_usd,
    retryAfterSec: err?.retry_after_sec,
    body,
  })
}

export class AcemApi {
  /**
   * @param {{apiKey?: string, getKey?: () => string|Promise<string>, baseUrl?: string, timeoutMs?: number}} options
   */
  constructor({ apiKey = '', getKey = null, baseUrl = DEFAULT_BASE, timeoutMs = 120_000 } = {}) {
    this.apiKey = apiKey
    this.getKey = getKey
    this.baseUrl = String(baseUrl || DEFAULT_BASE).replace(/\/+$/, '')
    this.timeoutMs = timeoutMs
  }

  async key() {
    const k = this.getKey ? await this.getKey() : this.apiKey
    if (!k) throw new AcemError('还没有配置 ACE Music API key（控制台 → Developer → API keys）', { status: 0, type: 'missing_key' })
    return k
  }

  url(path) { return this.baseUrl + path }

  /** JSON 请求；返回解析后的对象，失败抛 AcemError。 */
  async json(path, { method = 'GET', body, headers = {}, timeoutMs = this.timeoutMs, retry = 1 } = {}) {
    const key = await this.key()
    const send = async () => {
      const res = await request(this.url(path), {
        method,
        headers: {
          Authorization: 'Bearer ' + key,
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': JSON_CT }),
          ...headers,
        },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        timeout: timeoutMs,
      })
      if (res.status >= 200 && res.status < 300) return JSON.parse(res.body || '{}')
      const err = parseError(res.status, res.body)
      // 429 / 5xx 值得按 retry_after 重试一次；其余 4xx 需要改参数。
      if (retry > 0 && (res.status === 429 || res.status >= 500) && err.retryable !== false) {
        const wait = Number(err.retryAfterSec) > 0 ? Number(err.retryAfterSec) * 1000 : 1500
        await new Promise((r) => setTimeout(r, Math.min(wait, 15_000)))
        return this.json(path, { method, body, headers, timeoutMs, retry: retry - 1 })
      }
      throw err
    }
    try {
      return await send()
    } catch (err) {
      if (err instanceof AcemError) throw err
      throw new AcemError('网络错误：' + (err?.message ?? err), { status: 0, type: 'network' })
    }
  }

  /** 提交一个生成/转写/描述任务。 */
  async submit(capability, params, { idempotencyKey = randomUUID() } = {}) {
    return this.json('/v1/tasks', {
      method: 'POST',
      body: { capability, params },
      headers: { 'Idempotency-Key': idempotencyKey },
    })
  }

  submitSong(params, options) { return this.submit('song_generate', params, options) }
  submitTranscribe(params, options) { return this.submit('score_transcribe', params, options) }
  submitDescribe(params, options) { return this.submit('song_describe', params, options) }

  getTask(taskId) { return this.json('/v1/tasks/' + encodeURIComponent(taskId)) }

  async listTasks({ limit = 20, cursor = null } = {}) {
    const q = new URLSearchParams({ limit: String(limit) })
    if (cursor) q.set('cursor', cursor)
    return this.json('/v1/tasks?' + q.toString())
  }

  /** 上传音频（multipart/form-data；表单字段名就是 file）。 */
  async uploadAudio(filePath) {
    const key = await this.key()
    const info = await stat(filePath)
    if (info.size > 64 * 1024 * 1024) throw new AcemError('文件超过 64 MB，请先转成 mp3 压缩', { status: 413 })
    const buf = await readFile(filePath)
    const form = new FormData()
    form.append('file', new Blob([buf]), basename(filePath))
    const res = await fetch(this.url('/v1/uploads'), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key },
      body: form,
      signal: AbortSignal.timeout(300_000),
    })
    const text = await res.text()
    if (!res.ok) throw parseError(res.status, text)
    return JSON.parse(text)
  }

  /** 下载（结果链接 7 天内有效，无需 key；会自动跟随 302）。返回落盘路径。 */
  async download(url, destPath) {
    await mkdir(dirname(destPath), { recursive: true })
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(600_000) })
    if (!res.ok) throw new AcemError('下载失败 HTTP ' + res.status, { status: res.status, body: url })
    if (!res.body) throw new AcemError('下载响应没有内容', { status: 0 })
    await pipeline(Readable.fromWeb(res.body), createWriteStream(destPath))
    return destPath
  }

  /**
   * 轮询到结束。回调 onUpdate(task) 让调用方（工具 / 前端）实时看到状态。
   * 超时不是失败——任务还在服务端跑，记下 task_id 继续等即可，别重新提交。
   */
  async waitForTask(taskId, { timeoutMs = 900_000, intervalMs = 5000, onUpdate = null, shouldStop = null } = {}) {
    const deadline = Date.now() + timeoutMs
    let task = await this.getTask(taskId)
    if (onUpdate) onUpdate(task)
    let wait = intervalMs
    while (task.status === 'queued' || task.status === 'running') {
      if (shouldStop && shouldStop()) throw new AcemError('已停止等待（任务仍在服务端）', { status: 0, type: 'stopped' })
      if (Date.now() >= deadline) {
        throw new AcemError('等待超时（' + Math.round(timeoutMs / 1000) + 's），任务 ' + taskId +
          ' 仍在运行；用同一个 task_id 继续轮询，不要重新提交', { status: 0, type: 'timeout', taskId })
      }
      await new Promise((r) => setTimeout(r, Math.min(wait, Math.max(0, deadline - Date.now()))))
      try {
        task = await this.getTask(taskId)
      } catch (err) {
        if (err.status === 429 || err.status >= 500) { wait = Math.min(wait * 2, 30_000); continue }
        throw err
      }
      wait = intervalMs
      if (onUpdate) onUpdate(task)
    }
    return task
  }

  /** 生成一首并等到结束；返回 task（status 为 succeeded 或 failed）。 */
  async generateSong(params, { timeoutMs, intervalMs, onUpdate } = {}) {
    const submitted = await this.submitSong(params)
    const task = await this.waitForTask(submitted.task_id, { timeoutMs, intervalMs, onUpdate })
    return task
  }

  /** 把结果里的音频落到 outDir，返回保存的文件清单。 */
  async saveTaskResult(task, { outDir, baseName } = {}) {
    if (task?.status !== 'succeeded') throw new AcemError('任务还没有成功，不能保存', { status: 0 })
    const song = task.result?.songs?.[0]
    if (!song) throw new AcemError('任务结果里没有歌曲', { status: 0 })
    const name = baseName || ('song-' + String(task.task_id).slice(0, 10))
    const files = {}
    const urls = [['mp3', song.audio_url], ['wav', song.wav_url], ['flac', song.flac_url]]
    for (const pair of urls) {
      const fmt = pair[0]
      const url = pair[1]
      if (!url) continue
      files[fmt] = await this.download(url, join(outDir, name + '.' + fmt))
    }
    return { files, song, warnings: task.result?.warnings ?? [] }
  }
}
