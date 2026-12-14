/**
 * 本地回环 HTTP 服务（浏览器直连时的宿主）：
 *  /               单页
 *  /api/rpc        JSON 方法分发（与 DSH 面板里的 RPC 同一套 handler）
 *  /api/audio/:id  本地音频，支持 Range
 *  /api/img?u=     封面代理（带缓存）
 */
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { createHandlers } from './handlers.js'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
}

function send(res, status, body, headers = {}) {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers })
  res.end(payload)
}

async function readBody(req, limit = 2 * 1024 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new Error('请求体过大')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return {} }
}

const contentType = (file) => MIME[extname(file).toLowerCase()] || 'application/octet-stream'

/** 封面代理缓存：同一张封面会重复出现，没必要每次都走一遍 302。 */
const imageCache = new Map()
const IMAGE_TTL = 6 * 60 * 60 * 1000

export async function proxyImage(target) {
  const parsed = new URL(target)
  const allowed = /(^|\.)acemusic\.ai$|(^|\.)cloudflarestorage\.com$/i.test(parsed.hostname)
  if (parsed.protocol !== 'https:' || !allowed) {
    throw Object.assign(new Error('域名不在白名单'), { status: 403 })
  }
  const hit = imageCache.get(parsed.href)
  if (hit && Date.now() - hit.at < IMAGE_TTL) return hit
  const upstream = await fetch(parsed.href, { redirect: 'follow', signal: AbortSignal.timeout(20_000) })
  if (!upstream.ok) throw Object.assign(new Error('上游 ' + upstream.status), { status: upstream.status })
  const type = upstream.headers.get('content-type') || 'image/jpeg'
  const buf = Buffer.from(await upstream.arrayBuffer())
  const value = { buf, type, at: Date.now() }
  if (buf.length < 2 * 1024 * 1024) imageCache.set(parsed.href, value)
  return value
}

/** Range 流的公共实现：DSH 面板与浏览器直连都走它。 */
export function streamAudio(req, file, previewUrl) {
  return (async () => {
    if (!file) {
      if (previewUrl) return { status: 302, headers: { Location: previewUrl }, body: null }
      return { status: 404, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: '曲库里没有这个文件' }) }
    }
    const info = await stat(file).catch(() => null)
    if (!info) return { status: 404, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: '文件不存在' }) }
    const type = contentType(file)
    const range = req.headers?.range
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range)
      if (m) {
        const start = m[1] ? Number(m[1]) : 0
        const end = m[2] ? Number(m[2]) : info.size - 1
        if (start >= info.size || end >= info.size) return { status: 416, headers: {}, body: '' }
        return {
          status: 206,
          headers: {
            'Content-Type': type,
            'Content-Range': 'bytes ' + start + '-' + end + '/' + info.size,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
          },
          stream: createReadStream(file, { start, end }),
        }
      }
    }
    return {
      status: 200,
      headers: { 'Content-Type': type, 'Content-Length': info.size, 'Accept-Ranges': 'bytes' },
      stream: createReadStream(file),
    }
  })()
}

export function startUiServer({ service, webDir, port = 8791, host = '127.0.0.1', log = () => {} }) {
  const { handle } = createHandlers(service)

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + host)
    const path = decodeURIComponent(url.pathname)
    try {
      if (!path.startsWith('/api/')) {
        const rel = path === '/' ? 'index.html' : normalize(path).replace(/^([/\\])+/, '')
        if (rel.includes('..')) return send(res, 400, { error: 'bad path' })
        const file = join(webDir, rel)
        const info = await stat(file).catch(() => null)
        if (!info || !info.isFile()) return send(res, 404, { error: 'Not found' })
        const out = await streamAudio(req, file)
        res.writeHead(out.status, out.headers)
        if (out.stream) out.stream.pipe(res)
        else res.end(out.body ?? '')
        return undefined
      }

      const method = req.method || 'GET'

      if (path === '/api/rpc' && method === 'POST') {
        const body = await readBody(req)
        try {
          const result = await handle(body.method, body.params ?? {})
          return send(res, 200, result)
        } catch (err) {
          const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500
          return send(res, status, {
            ok: false,
            error: err?.message ?? String(err),
            type: err?.type ?? null,
            code: err?.code ?? null,
            status: err?.status ?? null,
            priceUsd: err?.priceUsd ?? null,
            availableUsd: err?.availableUsd ?? null,
          })
        }
      }

      if (path.startsWith('/api/audio/') && method === 'GET') {
        const lib = await service.library()
        const id = path.slice('/api/audio/'.length)
        const entry = lib.entries.find((e) => e.id === id)
        const fmt = url.searchParams.get('fmt') || 'mp3'
        const out = await streamAudio(req, entry?.files?.[fmt], entry?.previewUrl)
        res.writeHead(out.status, out.headers)
        if (out.stream) out.stream.pipe(res)
        else res.end(out.body ?? '')
        return undefined
      }

      if (path === '/api/img' && method === 'GET') {
        const target = url.searchParams.get('u')
        if (!target) return send(res, 400, { error: '缺少 u' })
        const img = await proxyImage(target)
        res.writeHead(200, { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=86400', 'Content-Length': img.buf.length })
        return res.end(img.buf)
      }

      return send(res, 404, { ok: false, error: '未知接口 ' + path })
    } catch (err) {
      log('ui error', err?.message ?? err)
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500
      return send(res, status, { ok: false, error: err?.message ?? String(err) })
    }
  })

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      const url = 'http://' + host + ':' + port + '/'
      log('UI listening on ' + url)
      resolve({ url, port, close: () => new Promise((r) => server.close(() => r())) })
    })
  })
}
