// 用 CDP 窗口边界直接验证双击最大化/还原，不依赖 CSS class
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const click = async (c, x, y, count = 1) => {
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: count })
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: count })
}
;(async () => {
  const c = await connect()
  try {
    await c.evaluate(`location.hash='#/home'`)
    await sleep(600)
    const boundsOf = async () => c.evaluate(`({width:window.outerWidth,height:window.outerHeight})`)
    const blank = await c.evaluate(`(()=>{const el=document.querySelector('[data-window-titlebar] [data-titlebar-blank]');const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,region:getComputedStyle(el).webkitAppRegion}})()`)
    console.log('BLANK', JSON.stringify(blank))
    assert.ok(blank.w > 20 && blank.region === 'drag', '空白区必须可拖动（app-region: drag）')
    const before = await boundsOf()
    console.log('BEFORE', JSON.stringify(before))
    await click(c, blank.x, blank.y, 2)
    await sleep(900)
    const afterMax = await boundsOf()
    console.log('AFTER_DOUBLECLICK', JSON.stringify(afterMax))
    await click(c, blank.x, blank.y, 2)
    await sleep(900)
    const afterRestore = await boundsOf()
    console.log('AFTER_RESTORE', JSON.stringify(afterRestore))
    const grew = afterMax.width > before.width + 40 || afterMax.height > before.height + 40
    const restoredSize = Math.abs(afterRestore.width - before.width) < 60 && Math.abs(afterRestore.height - before.height) < 60
    assert.ok(grew, '双击空白区应放大窗口')
    assert.ok(restoredSize, '再次双击应还原到接近原始尺寸')
    console.log('PASS: 顶栏空白双击真实最大化/还原窗口')
  } finally { c.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
