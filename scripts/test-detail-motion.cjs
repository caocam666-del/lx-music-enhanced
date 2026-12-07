// 详情页动效回归：模板可编译 + 关键钩子存在 + 衰减曲线数值正确
// 运行：node scripts/test-detail-motion.cjs
const fs = require('node:fs')
const assert = require('node:assert/strict')
const Vue = require('vue')
const { parse, compileTemplate } = require('@vue/compiler-sfc')
const { renderToString } = require('@vue/server-renderer')
const pug = require('pug')

const read = file => fs.readFileSync(file, 'utf8')

// 1) 详情页模板：Pug → HTML → 编译（确保新增的 ref / before-leave 不破坏模板）
const detailFile = 'src/renderer/components/layout/PlayDetail/index.vue'
const detailSource = read(detailFile)
const detail = parse(detailSource).descriptor
const html = pug.render(detail.template.content, { doctype: 'html' })
assert.ok(html.includes('data-player-detail'), 'detail root marker retained')
assert.ok(/@before-leave|onBeforeLeave/.test(detail.template.content) || html.includes('onBeforeLeave'), 'leave hook bound in template')
const compiled = compileTemplate({ source: html, filename: detailFile, id: 'motion-test' })
assert.deepEqual(compiled.errors, [], 'detail template compiles')

// 2) 其它两个可视化组件模板编译
for (const file of [
  'src/renderer/components/layout/PlayDetail/SquareArtworkVisualizer.vue',
  'src/renderer/components/common/AudioVisualizer.vue',
]) {
  const sfc = parse(read(file)).descriptor
  const out = compileTemplate({ source: sfc.template.content, filename: file, id: 'motion-' + file })
  assert.deepEqual(out.errors, [], file + ' compiles')
}

// 3) SSR 渲染打开态：确认新增的 setup 字段被正确消费（不抛错）
const noop = () => {}
async function renderOpen(square) {
  const { code } = require('@vue/compiler-dom').compile(html, { mode: 'function', prefixIdentifiers: true })
  const render = new Function('Vue', code)(Vue)
  const app = Vue.createSSRApp({
    render,
    setup: () => ({
      isShowPlayerDetail: true, isSquareArtwork: square, isFullscreen: false,
      isPlay: false, visibled: true, detailView: 'lyric', detailStyle: {},
      appSetting: { 'playDetail.backgroundMode': 'theme', 'common.controlBtnPosition': 'right' },
      musicInfo: { id: 'fx', name: 'Motion song', singer: 'Artist', album: 'Album', pic: null },
      playMusicInfo: { musicInfo: null }, coverPalette: [],
      detailEnterActive: '', detailEnterFrom: '', detailLeaveActive: '', detailLeaveTo: '',
      handleDetailBeforeEnter: noop, handleDetailBeforeLeave: noop, handleAfterEnter: noop, handleAfterLeave: noop,
      handleContextMenu: noop, handleCoverLoad: noop, searchKeyword: noop, hideComment: noop,
    }),
  })
  app.config.globalProperties.$t = key => key
  for (const name of ['DetailFlowBackground', 'ControlBtnsLeftHeader', 'ControlBtnsRightHeader', 'common-audio-visualizer', 'LyricPlayer', 'detail-playlist', 'music-comment', 'play-bar', 'SquareArtworkVisualizer']) {
    app.component(name, { render: () => Vue.h('div', { 'data-regression-component': name }) })
  }
  return renderToString(app)
}
;(async () => {
assert.ok((await renderOpen(false)).includes('Motion song'))
assert.ok((await renderOpen(true)).includes('Motion song'))

// 4) 衰减曲线：按源码中的时间常数与阈值模拟，验证「平滑、单调、约 0.8s 归零」
const squareSource = read('src/renderer/components/layout/PlayDetail/SquareArtworkVisualizer.vue')
const circleSource = read('src/renderer/components/common/AudioVisualizer.vue')
const tauOf = source => Number(source.match(/DECAY_TAU = ([\d.]+)/)[1])
const squareTau = tauOf(squareSource)
const circleTau = tauOf(circleSource)
assert.ok(squareTau > 0.1 && squareTau < 0.3, 'square decay tau in natural range')
assert.equal(squareTau, circleTau, 'both visualizers share the same decay feel')

function simulate(tau, start, threshold, fps = 60) {
  let value = start
  let elapsed = 0
  const samples = []
  for (let i = 0; i < fps * 5; i++) {
    const dt = 1 / fps
    elapsed += dt
    value += (0 - value) * (1 - Math.exp(-dt / tau))
    if (value < threshold) value = 0
    samples.push(value)
    if (value === 0) break
  }
  return { elapsed, samples }
}
const run = simulate(squareTau, 1, 0.004)
assert.ok(run.elapsed > 0.6 && run.elapsed < 1.1, `settles in ~0.8s, got ${run.elapsed.toFixed(2)}s`)
for (let i = 1; i < run.samples.length; i++) {
  assert.ok(run.samples[i] <= run.samples[i - 1] + 1e-9, 'decay must be monotonic (no bounce)')
}
// 半衰期检查：约 0.1s 后仍保留明显余量，说明不是「瞬间消失」
const at100ms = simulate(squareTau, 1, 0.004).samples[Math.round(0.1 * 60)]
assert.ok(at100ms > 0.4, 'still clearly visible at 100ms')

// 5) 源码结构断言：暂停走衰减、归零停帧、减少动效直接归零
assert.ok(/frame = requestAnimationFrame\(decay\)/.test(squareSource), 'square visualizer uses decay loop on pause')
assert.ok(/peak > 0/.test(squareSource), 'square decay stops when settled')
assert.ok(/if \(!playing && energy < 0\.01\)/.test(circleSource), 'circle visualizer stops rAF when settled')
assert.ok(/createArtworkRotation/.test(detailSource), 'cover rotation controlled by artworkRotation (square straightens instead of freezing)')
assert.ok(/artworkRotation\.sync/.test(detailSource), 'cover rotation syncs on square/disc switch')
assert.ok(/transition: border-radius 320ms/.test(detailSource), 'cover radius morphs via transition')
assert.ok(/playEntranceStagger/.test(detailSource), 'staggered entrance implemented')
assert.ok(/planLayoutFlip|createFlipRunner|playLayoutFlip/.test(detailSource), 'layout swap FLIP animation implemented')
assert.ok(/handleDetailBeforeLeave/.test(detailSource), 'reverse FLIP on leave implemented')

console.log('PASS: detail motion — templates compile, SSR ok, decay monotonic ~' + run.elapsed.toFixed(2) + 's, all hooks present')
})().catch(error => { console.error(error); process.exitCode = 1 })
