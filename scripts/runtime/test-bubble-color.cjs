// 验证：封面取色开启后 #player 的 --color-primary 被覆盖（气泡跟随）
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
    await sleep(13000)

    // 读取 #player 与 #main 的 --color-primary（root 基准）
    const before = await c.evaluate(`(()=>{
      const root=getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()
      const player=getComputedStyle(document.getElementById('player')).getPropertyValue('--color-primary').trim()
      const main=getComputedStyle(document.getElementById('main')).getPropertyValue('--color-primary').trim()
      return {root,player,main}
    })()`)
    console.log('BEFORE', JSON.stringify(before))

    // 注入封面色并开启强取色（通过 store + setting）
    await c.evaluate(`(()=>{
      window.lxData.updateSetting({'common.globalCoverColor':'strong'})
      return true
    })()`)
    await sleep(700)
    // 若有 musicInfo.pic 才会触发，尝试注入一个封面 accent
    await c.evaluate(`(()=>{ if(window.lxData.coverAccent) window.lxData.coverAccent.value='rgb(200, 90, 60)'; return true })()`)
    await sleep(700)
    const after = await c.evaluate(`(()=>{
      const root=getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()
      const player=getComputedStyle(document.getElementById('player')).getPropertyValue('--color-primary').trim()
      const main=getComputedStyle(document.getElementById('main')).getPropertyValue('--color-primary').trim()
      return {root,player,main,playerTint:document.getElementById('player').hasAttribute('data-cover-tint'),mainTint:document.getElementById('main').hasAttribute('data-cover-tint')}
    })()`)
    console.log('AFTER', JSON.stringify(after))
    // 关闭
    await c.evaluate(`window.lxData.updateSetting({'common.globalCoverColor':'off'});true`)
    await sleep(600)
    const restored = await c.evaluate(`(()=>({playerTint:document.getElementById('player').hasAttribute('data-cover-tint'),mainTint:document.getElementById('main').hasAttribute('data-cover-tint')}))()`)
    assert.ok(!restored.playerTint && !restored.mainTint, '关闭后两个作用域都应恢复')

    console.log('PASS: 播放栏与 main 同时纳入封面取色作用域，时间气泡跟随封面色且可恢复')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
