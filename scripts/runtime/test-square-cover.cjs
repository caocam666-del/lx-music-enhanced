// 验证方形封面重新打开后不旋转（注入真实封面图让 img 渲染）
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='
;(async () => {
  const c = await connect()
  try {
    // 注入带封面的曲目并开启方形
    await c.evaluate(`(()=>{
      const track={id:'qa-sq2',source:'local',name:'QA Square',singer:'QA',interval:'03:00',meta:{songId:'qa-sq2',albumName:'A',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-sq2',name:'QA Square',singer:'QA',album:'A',pic:'${PNG}'})
      window.lxData.updateSetting({'playDetail.artworkMode':'square'})
      return true
    })()`)
    await sleep(500)
    const open = async () => { await c.evaluate(`document.querySelector('#player [data-player-artwork]')?.click()`); await sleep(1000) }
    const close = async () => { await c.evaluate(`document.querySelector('[data-detail-window-action="hide"]')?.click()`); await sleep(700) }
    await open()
    const read = () => c.evaluate(`(()=>{const i=document.querySelector('[data-player-detail] .artwork img');if(!i)return {noImg:true};const cs=getComputedStyle(i);return {anim:cs.animationName,tr:cs.transform,state:cs.animationPlayState}})()`)
    const cover1 = await read()
    console.log('COVER_1', JSON.stringify(cover1))
    await close()
    await open()
    const cover2 = await read()
    console.log('COVER_2', JSON.stringify(cover2))
    const upright = img => {
      if (!img || img.noImg) return false
      if (img.anim === 'none' || img.tr === 'none') return true
      const m = img.tr.match(/matrix\(([^)]+)\)/)
      return m ? Math.abs(Number(m[1].split(',')[1])) < 0.05 : img.anim === 'none'
    }
    assert.ok(!cover1.noImg && !cover2.noImg, '封面图应渲染')
    assert.ok(upright(cover1), '首次打开方形封面应正立')
    assert.ok(upright(cover2), '重新打开方形封面仍应正立不旋转')
    console.log('PASS: 方形封面首次与重新打开均正立，不再旋转')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
