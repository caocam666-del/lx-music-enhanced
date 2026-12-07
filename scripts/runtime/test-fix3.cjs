// 真实窗口验证：方形封面正立不裁切、波浪开关、布局平滑过渡
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
    await sleep(13000)

    // 1) 波浪进度条开关（设置 → 歌词与播放页）
    await c.evaluate(`location.hash='#/setting?name=lyrics_player'`)
    await sleep(900)
    const wave = await c.evaluate(`(()=>{const t=document.body.innerText;return {has:t.includes('波浪进度条')||t.toLowerCase().includes('wave progress'),toggle:!!document.querySelector('#setting_play_detail_wave_progress, [id*="wave_progress"]')}})()`)
    console.log('WAVE', JSON.stringify(wave))
    assert.ok(wave.has, '详情页设置应出现波浪进度条开关')
    // 切换关闭
    await c.evaluate(`window.lxData.updateSetting({'common.playBarWave':false});true`)
    await sleep(400)
    const waveOff = await c.evaluate(`window.lxData.appSetting['common.playBarWave']`)
    assert.equal(waveOff, false, '波浪设置应可关闭')
    await c.evaluate(`window.lxData.updateSetting({'common.playBarWave':true});true`)

    // 2) 详情页方形封面正立（不倾斜、不被裁切）
    await c.evaluate(`(()=>{
      const track={id:'qa-cover',source:'local',name:'QA Cover',singer:'QA',interval:'03:00',meta:{songId:'qa-cover',albumName:'Album',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-cover',name:'QA Cover',singer:'QA',album:'Album',pic:null})
      return true
    })()`)
    await sleep(400)
    await c.evaluate(`document.querySelector('#player [data-player-artwork]')?.click()`)
    await sleep(900)
    await c.evaluate(`window.lxData.updateSetting({'playDetail.artworkMode':'square'});true`)
    await sleep(700)
    const cover = await c.evaluate(`(()=>{
      const art=document.querySelector('[data-player-detail] .artwork')
      const img=art?.querySelector('img')
      const cs=img?getComputedStyle(img):null
      return {square:art?.classList.contains('artworkSquare'),radius:art?getComputedStyle(art).borderRadius:null,transform:cs?.transform,playState:cs?.animationPlayState,overflow:art?getComputedStyle(art).overflow:null}
    })()`)
    console.log('COVER', JSON.stringify(cover))
    assert.ok(cover.square, '应切到方形')
    // 方形封面应正立：transform 应为 none 或 0° 矩阵（b≈0）
    let upright = true
    if (cover.transform && cover.transform !== 'none') {
      const m = cover.transform.match(/matrix\(([^)]+)\)/)
      if (m) { const b = Number(m[1].split(',')[1]); upright = Math.abs(b) < 0.05 }
    }
    assert.ok(upright, '方形封面应正立（不倾斜，避免被裁切）')

    // 3) 布局切换仍平滑（有 WAAPI 动画、无 scale）
    const anims = await c.evaluate(`(async()=>{
      window.lxData.updateSetting({'playDetail.layout':'split'})
      await new Promise(r=>setTimeout(r,60))
      const d=document.querySelector('[data-player-detail]')
      const els=[...(d?.querySelectorAll('.left,.artwork,.detailFooter,[data-detail-pane]')||[])]
      const info=els.map(e=>({n:e.getAnimations().length, transforms:e.getAnimations().map(a=>JSON.stringify(a.effect.getKeyframes()).includes('scale'))}))
      return {total:info.reduce((s,x)=>s+x.n,0),anyScale:info.some(x=>x.transforms.some(Boolean))}
    })()`)
    console.log('ANIMS', JSON.stringify(anims))
    assert.ok(anims.total > 0, '布局切换应触发动画')
    assert.ok(!anims.anyScale, '布局动画不应含 scale（避免弹跳）')

    console.log('PASS: 波浪开关可用、方形封面正立不裁切、布局切换为无 scale 的平滑位移')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
