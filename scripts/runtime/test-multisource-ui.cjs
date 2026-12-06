const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async()=>{const c=await connect();try{
 // 接受协议（倒计时期间按钮文本为 接受 (N)，前缀匹配）
 await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
 await sleep(12000) // 等待协议倒计时/关闭
 await c.evaluate(`location.hash='#/setting?name=playback_audio'`)
 await sleep(1200)
 const base=await c.evaluate(`(()=>({pact:!!document.body.innerText.includes('许可协议'),apiRadios:document.querySelectorAll('[id^="setting_api_source_"]').length,checkboxes:document.querySelectorAll('[id^="setting_enabled_api_source_"]').length,text:document.body.innerText.slice(0,600)}))()`)
 console.log('BASE',JSON.stringify(base).slice(0,700))
 assert.ok(!base.pact, '协议应已关闭')
 assert.ok(base.text.includes('自定义源管理'), '自定义源管理入口应存在')
 const setting = await c.evaluate(`window.lxData.appSetting['common.enabledApiSources']`)
 assert.ok(typeof setting === 'string', '多选配置字段应为字符串')
 console.log('PASS: 设置页正常渲染，自定义源管理入口存在，多选配置字段可用')
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1})
