import test from 'node:test'
import assert from 'node:assert/strict'

/** 极简宿主替身：只实现插件用到的 ctx.tools / ctx.effect / ctx.inject。 */
function fakeCtx({ connection = null } = {}) {
  const tools = new Map()
  const routes = new Map()
  const ctx = {
    tools: {
      register(def) {
        tools.set(def.name, def)
        return () => tools.delete(def.name)
      },
    },
    effect(fn) { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
    logger: { warn() {}, info() {}, error() {} },
    _tools: tools,
    _routes: routes,
  }
  ctx.inject = (deps, cb) => {
    if (connection && deps.includes('connection')) {
      const child = { ...ctx, connection: { fetch: { register(options) { routes.set(options.path, options); return () => routes.delete(options.path) } } } }
      cb(child)
    }
    return undefined
  }
  return ctx
}

test('apply 注册了双通道工具', async () => {
  const { apply } = await import('../index.js')
  const ctx = fakeCtx()
  await apply(ctx)
  const names = [...ctx._tools.keys()].sort()
  for (const required of [
    'acemusic_config', 'acemusic_generate', 'acemusic_task', 'acemusic_tasks',
    'acemusic_download', 'acemusic_library', 'acemusic_ui', 'acemusic_status',
    'acemusic_login', 'acemusic_logout', 'acemusic_score', 'acemusic_transcribe',
    'acemusic_describe', 'acemusic_tools', 'acemusic_call',
  ]) {
    assert.ok(names.includes(required), '缺少工具 ' + required + '（现有：' + names.join(',') + '）')
  }
})

test('有 connection 时注册三个 Web 路由', async () => {
  const { apply } = await import('../index.js')
  const ctx = fakeCtx({ connection: true })
  await apply(ctx)
  const paths = [...ctx._routes.keys()].sort()
  assert.deepEqual(paths, ['/api/ace-music/audio', '/api/ace-music/img', '/api/ace-music/rpc'])
  const rpc = ctx._routes.get('/api/ace-music/rpc')
  const res = await rpc.fetch(new Request('http://localhost/api/ace-music/rpc', {
    method: 'POST',
    body: JSON.stringify({ method: 'state', params: {} }),
  }))
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.ok, true)
  assert.ok(body.status && typeof body.status.mode === 'string')
  assert.ok(Array.isArray(body.library))
})

test('未知 RPC 方法返回 404 语义', async () => {
  const { apply } = await import('../index.js')
  const ctx = fakeCtx({ connection: true })
  await apply(ctx)
  const rpc = ctx._routes.get('/api/ace-music/rpc')
  const res = await rpc.fetch(new Request('http://localhost/api/ace-music/rpc', {
    method: 'POST',
    body: JSON.stringify({ method: 'nope', params: {} }),
  }))
  assert.equal(res.status, 404)
  const body = await res.json()
  assert.equal(body.ok, false)
})

test('acemusic_config 能读回配置且不泄露明文 key', async () => {
  const { apply } = await import('../index.js')
  const ctx = fakeCtx()
  await apply(ctx)
  const out = await ctx._tools.get('acemusic_config').execute({ action: 'get' })
  assert.match(out, /mode = /)
  assert.doesNotMatch(out, /acem_live_J4P31rA47zSx4qfjsimOc5ySJFATInem7dkDSE0itRA/)
})

test('acemusic_library 在空曲库时给提示', async () => {
  const { apply } = await import('../index.js')
  const ctx = fakeCtx()
  await apply(ctx)
  const out = await ctx._tools.get('acemusic_library').execute({})
  assert.match(out, /曲库|未命名|\./)
})
