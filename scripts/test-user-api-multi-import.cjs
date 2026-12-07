// 从真实 SFC 提取 handleImport 方法体，用 mock 依赖验证批量导入行为
const fs = require('node:fs')
const assert = require('node:assert/strict')

const sfc = fs.readFileSync('src/renderer/views/Setting/components/UserApiModal.vue', 'utf8')
const marker = 'async handleImport()'
const start = sfc.indexOf(marker)
assert.ok(start > 0, 'handleImport 方法必须存在')
const braceStart = sfc.indexOf('{', start)
let depth = 0
let end = -1
for (let i = braceStart; i < sfc.length; i++) {
  if (sfc[i] === '{') depth++
  else if (sfc[i] === '}') {
    depth--
    if (depth === 0) { end = i; break }
  }
}
assert.ok(end > braceStart, '必须能定位方法体结束')
const body = sfc.slice(braceStart + 1, end)

const build = (showSelectDialog, readFile, importUserApi, userApi, dialog) =>
  new Function('showSelectDialog', 'readFile', 'importUserApi', 'userApi', 'dialog', `return async function(){${body}}`)(
    showSelectDialog, readFile, importUserApi, userApi, dialog,
  )

const makeCtx = (list = []) => ({
  dialogs: [],
  $dialog(options) { this.dialogs.push(options.message) },
  $t(key, params) { return params ? `${key}:${JSON.stringify(params)}` : key },
  userApi: { list },
})

const run = async({ files, existing = [], failRead = [], failImport = [], canceled = false }) => {
  const userApi = { list: [...existing] }
  const dialogs = []
  let importCalls = 0
  const method = build(
    async() => ({ canceled, filePaths: files }),
    async(filePath) => {
      if (failRead.includes(filePath)) throw new Error(`read fail ${filePath}`)
      return Buffer.from(`script:${filePath}`)
    },
    async(script) => {
      importCalls++
      const filePath = script.replace('script:', '')
      if (failImport.includes(filePath)) throw new Error(`bad api ${filePath}`)
      const next = [...userApi.list, { id: `api_${filePath}` }]
      return { apiList: next }
    },
    userApi,
    (message) => { dialogs.push(message) },
  )
  const ctx = makeCtx(userApi.list)
  ctx.$dialog = (options) => { dialogs.push(options.message) }
  await method.call(ctx)
  return { userApi, dialogs, importCalls }
}

;(async() => {
  // 1) 三个文件全部成功
  const ok = await run({ files: ['/a/one.js', '/a/two.js', '/a/three.js'] })
  assert.equal(ok.userApi.list.length, 3, '三个文件都应导入')
  assert.equal(ok.importCalls, 3)
  assert.equal(ok.dialogs.length, 0, '全部成功不应弹错误')

  // 2) 中间一个读取失败，其余仍继续
  const partial = await run({ files: ['/a/one.js', '/a/broken.js', '/a/three.js'], failRead: ['/a/broken.js'] })
  assert.equal(partial.userApi.list.length, 2, '读取失败不应中断其余文件')
  assert.equal(partial.importCalls, 2)
  assert.equal(partial.dialogs.length, 1, '有失败时应提示一次')
  assert.match(partial.dialogs[0], /user_api_import__summary/, '提示应含成功/失败数量')
  assert.match(partial.dialogs[0], /broken\.js/, '提示应含失败文件名')
  assert.match(partial.dialogs[0], /read fail/, '提示应含失败原因')

  // 3) 导入本身失败也不中断
  const importFail = await run({ files: ['/a/one.js', '/a/bad.js', '/a/three.js'], failImport: ['/a/bad.js'] })
  assert.equal(importFail.userApi.list.length, 2)
  assert.match(importFail.dialogs[0], /user_api_import__summary/)
  assert.match(importFail.dialogs[0], /bad api/, '导入异常原因应体现')

  // 4) 超限预检：现有 19 + 选中 2 = 21 > 20，应在导入前中止
  const overflow = await run({
    files: ['/a/one.js', '/a/two.js'],
    existing: Array.from({ length: 19 }, (_, i) => ({ id: `old_${i}` })),
  })
  assert.equal(overflow.importCalls, 0, '超限时不应发起任何导入')
  assert.equal(overflow.userApi.list.length, 19, '超限时列表不应变化')
  assert.equal(overflow.dialogs.length, 1)
  assert.match(overflow.dialogs[0], /user_api__max_tip/, '应提示数量上限')

  // 5) 现有 18 + 选中 2 = 20，恰好等于上限应允许
  const exact = await run({
    files: ['/a/one.js', '/a/two.js'],
    existing: Array.from({ length: 18 }, (_, i) => ({ id: `old_${i}` })),
  })
  assert.equal(exact.importCalls, 2, '恰好达到上限仍应导入')
  assert.equal(exact.userApi.list.length, 20)

  // 6) 取消选择不应导入
  const canceled = await run({ files: [], canceled: true })
  assert.equal(canceled.importCalls, 0)
  assert.equal(canceled.dialogs.length, 0)

  // 7) 空路径列表（用户确认但无文件）不应导入
  const empty = await run({ files: [] })
  assert.equal(empty.importCalls, 0)

  // 8) 选中数量本身超限（现有 0 + 21）
  const tooMany = await run({ files: Array.from({ length: 21 }, (_, i) => `/a/${i}.js`) })
  assert.equal(tooMany.importCalls, 0, '选中数量超限也应中止')

  console.log('PASS: 多文件逐个导入、单文件读取/导入失败不中断、超限预检中止、恰好到上限允许、取消与空选择、结果聚合计数')
})().catch((error) => { console.error(error); process.exitCode = 1 })
