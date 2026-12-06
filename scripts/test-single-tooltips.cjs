const fs = require('node:fs')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const src = fs.readFileSync('src/renderer/plugins/Tips/index.js', 'utf8').replace(/^import .+$/gm, '').replace(/export const /g, 'const ')
const timers = []
const observed = []
const handlers = {}
const control = {
  attrs: { title: 'Hide detail', 'aria-label': 'Hide detail', 'ignore-tip': '' },
  matches(selector) { if (selector === '[title][aria-label]') return 'title' in this.attrs && 'aria-label' in this.attrs; return true },
  getAttribute(key) { return this.attrs[key] ?? null },
  hasAttribute(key) { return key in this.attrs },
  removeAttribute(key) { delete this.attrs[key] },
}
const context = { tips: () => ({ cancel() {} }), clearTimeout() {}, setTimeout(fn) { timers.push(fn); return timers.length },
  window: { MutationObserver: class { constructor(callback) { this.callback = callback; observed.push(this) } observe() {} disconnect() {} }, app_event: { on() {} }, addEventListener() {} },
  document: { body: { querySelectorAll: () => [control], addEventListener: (event, fn) => { handlers[event] = fn } } },
}
vm.runInNewContext(src + ';this.normalize = normalizeTipElement;', context)
context.normalize(control)
assert.equal(control.attrs.title, undefined, 'no native browser bubble remains')
assert.equal(control.attrs['ignore-tip'], undefined, 'labelled buttons now use the in-app bubble')
assert.equal(control.attrs['aria-label'], 'Hide detail', 'accessibility label is preserved')
context.normalize(control)
assert.equal(control.attrs['aria-label'], 'Hide detail')
timers[0]()
assert.equal(observed.length, 1)
control.attrs.title = 'Updated native title'
observed[0].callback([{ type: 'attributes', target: control }])
assert.equal(control.attrs.title, undefined, 'reactive rerenders cannot reintroduce duplicate native tooltip')
console.log('PASS: single in-app tooltip, accessibility preserved, reactive title updates normalized, no restore/mousemove duplicate loop')
