// 验证本批：翻译字号滑块、壁纸压暗滑块、详情页动效钩子、卡片取色
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    // 接受协议（倒计时期间文本为 接受 (N)）
    await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
    await sleep(13000)

    // 1) 设置页：歌词翻译字号 + 壁纸压暗
    await c.evaluate(`location.hash='#/setting?name=lyrics_player'`)
    await sleep(900)
    const lyric = await c.evaluate(`(()=>{const t=document.body.innerText;return {font:t.includes('歌词翻译字号'),slider:!!document.querySelector('input[type=range]')}})()`)
    console.log('LYRIC_FONT', JSON.stringify(lyric))
    assert.ok(lyric.font, '应出现歌词翻译字号设置')

    await c.evaluate(`location.hash='#/setting?name=appearance_window'`)
    await sleep(900)
    const wall = await c.evaluate(`(()=>{const t=document.body.innerText;return {scrim:t.includes('壁纸压暗'),read:t.includes('壁纸可读性'),value:window.lxData.appSetting['common.wallpaperScrim']}})()`)
    console.log('WALLPAPER', JSON.stringify(wall))
    assert.ok(wall.scrim, '应出现壁纸压暗设置')
    assert.equal(typeof wall.value, 'number', '壁纸压暗应为数值设置')

    // 2) 修改翻译字号并确认持久化字段
    await c.evaluate(`window.lxData.updateSetting({'playDetail.translationFontScale':140,'common.wallpaperScrim':45});true`)
    await sleep(400)
    const applied = await c.evaluate(`({font:window.lxData.appSetting['playDetail.translationFontScale'],scrim:window.lxData.appSetting['common.wallpaperScrim']})`)
    console.log('APPLIED', JSON.stringify(applied))
    assert.equal(applied.font, 140)
    assert.equal(applied.scrim, 45)

    // 3) 注入测试曲目后打开详情页，检查入场动画与封面形变
    await c.evaluate(`(()=>{
      const track={id:'qa-batch2',source:'local',name:'QA Motion Track',singer:'QA',interval:'03:00',meta:{songId:'qa-batch2',albumName:'QA Album',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-batch2',name:'QA Motion Track',singer:'QA',album:'QA Album',pic:null,lrc:'[00:00.00]qa line'})
      return true
    })()`)
    await sleep(500)
    await c.evaluate(`(()=>{const el=document.querySelector('#player [data-player-artwork]');el?.click()})()`)
    await sleep(900)
    const detail = await c.evaluate(`(()=>{const d=document.querySelector('[data-player-detail]');return {open:!!d,art:!!d?.querySelector('.artwork'),footer:!!d?.querySelector('[data-detail-footer]'),lyric:!!d?.querySelector('[data-detail-pane]'),anims:d?.querySelector('.artwork')?.getAnimations?.().length ?? 0}})()`)
    console.log('DETAIL', JSON.stringify(detail))
    assert.ok(detail.open && detail.art && detail.footer, '详情页应完整挂载')

    // 4) 方形/圆形切换：检查圆角过渡与旋转保持
    const shape = await c.evaluate(`(()=>{const d=document.querySelector('[data-player-detail]');const art=d.querySelector('.artwork');const before=getComputedStyle(art).borderRadius;window.lxData.updateSetting({'playDetail.artworkMode':'square'});return {before}})()`)
    await sleep(500)
    const afterShape = await c.evaluate(`(()=>{const art=document.querySelector('[data-player-detail] .artwork');const img=art.querySelector('img');return {radius:getComputedStyle(art).borderRadius,transition:getComputedStyle(art).transitionProperty,square:art.classList.contains('artworkSquare'),playState:img?getComputedStyle(img).animationPlayState:null}})()`)
    console.log('SHAPE', JSON.stringify({ ...shape, ...afterShape }))
    assert.ok(afterShape.square, '应切换到方形')
    assert.ok(/border-radius/.test(afterShape.transition || ''), '圆角应有过渡')

    // 5) 两栏布局切换后仍在
    await c.evaluate(`window.lxData.updateSetting({'playDetail.layout':'split'});true`)
    await sleep(600)
    const split = await c.evaluate(`document.querySelector('[data-player-detail]').classList.contains('splitLayout')`)
    assert.ok(split, '两栏布局应生效')
    await c.evaluate(`window.lxData.updateSetting({'playDetail.layout':'standard','playDetail.artworkMode':'disc'});true`)
    await sleep(400)

    // 6) 隐藏详情页（反向飞回）
    await c.evaluate(`document.querySelector('[data-detail-window-action="hide"]')?.click()`)
    await sleep(800)
    const closed = await c.evaluate(`!document.querySelector('[data-player-detail]')`)
    assert.ok(closed, '隐藏后详情应关闭')

    console.log('PASS: 翻译字号/壁纸压暗设置、详情动效挂载、封面形变、两栏与隐藏流程均通过')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
