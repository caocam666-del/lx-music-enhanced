// 验证：自定义源卡片 UI + 详情页布局 FLIP
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
    await sleep(13000)

    // 1) 自定义源设置区卡片结构（无自定义源时应有说明，管理入口存在）
    await c.evaluate(`location.hash='#/setting?name=playback_audio'`)
    await sleep(900)
    const src = await c.evaluate(`(()=>({cards:document.querySelectorAll('[class*="sourceCard"]').length,manage:document.body.innerText.includes('自定义源管理'),text:document.body.innerText.slice(0,500)}))()`)
    console.log('SOURCE', JSON.stringify(src).slice(0,600))
    assert.ok(src.manage, '自定义源管理入口应存在')

    // 2) 详情页打开并切换布局，检查 FLIP 动画被触发
    await c.evaluate(`(()=>{
      const track={id:'qa-flip',source:'local',name:'QA Flip Track',singer:'QA',interval:'03:00',meta:{songId:'qa-flip',albumName:'Album',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-flip',name:'QA Flip Track',singer:'QA',album:'Album',pic:null,lrc:'[00:00.00]q'})
      return true
    })()`)
    await sleep(400)
    await c.evaluate(`document.querySelector('#player [data-player-artwork]')?.click()`)
    await sleep(900)
    assert.ok(await c.evaluate(`!!document.querySelector('[data-player-detail]')`), '详情应打开')

    // 记录切换前几何
    const before = await c.evaluate(`(()=>{const q=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};return {left:q('[data-player-detail] .left'),footer:q('[data-player-detail] [data-detail-footer]'),art:q('[data-player-detail] .artwork')}})()`)
    // 切到两栏并在动画进行中检测动画数
    const animsDuring = await c.evaluate(`(async()=>{
      window.lxData.updateSetting({'playDetail.layout':'split'})
      await new Promise(r=>setTimeout(r,60))
      const d=document.querySelector('[data-player-detail]')
      const anims=[...(d?.querySelectorAll('.left,.artwork,.detailFooter,[data-detail-pane]')||[])].map(e=>e.getAnimations?.().length||0)
      return {anims,total:anims.reduce((a,b)=>a+b,0)}
    })()`)
    console.log('ANIMS_DURING', JSON.stringify(animsDuring))
    await sleep(600)
    const after = await c.evaluate(`(()=>{const q=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};return {split:document.querySelector('[data-player-detail]').classList.contains('splitLayout'),left:q('[data-player-detail] .left'),footer:q('[data-player-detail] [data-detail-footer]'),art:q('[data-player-detail] .artwork')}})()`)
    console.log('GEOMETRY', JSON.stringify({before,after}))
    assert.ok(after.split, '两栏布局应生效')
    const changed = Math.abs(before.left.x - after.left.x) > 20 || Math.abs(before.footer.w - after.footer.w) > 40 || Math.abs(before.art.w - after.art.w) > 20
    assert.ok(changed, '布局切换应改变元素位置/尺寸')
    assert.ok(animsDuring.total > 0, '布局切换应触发 WAAPI 动画')

    // 切回常规
    await c.evaluate(`window.lxData.updateSetting({'playDetail.layout':'standard'});true`)
    await sleep(600)
    assert.ok(!(await c.evaluate(`document.querySelector('[data-player-detail]').classList.contains('splitLayout')`)), '应切回常规')

    console.log('PASS: 自定义源入口存在、布局切换触发 FLIP 动画且几何真实变化')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
