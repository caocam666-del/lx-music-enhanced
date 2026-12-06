// 捕获 CDP console 与异常，检查各路由页面是否实际渲染
const http = require('node:http')
const WebSocket = require('ws')
const port = process.env.LX_DEBUG_PORT || 9250
const list = () => new Promise((resolve, reject) => http.get(`http://127.0.0.1:${port}/json`, res => {
  let s=''; res.on('data',c=>s+=c); res.on('end',()=>{try{resolve(JSON.parse(s))}catch(e){reject(e)}})
}).on('error', reject))
;(async()=>{
  const targets=await list()
  const target=targets.find(x=>x.type==='page'&&x.url.includes('9080'))
  if(!target)throw Error('no app page')
  const ws=new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j)})
  let id=0,waiters=new Map()
  const send=(method,params={})=>new Promise((resolve,reject)=>{const k=++id;waiters.set(k,{resolve,reject});ws.send(JSON.stringify({id:k,method,params}))})
  const logs=[]
  ws.on('message',raw=>{const m=JSON.parse(raw)
    if(m.id&&waiters.has(m.id)){const w=waiters.get(m.id);waiters.delete(m.id);m.error?w.reject(Error(JSON.stringify(m.error))):w.resolve(m.result);return}
    if(m.method==='Runtime.consoleAPICalled'){logs.push(`[${m.params.type}] `+m.params.args.map(a=>a.value??a.description??'').join(' '))}
    if(m.method==='Runtime.exceptionThrown'){logs.push('[EXCEPTION] '+(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text))}
  })
  await send('Runtime.enable');await send('Page.enable')
  await new Promise(r=>setTimeout(r,1500))
  const evalJs=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});return r.exceptionDetails?(logs.push('[EVAL] '+r.exceptionDetails.exception?.description),null):r.result.value}
  for(const route of ['#/home','#/search','#/list?id=default','#/download','#/setting','#/statistics']){
    await evalJs(`location.hash='${route}'`)
    await new Promise(r=>setTimeout(r,700))
    const state=await evalJs(`(()=>{const v=document.getElementById('view');const text=v?.innerText||'';return {route:location.hash,len:text.length,head:text.slice(0,70),children:v?.children.length,html:v?.innerHTML.slice(0,200)}})()`)
    console.log('ROUTE',JSON.stringify(state))
  }
  console.log('--- console ---');console.log(logs.slice(-40).join('\n'))
  ws.close()
})().catch(e=>{console.error(e);process.exitCode=1})
