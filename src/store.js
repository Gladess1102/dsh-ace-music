/**
 * 本地状态：API 配置（含 key）与曲库索引。
 *
 * 全部放在 ~/.dsh/ace-music/（0700 目录、0600 文件），和 MCP 的 OAuth 令牌同处一地：
 *   config.json   API key / baseUrl / 模式 / 输出目录 / 前端端口
 *   library.json  生成的曲目索引（指向磁盘上的音频文件）
 */
import { join } from 'node:path'
import { homedir } from 'node:os'
import { readFile, writeFile, mkdir, rename, unlink } from 'node:fs/promises'

export const STATE_DIR = join(homedir(), '.dsh', 'ace-music')
export const CONFIG_FILE = join(STATE_DIR, 'config.json')
export const LIBRARY_FILE = join(STATE_DIR, 'library.json')

/** 默认把音频存到用户的音乐目录，和 Ace Music 产物摆在一起。 */
export const DEFAULT_OUT_DIR = join(homedir(), 'Music', 'ACE Music')

export const DEFAULT_CONFIG = {
  apiKey: '',
  baseUrl: 'https://api.acemusic.ai',
  /** api：只用 REST；mcp：只用 OAuth/MCP；auto：先 REST，余额不足时自动改用 MCP。 */
  mode: 'auto',
  outDir: DEFAULT_OUT_DIR,
  ui: { port: 8791, openBrowser: true },
}

const clone = (v) => JSON.parse(JSON.stringify(v))

async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')) } catch { return fallback }
}

async function writeJson(file, value, mode = 0o600) {
  await mkdir(STATE_DIR, { recursive: true, mode: 0o700 })
  const tmp = file + '.tmp'
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\n', { mode })
  await rename(tmp, file)
}

/** 深合并：只覆盖传进来的键，其余保留默认值。 */
export function mergeConfig(base, patch) {
  const out = { ...base }
  for (const [k, v] of Object.entries(patch ?? {})) {
    if (v === undefined) continue
    if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = mergeConfig({ ...(base?.[k] ?? {}) }, v)
    else out[k] = v
  }
  return out
}

export async function readConfig() {
  const saved = await readJson(CONFIG_FILE, {})
  const cfg = mergeConfig(clone(DEFAULT_CONFIG), saved)
  // 环境变量优先级最高：方便临时覆盖，不落盘。
  if (process.env.ACE_API_KEY) cfg.apiKey = process.env.ACE_API_KEY
  if (process.env.ACE_MUSIC_API_KEY) cfg.apiKey = process.env.ACE_MUSIC_API_KEY
  if (process.env.ACE_API_BASE_URL) cfg.baseUrl = process.env.ACE_API_BASE_URL
  return cfg
}

export async function writeConfig(patch) {
  const saved = await readJson(CONFIG_FILE, {})
  const next = mergeConfig(mergeConfig(clone(DEFAULT_CONFIG), saved), patch)
  await writeJson(CONFIG_FILE, next)
  return next
}

/** key 不能进浏览器/日志：只露头尾。 */
export function maskKey(key) {
  if (!key) return ''
  const s = String(key)
  if (s.length <= 12) return s.slice(0, 3) + '***'
  return s.slice(0, 10) + '…' + s.slice(-4)
}

export async function readLibrary() {
  const lib = await readJson(LIBRARY_FILE, { version: 1, entries: [] })
  if (!Array.isArray(lib.entries)) lib.entries = []
  return lib
}

export async function addLibraryEntry(entry) {
  const lib = await readLibrary()
  const idx = lib.entries.findIndex((e) => e.id === entry.id)
  if (idx >= 0) lib.entries[idx] = { ...lib.entries[idx], ...entry }
  else lib.entries.unshift(entry)
  lib.updatedAt = new Date().toISOString()
  await writeJson(LIBRARY_FILE, lib)
  return entry
}

export async function removeLibraryEntry(id) {
  const lib = await readLibrary()
  const hit = lib.entries.find((e) => e.id === id)
  lib.entries = lib.entries.filter((e) => e.id !== id)
  await writeJson(LIBRARY_FILE, lib)
  return hit ?? null
}

export async function deleteFile(file) {
  try { await unlink(file) } catch { /* 已经不在 */ }
}
