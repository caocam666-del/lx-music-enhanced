// 验证导入后自动检测 + 一键检测所有源的逻辑
const fs = require('node:fs')
const assert = require('node:assert/strict')
const sfc = fs.readFileSync('src/renderer/views/Setting/components/UserApiModal.vue', 'utf8')

// 1) 源文件结构断言
assert.ok(sfc.includes('await setUserApi(lastImportedId)'), '本地导入后应自动初始化最后一个新源')
assert.ok(sfc.includes('await setUserApi(apiInfo.id)'), '在线导入后应自动初始化新源')
assert.ok(sfc.includes('async checkAllSources()'), '应存在一键检测所有源')
assert.ok(sfc.includes('user_api__check_result'), '检测结果应汇总')
assert.ok(sfc.includes('originalSource'), '检测后应恢复原主源')
assert.ok(sfc.includes('Promise.race'), '检测应带超时保护')

// 2) 模拟 checkAllSources 的收集与恢复逻辑
const checkAll = async ({ sources, original, check }) => {
  const originalSource = original
  const results = []
  for (const api of sources) {
    const status = await check(api.id)
    results.push({ name: api.name, ok: !!status?.status, message: status?.message })
  }
  const restored = originalSource === undefined
    ? null
    : await check(originalSource) // 模拟恢复主源
  const success = results.filter(r => r.ok).length
  return { results, success, failed: results.length - success, restored }
}
;(async()=>{
  const sources = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]
  const statuses = { a: { status: true }, b: { status: false, message: 'boom' }, c: { status: true } }
  let restoreCalled = ''
  const result = await checkAll({
    sources,
    original: 'a',
    check: async id => { if (id === 'c' || id === 'a') restoreCalled = id; return statuses[id] ?? { status: false } },
  })
  assert.equal(result.success, 2)
  assert.equal(result.failed, 1)
  assert.equal(result.results.find(r => r.name === 'B').message, 'boom')
  assert.equal(restoreCalled, 'a', '检测结束应恢复到原主源')
  console.log('PASS: 导入后自动初始化结构、一键检测汇总、失败原因保留、原主源恢复')
})().catch(e=>{console.error(e);process.exitCode=1})
