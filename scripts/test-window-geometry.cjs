const fs = require('node:fs')
const ts = require('typescript')
const assert = require('node:assert/strict')
const source = fs.readFileSync('src/main/modules/winMain/windowGeometry.ts', 'utf8')
const moduleObject = { exports: {} }
new Function('exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(moduleObject.exports)
const area = { x: -1600, y: 40, width: 1600, height: 900 }
let bounds = { x: -1480, y: 100, width: 1000, height: 700 }
const normal = { ...bounds }
let nativeMax = false
let unmaxCalls = 0
const win = {
  getBounds: () => ({ ...bounds }),
  getNormalBounds: () => normal,
  isFullScreen: () => false,
  isMaximized: () => nativeMax,
  unmaximize: () => { unmaxCalls++; nativeMax = false },
  setBounds: next => { bounds = { ...next } },
}
const toggle = moduleObject.exports.createWindowMaximizer()
for (let i = 0; i < 4; i++) {
  assert.equal(toggle(win, area), true)
  assert.deepEqual(bounds, area, 'uses the current secondary display and work area origin')
  assert.equal(toggle(win, area), false)
  assert.deepEqual(bounds, normal, 'restore survives no-op unmaximize')
}
assert.equal(unmaxCalls, 4)
// An OS-native maximize happened before our first click: restore using normal bounds.
nativeMax = true; bounds = { ...area }
const fresh = moduleObject.exports.createWindowMaximizer()
assert.equal(fresh(win, area), false)
assert.deepEqual(bounds, normal)
console.log('PASS: 4 maximize/restore cycles, transparent-window native no-op, negative display coordinates, native maximize fallback')
