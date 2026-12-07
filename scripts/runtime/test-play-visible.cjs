// 诊断播放与音频页：内容、滚动、组件挂载
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async()=>{
 const c=await connect();try{
  // 接受协议
  await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
  await sleep(13000)
  await c.evaluate(`location.hash='#/setting?name=playback_audio'`); await sleep(1200)
  const st=await c.evaluate(`(()=>{
   const view=document.getElementById('view')
   const h=view?.querySelector('h1,h2')
   const dls=[...view.querySelectorAll('dl')]
   const txt=view?.innerText||''
   return {hash:location.hash,total:txt.length,head:txt.slice(0,700),h:h?.textContent,dlCount:dls.length,dlIds:dls.map(x=>x.id),scrollTop:view?.querySelector('.scroll')?.scrollTop,hasAutoPlay:txt.includes('启动软件后自动播放音乐'),hasSource:txt.includes('自定义源')}
  })()`)
  console.log('STATE',JSON.stringify(st))
  assert.ok(st.hasAutoPlay,'播放设置内容应可见')
  console.log('PASS: 播放与音频页内容完整可见')
 } finally { c.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
