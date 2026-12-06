// 验证 drag 区是否派发 DOM mousedown/dblclick
const { connect } = require('./ui-session.cjs')
;(async()=>{const c=await connect();try{
 const result=await c.evaluate(`(()=>{window.__md=0;window.__dc=0;document.addEventListener('mousedown',()=>window.__md++,true);document.addEventListener('dblclick',()=>window.__dc++,true);const el=document.querySelector('[data-window-titlebar] [data-titlebar-blank]');const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,region:getComputedStyle(el).webkitAppRegion}})()`)
 console.log('PROBE',JSON.stringify(result))
 await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:result.x,y:result.y})
 await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:result.x,y:result.y,button:'left',clickCount:1})
 await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:result.x,y:result.y,button:'left',clickCount:1})
 await new Promise(r=>setTimeout(r,300))
 const counts=await c.evaluate(`({md:window.__md,dc:window.__dc})`)
 console.log('COUNTS',JSON.stringify(counts))
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1})
