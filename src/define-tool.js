/**
 * defineTool 的本地兜底实现。
 *
 * 正常情况下工具由宿主的 @deepseek-ai/dsh-tools 定义（它会做参数校验与渲染约定）；
 * 但在非 DSH 环境（单元测试、独立脚本）里那份包不可达，于是退回这里的纯对象实现，
 * 保证 index.js 可以在普通 Node 里被加载与测试。
 */
export function defineTool(spec) {
  if (!spec || typeof spec !== 'object') throw new Error('defineTool 需要一个描述对象')
  if (!spec.name || typeof spec.name !== 'string') throw new Error('defineTool: 缺少 name')
  if (typeof spec.execute !== 'function') throw new Error('defineTool: 缺少 execute')
  return spec
}

export default { defineTool }
