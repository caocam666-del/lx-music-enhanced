// Run from repository root: node src/renderer/components/layout/PlayDetail/flowField.test.cjs
const fs = require('node:fs')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const ts = require('typescript')
const dir = 'src/renderer/components/layout/PlayDetail/'
const helper = { exports: {} }
vm.runInNewContext(ts.transpileModule(fs.readFileSync(dir + 'flowField.js', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: helper.exports, Math, Number })
const { measureBands, smoothLevel, getFlowFields, liftFieldColor } = helper.exports
// 默认 lift=74（律动/静态的整体曝光控制）；动态流光调用方传 120 让暗封面也可见
assert.ok(Math.max(...liftFieldColor([2, 5, 10])) >= 74)
assert.ok(Math.max(...liftFieldColor([2, 5, 10], 120)) >= 110)
assert.equal(liftFieldColor([30, 10, 20])[0] / liftFieldColor([30, 10, 20])[1], 3)
assert.ok(Math.min(...liftFieldColor([0, 0, 0])) >= 42)
const silence = measureBands(new Uint8Array(128))
assert.equal(silence.energy, 0)
assert.equal(silence.bass, 0)
const bassBins = new Uint8Array(128); bassBins[1] = 230
assert.ok(measureBands(bassBins).bass > 0.4)
assert.equal(smoothLevel(0, 0, 1 / 30), 0)
const attack = smoothLevel(0, 1, 0.1)
const released = smoothLevel(1, 0, 0.1)
assert.ok(attack > 0.6 && released > 0.7 && released < 1)
let at30 = 0; let at60 = 0
for (let i = 0; i < 30; i++) at30 = smoothLevel(at30, 0.7, 1 / 30)
for (let i = 0; i < 60; i++) at60 = smoothLevel(at60, 0.7, 1 / 60)
assert.ok(Math.abs(at30 - at60) < 0.00001, 'envelope independent of refresh rate')
const a = getFlowFields(0)
const b = getFlowFields(2)
assert.ok(Math.abs(a[0].x - b[0].x) + Math.abs(a[0].y - b[0].y) > 0.09, 'flow must be visible over two seconds')
assert.ok(getFlowFields(0, 0.8, 0.7)[0].radius - a[0].radius > 0.15, 'audio must materially change field scale')

// Execute actual component setup with canvas and lifecycle doubles. No browser,
// audio source, interval or Vue DOM is needed to check the animation contract.
let now = 100
let sequence = 0
const frames = new Map()
const watchers = []
const lifecycle = {}
const documentEvents = new Map()
let draws = 0; let analyserReads = 0; let analyserRequests = 0; let disconnected = 0
const context = {
  createRadialGradient: () => ({ addColorStop() {} }), fillRect() { draws++ },
  save() {}, restore() {}, translate() {}, rotate() {}, drawImage() {},
}
const element = { width: 480, height: 270, getContext: () => context, getBoundingClientRect: () => ({ width: 1200, height: 800 }) }
const props = { cover: '', palette: [], playing: true, mode: 'static' }
const mediaEvents = new Map()
const media = { matches: false, addEventListener: (key, fn) => mediaEvents.set(key, fn), removeEventListener: key => mediaEvents.delete(key) }
const document = {
  hidden: false, documentElement: { classList: { contains: () => false } },
  addEventListener: (key, fn) => documentEvents.set(key, fn), removeEventListener: key => documentEvents.delete(key),
}
const hooks = {
  ref: () => ({ value: element }), watch: (read, fn) => watchers.push(fn),
  onMounted: fn => { lifecycle.mount = fn }, onBeforeUnmount: fn => { lifecycle.unmount = fn },
}
const observer = class { observe() {} disconnect() { disconnected++ } }
const componentScript = fs.readFileSync(dir + 'DetailFlowBackground.vue', 'utf8').match(/<script setup>([\s\S]*?)<\/script>/)[1]
vm.runInNewContext(ts.transpileModule(componentScript, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
  exports: {}, require: id => id.includes('vueTools') ? hooks : id === './flowField' ? helper.exports : id.includes('detailAccent') ? { parseRgbTriple: x => x } : {
    getAnalyser: () => { analyserRequests++; return { frequencyBinCount: 128, context: { sampleRate: 48000 }, getByteFrequencyData: bins => { analyserReads++; bins.fill(180) } } },
  },
  defineProps: () => props, window: { matchMedia: () => media }, document, Image: class {},
  performance: { now: () => now }, ResizeObserver: observer, MutationObserver: observer,
  requestAnimationFrame: fn => { const id = ++sequence; frames.set(id, fn); return id },
  cancelAnimationFrame: id => frames.delete(id), Uint8Array, Math, Number, console,
})
const step = (count = 1) => { for (let i = 0; i < count; i++) { now += 34; const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn(now)) } }
lifecycle.mount()
assert.equal(frames.size, 0, 'static mode must schedule no rAF, even during image/color initialization')
assert.equal(analyserRequests, 0)
props.mode = 'dynamic'; watchers[2](); step(30)
assert.ok(draws > 30 && frames.size === 1)
assert.equal(analyserRequests, 0, 'flow-only must not acquire audio analyser')
props.mode = 'rhythm'; watchers[2](); step(20)
assert.ok(analyserReads > 10)
props.playing = false; watchers[2](); const stoppedReads = analyserReads; step(180)
assert.equal(analyserReads, stoppedReads, 'pause must immediately stop audio reads')
assert.equal(frames.size, 0, 'release must eventually stop scheduling')
props.playing = true; watchers[2](); step(2)
document.hidden = true; documentEvents.get('visibilitychange')()
assert.equal(frames.size, 0)
document.hidden = false; documentEvents.get('visibilitychange')(); step(2)
media.matches = true; mediaEvents.get('change')()
assert.equal(frames.size, 0, 'reduced motion change must immediately cancel pending frame')
const reducedReads = analyserReads; step(10)
assert.equal(analyserReads, reducedReads)
media.matches = false; mediaEvents.get('change')(); step(2)
assert.equal(frames.size, 1)
lifecycle.unmount()
assert.equal(frames.size, 0)
assert.equal(documentEvents.size, 0)
assert.equal(mediaEvents.size, 0)
assert.equal(disconnected, 2)
console.log('PASS: visible deterministic flow, real bass response, frame-independent attack/release; static/flow/rhythm/pause/hidden/unmount lifecycle')
