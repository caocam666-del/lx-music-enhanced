const fs = require('node:fs')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const ts = require('typescript')
const { parse, compileScript, compileTemplate } = require('@vue/compiler-sfc')
const { reactive, ref, computed, watch, nextTick } = require('vue')
const root = 'src/renderer/components/'
function load(code, imports, extra = {}) {
  const module = { exports: {} }
  vm.runInNewContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText, {
    module, exports: module.exports, require: id => { if (!(id in imports)) throw Error('Unexpected ' + id); return imports[id] }, console, setTimeout, clearTimeout, ...extra,
  })
  return module.exports
}
async function main() {
  const callbacks = [], cleanup = [], frames = new Map(), docEvents = new Map(), mediaEvents = new Map()
  let id = 0, samples = 0, disconnected = false
  const playing = ref(true)
  const media = { matches: false, addEventListener: (name, fn) => mediaEvents.set(name, fn), removeEventListener: name => mediaEvents.delete(name) }
  const doc = { hidden: false, documentElement: { classList: { contains: () => false } }, addEventListener: (name, fn) => docEvents.set(name, fn), removeEventListener: name => docEvents.delete(name) }
  const vue = { ref, reactive, computed, watch, onMounted: fn => callbacks.push(fn), onBeforeUnmount: fn => cleanup.push(fn) }
  const filename = root + 'layout/PlayDetail/SquareArtworkVisualizer.vue'
  const descriptor = parse(fs.readFileSync(filename, 'utf8')).descriptor
  const square = load(compileScript(descriptor, { id: 'qa-square' }).content, {
    '@common/utils/vueTools': vue,
    '@renderer/plugins/player': { getAnalyser: () => ({ frequencyBinCount: 128, getByteFrequencyData: bins => { samples++; bins.fill(190) } }) },
    '@renderer/store/player/state': { isPlay: playing },
  }, { document: doc, window: { matchMedia: () => media }, MutationObserver: class { observe() {} disconnect() { disconnected = true } }, requestAnimationFrame: fn => { frames.set(++id, fn); return id }, cancelAnimationFrame: frame => frames.delete(frame) }).default
  const squareState = square.setup({ size: 320 }, { expose() {} })
  squareState.bars.value = Array.from({ length: 28 }, () => ({ style: {} }))
  callbacks.splice(0).forEach(fn => fn())
  const tick = now => { const item = frames.entries().next().value; assert.ok(item); frames.delete(item[0]); item[1](now) }
  tick(16)
  assert.equal(samples, 1)
  assert.ok(squareState.bars.value.every(bar => Number(bar.style.transform.match(/[\d.]+/)[0]) > 0), 'real analyser energy must lift columns')
  // 暂停：不再瞬间归零，而是启动衰减帧，柱高逐渐回落
  playing.value = false; await nextTick()
  assert.equal(frames.size, 1, 'pause starts a decay frame instead of snapping to zero')
  assert.ok(squareState.bars.value.every(bar => Number(bar.style.transform.match(/[\d.]+/)[0]) > 0), 'bars still visible immediately after pause')
  let decayGuard = 0
  let previous = Infinity
  while (frames.size && decayGuard++ < 300) {
    tick(16 + decayGuard * 16)
    const current = Number(squareState.bars.value[0].style.transform.match(/[\d.]+/)[0])
    assert.ok(current <= previous + 1e-6, 'decay must be monotonic')
    previous = current
  }
  assert.equal(frames.size, 0, 'decay stops once settled')
  assert.ok(decayGuard > 5, 'decay lasts several frames (natural fade, not instant)')
  assert.ok(squareState.bars.value.every(bar => bar.style.transform === 'scaleY(0)'))
  playing.value = true; await nextTick(); assert.equal(frames.size, 1)
  doc.hidden = true; docEvents.get('visibilitychange')(); assert.equal(frames.size, 0)
  doc.hidden = false; media.matches = true; docEvents.get('visibilitychange')(); assert.equal(frames.size, 0); assert.ok(squareState.bars.value.every(bar => bar.style.transform === 'scaleY(0.08)'))
  media.matches = false; mediaEvents.get('change')(); assert.equal(frames.size, 1)
  cleanup.splice(0).forEach(fn => fn()); assert.equal(frames.size, 0); assert.equal(docEvents.size, 0); assert.equal(mediaEvents.size, 0); assert.ok(disconnected)

  const progressDescriptor = parse(fs.readFileSync(root + 'common/ProgressBar.vue', 'utf8')).descriptor
  const progress = load(progressDescriptor.script.content, {
    '@common/utils/vueTools': { ...vue, onMounted() {}, onBeforeUnmount() {} },
    '@renderer/store/player/state': { isPlay: ref(false) }, '@renderer/store/player/playProgress': { playProgress: { maxPlayTime: 100 } },
  }, { document: doc, window: { matchMedia: () => media }, requestAnimationFrame: () => 1, cancelAnimationFrame() {} }).default
  assert.equal(progress.props.waveWavelength.default, 4.17)
  assert.equal(progress.props.waveAmplitude.default, 2.4)
  const createWave = wavelength => progress.setup(reactive({ progress: 1, wave: true, waveWavelength: wavelength, waveAmplitude: wavelength === 4.17 ? 2.4 : 1.8 })).wavePath.value
  const countPeaks = path => { const pts = [...path.matchAll(/ Q ([\d.]+) ([\d.]+) /g)].map(m => Number(m[2])); return pts.filter((y, i) => i > 0 && i < pts.length - 1 && y > pts[i - 1] && y > pts[i + 1]).length }
  const normal = createWave(4.17), split = createWave(8.4)
  assert.ok(countPeaks(split) <= countPeaks(normal) * .6)
  assert.match(split, / L 100\.00 /, 'path terminates at exact seek thumb')

  const lyricSource = fs.readFileSync('src/renderer/utils/compositions/useLyric.js', 'utf8')
  const scrollBody = lyricSource.slice(lyricSource.indexOf('  const handleScrollLrc ='), lyricSource.indexOf('  const clearLyricScrollTimeout ='))
  function scrollTarget(split) {
    const container = { scrollTop: 0, clientHeight: 600, scrollHeight: 3000, getBoundingClientRect: () => ({ top: 100 }) }
    const line = { clientHeight: 80, getBoundingClientRect: () => ({ top: 1000 }) }
    const fn = new Function('dom_lyric', 'dom_lines', 'lyric', 'isSkipMouseEnter', 'isStopScroll', 'getScrollAnchorRatio', 'centerActiveLine', 'document', 'window', 'cancelScrollFn', 'onScrollStart', scrollBody + ';return handleScrollLrc')({ value: container }, [line], { line: 0 }, false, { value: false }, () => split ? .5 : .38, () => split, { documentElement: { classList: { contains: () => true } } }, {}, null, () => {})
    fn(0)
    return container.scrollTop
  }
  assert.equal(scrollTarget(false), 900 - 600 * .38)
  assert.equal(scrollTarget(true), 900 + 40 - 300)
  const lyricStyle = fs.readFileSync(root + 'layout/PlayDetail/LyricPlayer.vue', 'utf8')
  assert.ok(lyricStyle.includes('.lyricSpace { height: 50%; }'))
  assert.ok(lyricStyle.includes('getScrollAnchorRatio: () => isSplitLayout.value ? 0.5 : 0.38'))
  for (const file of ['layout/PlayBar/FullWidthProgress.vue', 'layout/PlayBar/MiddleWidthProgress.vue', 'layout/PlayBar/MiniCapsuleProgress.vue']) {
    const source = fs.readFileSync(root + file, 'utf8')
    assert.ok(source.includes("appSetting['common.playBarVisualization'] !== false && appSetting['player.audioVisualization']"))
  }
  console.log('PASS: real 28-column frequency response; pause/hidden/reduced/unmount stop frames; split peaks approximately halved, unchanged standard defaults, exact endpoint; split lyric center uses half-line correction and equal padding')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
