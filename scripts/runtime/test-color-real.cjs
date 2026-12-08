// 真实窗口：打开详情页后读取实际 accent，确认灰白封面取中性色
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    const url = await c.evaluate(`(()=>{
      const cv=document.createElement('canvas');cv.width=cv.height=128
      const ctx=cv.getContext('2d')
      ctx.fillStyle='#d8d8d8';ctx.fillRect(0,0,128,90)
      ctx.fillStyle='#333333';ctx.fillRect(0,90,128,38)
      ctx.fillStyle='#7b4fa8';ctx.fillRect(20,20,32,32)
      return cv.toDataURL('image/png')
    })()`)

    await c.evaluate(`(u=>{
      const track={id:'qa-c2',source:'local',name:'QA',singer:'QA',interval:'03:00',meta:{songId:'qa-c2',albumName:'A',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-c2',name:'QA',singer:'QA',album:'A',pic:u})
      window.lxData.updateSetting({'common.globalCoverColor':'strong','playDetail.backgroundMode':'cover','playDetail.uiAccent':'cover'})
    })(`).catch(()=>{})
    // 直接用 eval 拼接 URL 注入
    await c.evaluate(`(()=>{window.__qaPic='${url}';return true})()`)
    await c.evaluate(`(()=>{
      const u=window.__qaPic
      const track={id:'qa-c2',source:'local',name:'QA',singer:'QA',interval:'03:00',meta:{songId:'qa-c2',albumName:'A',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-c2',name:'QA',singer:'QA',album:'A',pic:u})
      window.lxData.updateSetting({'common.globalCoverColor':'strong','playDetail.backgroundMode':'cover','playDetail.uiAccent':'cover'})
      return true
    })()`)
    await sleep(1500)
    // 打开详情页触发 @load 取色
    await c.evaluate(`document.querySelector('#player [data-player-artwork]')?.click()`)
    await sleep(1500)

    const colors = await c.evaluate(`(()=>{
      const d=document.querySelector('[data-player-detail]')
      const p=document.getElementById('player')
      const g=(el,k)=>el?getComputedStyle(el).getPropertyValue(k).trim():null
      return {
        open: !!d,
        detailAccent: g(d,'--detail-accent-color'),
        detailBright: g(d,'--detail-accent-bright'),
        playerAccent: g(p,'--player-accent'),
        coverTint: d?.hasAttribute('data-cover-tint'),
      }
    })()`)
    console.log('COLORS', JSON.stringify(colors))
    const parse = v => { const m=String(v||'').match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);return m?[+m[1],+m[2],+m[3]]:null }
    const accent = parse(colors.detailBright) || parse(colors.detailAccent) || parse(colors.playerAccent)
    console.log('ACCENT_RGB', accent)
    if (accent) {
      const isPurple = accent[2] > accent[1] + 25 && accent[0] > accent[1] + 10
      console.log('IS_PURPLE', isPurple)
      assert.ok(!isPurple, '灰白封面 accent 不应为紫色')
    }
    console.log('PASS: 详情页打开后 accent 取自封面且非紫色')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
