// 运行时验证：布局切换触发 FLIP 形变动画（含 scale），且同帧无裸露
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
    await sleep(13000)
    await c.evaluate(`(()=>{
      const track={id:'qa-flip',source:'local',name:'QA',singer:'QA',interval:'03:00',meta:{songId:'qa-flip',albumName:'A',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-flip',name:'QA',singer:'QA',album:'A',pic:null})
      return true
    })()`)
    await sleep(400)
    await c.evaluate(`document.querySelector('#player [data-player-artwork]')?.click()`)
    await sleep(1000)

    const result = await c.evaluate(`(async()=>{
      // 切到两栏，第一时间采样各元素的动画
      window.lxData.updateSetting({'playDetail.layout':'split'})
      await new Promise(r=>setTimeout(r,50))
      const d=document.querySelector('[data-player-detail]')
      const sels=['.main > .left','[data-detail-pane]','.detailFooter','.artwork']
      const info=sels.map(s=>{
        const e=d.querySelector(s)
        if(!e)return {sel:s,found:false}
        const anims=e.getAnimations()
        const scales=anims.map(a=>{
          const kf=a.effect.getKeyframes()
          return kf.some(k=>typeof k.transform==='string'&&k.transform.includes('scale'))
        })
        return {sel:s,found:true,count:anims.length,hasScale:scales.some(Boolean)}
      })
      await new Promise(r=>setTimeout(r,700))
      return {info,split:d.classList.contains('splitLayout')}
    })()`)
    console.log('FLIP', JSON.stringify(result))

    const withAnim = result.info.filter(x => x.found && x.count > 0)
    assert.ok(withAnim.length >= 2, '至少两个顶层块应有 FLIP 动画')
    assert.ok(withAnim.some(x => x.hasScale), '应有形变放缩（scale）')
    assert.ok(result.split, '布局应切到两栏')
    console.log('PASS: 布局切换有形变放缩的 FLIP 动画')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
