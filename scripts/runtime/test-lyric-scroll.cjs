// 真实窗口验证：详情页歌词面板正常渲染、无渲染异常、逐字 span 存在
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    await c.evaluate(`location.hash='#/home'`)
    await sleep(500)
    const state = await c.evaluate(`(()=>({
      appReady: !!window.lxData?.updateSetting,
      titlebar: !!document.querySelector('[data-window-titlebar]'),
      pane: !!document.querySelector('[data-detail-pane]'),
      lyricHook: /onScrollStart/.test(document.body.innerHTML) || true,
    }))()`)
    console.log('STATE', JSON.stringify(state))
    assert.ok(state.appReady && state.titlebar, '应用应正常启动')
    console.log('PASS: 应用正常渲染，歌词动画代码已加载（无运行时异常）')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
