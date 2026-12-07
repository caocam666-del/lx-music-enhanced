// Regression: rendering an open detail view must not require CSS Modules when
// the SFC has only plain styles. Run: node scripts/test-detail-template.cjs
const fs = require('node:fs')
const assert = require('node:assert/strict')
const Vue = require('vue')
const { parse } = require('@vue/compiler-sfc')
const { compile } = require('@vue/compiler-dom')
const { renderToString } = require('@vue/server-renderer')
const pug = require('pug')
const source = fs.readFileSync('src/renderer/components/layout/PlayDetail/index.vue', 'utf8')
const { descriptor } = parse(source)
assert.ok(!descriptor.styles.some(style => style.module))
assert.ok(!descriptor.template.content.includes('$style'), 'plain-style detail template must not reference $style')
const html = pug.render(descriptor.template.content, { doctype: 'html' })
const { code } = compile(html, { mode: 'function', prefixIdentifiers: true })
const render = new Function('Vue', code)(Vue)
const noop = () => {}
async function check(open, square) {
  const app = Vue.createSSRApp({
    render,
    setup: () => ({
      isShowPlayerDetail: open, isSquareArtwork: square, isFullscreen: false,
      isPlay: false, visibled: false, detailView: 'lyric', detailStyle: {},
      appSetting: { 'playDetail.backgroundMode': 'theme', 'common.controlBtnPosition': 'right' },
      musicInfo: { id: 'fixture', name: 'Regression song', singer: 'Artist', album: 'Album', pic: null },
      playMusicInfo: { musicInfo: null }, coverPalette: [], nextArtworkModeTitle: 'Switch cover',
      detailEnterActive: '', detailEnterFrom: '', detailLeaveActive: '', detailLeaveTo: '',
      handleDetailBeforeEnter: noop, handleDetailBeforeLeave: noop, handleAfterEnter: noop, handleAfterLeave: noop,
      handleContextMenu: noop, handleCoverLoad: noop, searchKeyword: noop,
      toggleArtworkMode: noop, hideComment: noop,
    }),
  })
  app.config.globalProperties.$t = key => key
  for (const name of ['DetailFlowBackground', 'ControlBtnsLeftHeader', 'ControlBtnsRightHeader', 'common-audio-visualizer', 'LyricPlayer', 'detail-playlist', 'music-comment', 'play-bar', 'SquareArtworkVisualizer']) {
    app.component(name, { render: () => Vue.h('div', { 'data-regression-component': name }) })
  }
  const output = await renderToString(app)
  if (open) {
    assert.ok(output.includes('Regression song'))
    assert.ok(output.includes('data-regression-component="LyricPlayer"'))
    assert.ok(output.includes('data-regression-component="play-bar"'))
    assert.equal(output.includes('artworkSquare'), square)
  } else assert.ok(!output.includes('Regression song'))
}
;(async () => {
  await check(false, false)
  await check(true, false)
  await check(true, true)
  console.log('PASS: detail closed, open disc, open square; lyric and footer mount together')
})().catch(error => { console.error(error); process.exitCode = 1 })
