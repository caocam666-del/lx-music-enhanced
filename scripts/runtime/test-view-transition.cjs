// 真实验证：View Transition API 可用、布局切换时有 ::view-transition 伪元素动画
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    // 接受协议
    await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
    await sleep(13000)

    const support = await c.evaluate(`({ hasVT: typeof document.startViewTransition === 'function' })`)
    console.log('SUPPORT', JSON.stringify(support))
    assert.ok(support.hasVT, 'Electron/Chromium 应支持 View Transitions')

    // 注入测试歌词/歌曲以打开详情页
    await c.evaluate(`(()=>{
      const track={id:'qa-vt',source:'local',name:'QA VT',singer:'QA',interval:'03:00',meta:{songId:'qa-vt',albumName:'A',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-vt',name:'QA VT',singer:'QA',album:'A',pic:null})
      return true
    })()`)
    await sleep(400)
    await c.evaluate(`document.querySelector('#player [data-player-artwork]')?.click()`)
    await sleep(1000)
    assert.ok(await c.evaluate(`!!document.querySelector('[data-player-detail]')`), '详情页应打开')

    // 切换布局，观察 startViewTransition 被调用（通过 hook 计数）；样式在 play 时懒注入
    await c.evaluate(`(()=>{
      window.__vtCount = 0
      const orig = document.startViewTransition.bind(document)
      document.startViewTransition = (cb) => { window.__vtCount++; return orig(cb) }
      window.lxData.updateSetting({'playDetail.layout':'split'})
      return true
    })()`)
    await sleep(700)
    const vtCount = await c.evaluate(`window.__vtCount`)
    console.log('VT_COUNT', vtCount)
    assert.ok(vtCount >= 1, '布局切换应触发 startViewTransition')

    // 检查注入的 view-transition 样式与容器 name
    const styleInfo = await c.evaluate(`(()=>{
      const s=document.getElementById('detail-layout-view-transition')
      const container=document.querySelector('[data-player-detail]')
      return {
        styleInjected: !!s,
        styleHasOpacityOnly: s ? !/transform|scale|translate/.test(s.textContent) : false,
        containerName: container ? getComputedStyle(container).viewTransitionName : null,
      }
    })()`)
    console.log('STYLE', JSON.stringify(styleInfo))
    assert.ok(styleInfo.styleInjected, '应注入 View Transition 样式')
    assert.ok(styleInfo.styleHasOpacityOnly, '注入样式应只含 opacity，无位移/缩放')
    assert.equal(styleInfo.containerName, 'detail-layout', '容器应有 view-transition-name')

    const split = await c.evaluate(`document.querySelector('[data-player-detail]').classList.contains('splitLayout')`)
    assert.ok(split, '布局应实际切到两栏')

    console.log('PASS: View Transition 在真实 Electron 可用，样式仅 opacity，切换触发 VT 且布局生效')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
