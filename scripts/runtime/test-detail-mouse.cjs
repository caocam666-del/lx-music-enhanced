// Requires isolated Electron dev app and LX_DEBUG_PORT. Uses CDP mouse/key
// events at real element coordinates; never sets isShowPlayerDetail directly.
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
;(async () => {
  const c = await connect()
  try {
    await c.send('Page.enable')
    await c.send('Page.reload', { ignoreCache: true })
    await sleep(2200)
    const initial = await c.evaluate(`(async () => {
      for (let i = 0; i < 60; i++) {
        const id = window.lxData?.playMusicInfo?.musicInfo?.id;
        if (id) return { currentTrack:id, open:!!document.querySelector('[data-player-detail]') };
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      return { currentTrack:null, ready:!!window.lxData?.playMusicInfo };
    })()`)
    assert.ok(initial.currentTrack, 'QA profile needs a current track before testing playback-bar entry')
    if (initial.open) {
      await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      await sleep(350)
    }
    const target = await c.evaluate(`(() => { const el = document.querySelector('#player [class*="picContent"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x+r.width/2, y:r.y+r.height/2, width:r.width, visible:!!r.height } })()`)
    assert.ok(target?.visible)
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: target.x, y: target.y })
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: target.x, y: target.y, button: 'left', clickCount: 1 })
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: target.x, y: target.y, button: 'left', clickCount: 1 })
    await sleep(650)
    const opened = await c.evaluate(`(() => { const el = document.querySelector('[data-player-detail]'); const art = el?.querySelector('.artwork'); return { overlay:!!el, width:el?.clientWidth, height:el?.clientHeight, lyric:!!el?.querySelector('[class*="LyricPlayer"]'), footer:!!el?.querySelector('[class*="PlayBar__footer"]'), switchIcon:!!el?.querySelector('[data-artwork-mode-toggle] svg'), track:window.lxData.playMusicInfo?.musicInfo?.id, radius:art && getComputedStyle(art).borderRadius } })()`)
    console.log('OPEN', JSON.stringify(opened))
    assert.equal(opened.overlay, true, 'mouse entry must produce actual overlay')
    assert.ok(opened.width > 0 && opened.height > 0)
    assert.equal(opened.footer, true)
    assert.equal(opened.switchIcon, true)
    assert.equal(opened.track, initial.currentTrack)
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await sleep(350)
    assert.equal(await c.evaluate(`!!document.querySelector('[data-player-detail]')`), false)
    console.log('PASS: actual mouse entry opens detail, icon/footer mount, current track retained, Escape closes')
  } finally { c.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
