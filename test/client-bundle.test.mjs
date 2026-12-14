import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

/** 极简 React 替身：bundle 只用到 createElement / useRef / useEffect。 */
const ReactStub = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useRef: (v) => ({ current: v }),
  useEffect: () => {},
}

/** 在 Node 里模拟 DSH 的客户端模块加载器。 */
async function loadBundle() {
  const source = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8')
  let spec = null
  globalThis.window = { __ModuleLoader__: { load: (s) => { spec = s } } }
  // eslint-disable-next-line no-new-func
  new Function('window', source)(globalThis.window)
  globalThis.window = undefined
  if (!spec) throw new Error('bundle 没有调用 __ModuleLoader__.load')
  const module = spec.factory((id) => {
    if (id === 'react') return ReactStub
    throw new Error('未知模块 ' + id)
  })
  return { spec, module }
}

test('客户端 bundle 声明了包名与 apply/inject', async () => {
  const { spec, module } = await loadBundle()
  assert.equal(spec.id, 'dsh-ace-music')
  assert.equal(typeof module.apply, 'function')
  assert.deepEqual(module.inject, ['slots'])
})

test('apply 注册侧栏入口与主面板，且 id/key 一致', async () => {
  const { module } = await loadBundle()
  const registrations = []
  const ctx = {
    slots: {
      inject(name, cb) { assert.ok(['sidebar.panellist', 'main'].includes(name)); cb() },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  module.apply(ctx)
  assert.equal(registrations.length, 2)
  const sidebar = registrations.find((r) => r.options.name === 'sidebar.panellist')
  const main = registrations.find((r) => r.options.name === 'main')
  assert.ok(sidebar, '缺少 sidebar.panellist 注册')
  assert.ok(main, '缺少 main 注册')
  assert.equal(sidebar.options.id, 'ace-music')
  assert.equal(main.options.key, 'ace-music', 'main 的 key 必须与侧栏 id 一致')
  assert.equal(typeof sidebar.component, 'function')
  assert.equal(typeof main.component, 'function')
})

test('没有 slots 服务时安全降级', async () => {
  const { module } = await loadBundle()
  assert.doesNotThrow(() => module.apply({}))
})
