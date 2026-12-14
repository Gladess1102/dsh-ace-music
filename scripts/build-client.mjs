#!/usr/bin/env node
/**
 * 把 web/ 下的工作台打包成 DSH 客户端插件 bundle：lib/client.js。
 *
 * 为什么不用 bundler：这份 UI 是零依赖的原生 JS，DSH 的客户端插件只要求一个
 * 约定形状的脚本（window.__ModuleLoader__.load + factory + exports.apply）。
 * 构建 = 读 web/client-wrapper.js，把 CSS 与 app 源码填进两个占位符。
 *
 * 用法：node scripts/build-client.mjs   （改了 web/ 下任何文件后跑一次）
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const appSrc = await readFile(join(root, 'web', 'app.js'), 'utf8')
const css = await readFile(join(root, 'web', 'style.css'), 'utf8')
const wrapper = await readFile(join(root, 'web', 'client-wrapper.js'), 'utf8')

if (/^\s*import\s/m.test(appSrc)) {
  console.error('✖ web/app.js 不应有 import 语句（客户端 bundle 只允许 require("react")）')
  process.exit(1)
}
if (!wrapper.includes('/*__CSS__*/') || !wrapper.includes('/*__APP__*/')) {
  console.error('✖ web/client-wrapper.js 缺少 /*__CSS__*/ 或 /*__APP__*/ 占位符')
  process.exit(1)
}

const body = appSrc.replace(/^export\s+function\s+mount/m, 'function mount')
const appModule = '(function () {\n' + body + '\nreturn mount\n})()'

// 用函数式替换：避免字符串里的 $& / $1 被当成替换模式解释。
const bundle = wrapper
  .replace('/*__CSS__*/', () => JSON.stringify(css))
  .replace('/*__APP__*/', () => appModule)

await mkdir(join(root, 'lib'), { recursive: true })
await writeFile(join(root, 'lib', 'client.js'), bundle, 'utf8')
console.log('✔ lib/client.js', (bundle.length / 1024).toFixed(1) + ' KB')
