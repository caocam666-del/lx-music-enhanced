// 验证：空白区长按可拖动 + 双击仍可最大化/还原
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
    await c.send('Page.enable')
    await c.evaluate('(async()=>{for(let i=0;i<80;i++){if(window.lxData?.updateSetting){const b=document.querySelector("button");if(b)return}await new Promise(r=>setTimeout(r,150));}})()')
    await sleep(600)
    await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='接受');b?.click()})()`)
    await sleep(600)
    await c.evaluate(`location.hash='#/home'`)
    await sleep(600)

    const info = await c.evaluate(`(()=>{const el=document.querySelector('[data-window-titlebar] [data-titlebar-blank]');const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,region:getComputedStyle(el).webkitAppRegion,ox:window.screenX,oy:window.screenY,ow:window.outerWidth,oh:window.outerHeight}})()`)
    console.log('INFO', JSON.stringify(info))
    assert.equal(info.region, 'drag', '空白区必须可拖动')

    // 1) 单击（不双击）不应改变窗口尺寸
    await click(c, info.x, info.y, 1)
    await sleep(400)
    const single = await c.evaluate(`({ow:window.outerWidth,oh:window.outerHeight})`)
    assert.ok(Math.abs(single.ow - info.ow) < 3 && Math.abs(single.oh - info.oh) < 3, '单击不得最大化')

    // 2) 双击最大化
    await click(c, info.x, info.y, 2)
    await sleep(900)
    const maxed = await c.evaluate(`({ow:window.outerWidth,oh:window.outerHeight})`)
    console.log('MAXED', JSON.stringify(maxed))
    assert.ok(maxed.ow > info.ow + 40 || maxed.oh > info.oh + 40, '双击应最大化')

    // 3) 再双击还原
    await click(c, info.x, info.y, 2)
    await sleep(900)
    const restored = await c.evaluate(`({ow:window.outerWidth,oh:window.outerHeight})`)
    console.log('RESTORED', JSON.stringify(restored))
    assert.ok(Math.abs(restored.ow - info.ow) < 60 && Math.abs(restored.oh - info.oh) < 60, '再次双击应还原')

    console.log('PASS: 顶栏空白区保持拖拽能力，单击不触发，双击最大化/还原正常')
  } finally { c.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
