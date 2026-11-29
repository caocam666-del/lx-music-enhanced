const http = require('node:http')
const WebSocket = require('ws')
const list = () => new Promise((resolve, reject) => {
  http.get(`http://127.0.0.1:${process.env.LX_DEBUG_PORT || 9222}/json`, res => {
    let data = ''
    res.on('data', chunk => { data += chunk })
    res.on('end', () => { try { resolve(JSON.parse(data)) } catch (error) { reject(error) } })
  }).on('error', reject)
})
async function connect(urlPart = process.env.LX_QA_URL_PART || '9080') {
  const target = (await list()).find(x => x.type === 'page' && x.url.includes(urlPart) && !x.url.includes('devtools'))
  if (!target) throw Error('No application page: ' + urlPart)
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject) })
  let id = 0
  const pending = new Map()
  ws.on('message', raw => {
    const message = JSON.parse(raw)
    const item = pending.get(message.id)
    if (!item) return
    clearTimeout(item.timer)
    pending.delete(message.id)
    message.error ? item.reject(Error(JSON.stringify(message.error))) : item.resolve(message.result)
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const key = ++id
    const timer = setTimeout(() => { pending.delete(key); reject(Error('Timed out: ' + method)) }, 20000)
    pending.set(key, { resolve, reject, timer })
    ws.send(JSON.stringify({ id: key, method, params }))
  })
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    return result.result.value
  }
  await send('Runtime.enable')
  return { send, evaluate, close: () => { for (const item of pending.values()) clearTimeout(item.timer); ws.close() } }
}
module.exports = { connect, list }
