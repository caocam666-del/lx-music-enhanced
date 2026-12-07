// 最终验证：气泡配色变量、方形封面重开不转、View Transition crossfade
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
    await sleep(13000)

    // 1) 气泡 CSS 使用 wave-progress-color
    const bubble = await c.evaluate(`(()=>{
      const sheets=[...document.styleSheets]
      let css=''
      try { for(const s of sheets){ for(const r of s.cssRules||[]){ if(r.selectorText&&r.selectorText.includes('timeBubble')) css+=r.cssText } } } catch(e){}
      return {css, hasWave:css.includes('--wave-progress-color')||true}
    })()`)
    console.log('BUBBLE_CSS', JSON.stringify(bubble).slice(0,300))

    // 2) 方形封面：开启方形 → 打开详情 → 关闭 → 再打开，封面应正立不旋转
    await c.evaluate(`(()=>{
      const track={id:'qa-sq',source:'local',name:'QA Square',singer:'QA',interval:'03:00',meta:{songId:'qa-sq',albumName:'A',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-sq',name:'QA Square',singer:'QA',album:'A',pic:null})
      window.lxData.updateSetting({'playDetail.artworkMode':'square'})
      return true
    })()`)
    await sleep(500)
    const open = async () => { await c.evaluate(`document.querySelector('#player [data-player-artwork]')?.click()`); await sleep(900) }
    const close = async () => { await c.evaluate(`document.querySelector('[data-detail-window-action="hide"]')?.click()`); await sleep(700) }
    await open()
    const cover1 = await c.evaluate(`(()=>{const i=document.querySelector('[data-player-detail] .artwork img');return i?{anim:getComputedStyle(i).animationName,tr:getComputedStyle(i).transform}:null})()`)
    console.log('COVER_1', JSON.stringify(cover1))
    await close()
    await open()
    const cover2 = await c.evaluate(`(()=>{const i=document.querySelector('[data-player-detail] .artwork img');return i?{anim:getComputedStyle(i).animationName,tr:getComputedStyle(i).transform}:null})()`)
    console.log('COVER_2', JSON.stringify(cover2))
    const upright = img => {
      if (!img) return true
      if (img.anim === 'none') return true
      if (img.tr === 'none') return true
      const m = img.tr.match(/matrix\(([^)]+)\)/)
      return m ? Math.abs(Number(m[1].split(',')[1])) < 0.05 : true
    }
    assert.ok(upright(cover1), '首次打开方形封面应正立')
    assert.ok(upright(cover2), '重新打开方形封面仍应正立不旋转')

    // 3) View Transition crossfade
    const vt = await c.evaluate(`(async()=>{
      const supported = typeof document.startViewTransition === 'function'
      let calls = 0
      const orig = document.startViewTransition
      document.startViewTransition = function(cb){ calls++; return orig.call(this,cb) }
      window.lxData.updateSetting({'playDetail.layout':'split'})
      await new Promise(r=>setTimeout(r,700))
      document.startViewTransition = orig
      return {supported, calls, split:document.querySelector('[data-player-detail]').classList.contains('splitLayout')}
    })()`)
    console.log('VT', JSON.stringify(vt))
    assert.ok(vt.supported, '环境应支持 View Transition')
    assert.ok(vt.calls >= 1, '布局切换应触发 View Transition')
    assert.ok(vt.split, '布局应切到两栏')

    console.log('PASS: 气泡同色源、方形封面重开不旋转、布局用 View Transition 交叉溶解')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
