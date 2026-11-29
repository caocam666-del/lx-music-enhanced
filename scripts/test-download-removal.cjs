const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('typescript')
const source = fs.readFileSync('src/renderer/store/download/action.ts', 'utf8')
const start = source.indexOf('export const removeDownloadTasks =')
assert.ok(start > 0)
const code = ts.transpileModule(source.slice(start), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText
const removed = []
const downloadList = [{ id: 'keep-running' }, { id: 'remove-running' }, { id: 'keep-paused' }]
const running = new Map([['keep-running', true], ['remove-running', true]])
const moduleObject = { exports: {} }
let persisted
let changed = 0
new Function('exports', 'downloadTasksRemove', 'downloadList', 'runingTask', 'window', 'arrPush', 'checkStartTask', code)(
  moduleObject.exports, async ids => { persisted = ids }, downloadList, running,
  { lx: { worker: { download: { removeTask: async id => { removed.push(id) } } } }, app_event: { downloadListUpdate: () => { changed++ } } },
  (target, values) => target.push(...values), async () => {})
;(async () => {
  await moduleObject.exports.removeDownloadTasks(['remove-running'])
  assert.deepEqual(persisted, ['remove-running'])
  assert.deepEqual(removed, ['remove-running'])
  assert.ok(running.has('keep-running'))
  assert.deepEqual(downloadList.map(task => task.id), ['keep-running', 'keep-paused'])
  assert.equal(changed, 1)
  console.log('PASS: removing selected downloads never stops unrelated running tasks')
})().catch(error => { console.error(error); process.exitCode = 1 })
