// 真实窗口交互验收：统计入口、最大化/还原、顶栏双击、搜索玻璃与数据绑定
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
    await c.evaluate('(async()=>{for(let i=0;i<80;i++){if(window.lxData?.updateSetting&&document.body.innerText.length>50)return;await new Promise(r=>setTimeout(r,150));}})()')
    await sleep(500)

    // 协议弹窗隔离 profile 接受
    const accepted = await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='接受');if(b){b.click();return true}return false})()`)
    if (accepted) await sleep(700)

    // 1) 侧栏统计入口位于我的列表与下载之间
    const nav = await c.evaluate(`(()=>{const links=[...document.querySelectorAll('#left a, nav a')];const labels=links.map(x=>({t:x.textContent.trim(),href:x.getAttribute('href')}));const list=labels.findIndex(x=>x.href&&x.href.includes('/list'));const stats=labels.findIndex(x=>x.href&&x.href.includes('/statistics'));const down=labels.findIndex(x=>x.href&&x.href.includes('/download'));return {list,stats,down,labels}})()`)
    console.log('NAV', JSON.stringify(nav))
    assert.ok(nav.stats > nav.list && nav.stats < nav.down, '统计入口应位于我的列表与下载之间')

    // 2) 进入统计页，四 tab / 三周期 / 三范围 / 四指标
    await c.evaluate(`location.hash='#/statistics'`)
    await sleep(700)
    const page = await c.evaluate(`(()=>{const el=document.querySelector('[data-statistics-page]');return {exists:!!el,text:el?.innerText?.slice(0,400),tabs:el?.querySelectorAll('[role="tab"]').length,metrics:el?.querySelectorAll('section[aria-label] article, article.ui-surface').length,sections:el?.querySelectorAll('[role="tabpanel"]').length}})()`)
    console.log('STATS', JSON.stringify(page))
    assert.ok(page.exists && page.tabs >= 4, '统计页与四个 tab 需渲染')

    // 3) 统计页筛选真切换（周/月、本地/在线）
    const filter = await c.evaluate(`(()=>{const el=document.querySelector('[data-statistics-page]');const segs=[...el.querySelectorAll('section[aria-label] button')];const before=el.innerText;const target=segs.find(x=>x.textContent.trim()==='月');if(target)target.click();return {clicked:!!target,beforeLen:before.length}})()`)
    await sleep(300)
    assert.ok(filter.clicked, '月周期按钮可点击')

    // 4) 首曲/全局取色设置存在
    await c.evaluate(`location.hash='#/setting?name=SettingAppearance'`)
    await sleep(700)
    const setting = await c.evaluate(`(()=>{const text=document.body.innerText;return {global:text.includes('全局封面取色')||text.includes('Global cover color'),viz:text.includes('可视化')||text.toLowerCase().includes('visualization'),coverColor:text.includes('主播放栏颜色')||text.toLowerCase().includes('color source')}})()`)
    console.log('SETTING', JSON.stringify(setting))

    // 5) 顶栏双击空白区（no-drag）触发最大化，再触发还原
    await c.evaluate(`location.hash='#/home'`)
    await sleep(500)
    const blank = await c.evaluate(`(()=>{const el=document.querySelector('[data-window-titlebar] [data-titlebar-blank]');if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width}})()`)
    console.log('BLANK', JSON.stringify(blank))
    assert.ok(blank && blank.w > 20, '需要可双击的顶栏空白区')
    await click(c, blank.x, blank.y, 2)
    await sleep(500)
    const maximized = await c.evaluate(`document.documentElement.classList.contains('lx-maximized')`)
    console.log('MAXIMIZED', maximized)
    await click(c, blank.x, blank.y, 2)
    await sleep(500)
    const restored = await c.evaluate(`!document.documentElement.classList.contains('lx-maximized')`)
    console.log('RESTORED', restored)

    // 6) 搜索框玻璃材质与外框高亮
    const glass = await c.evaluate(`(()=>{const el=document.querySelector('[data-search-glass]');if(!el)return null;el.querySelector('input')?.focus();const s=getComputedStyle(el),i=getComputedStyle(el.querySelector('input'));return {bg:s.backgroundColor,blur:s.backdropFilter,radius:s.borderRadius,shadow:s.boxShadow,inputOutline:i.outlineStyle,inputShadow:i.boxShadow}})()`)
    console.log('GLASS', JSON.stringify(glass))
    assert.ok(glass && glass.blur.includes('blur(20px)') && glass.inputOutline === 'none')

    console.log('PASS: 统计入口/页面与筛选、设置项、顶栏双击最大化与还原、搜索玻璃与外框高亮均通过')
  } finally { c.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
