// 验证 ::view-transition 伪元素动画真的在跑（crossfade 生效，非瞬间切换）
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    const result = await c.evaluate(`(async()=>{
      // 手动触发一个最小 View Transition，检查伪元素动画存在
      const container = document.querySelector('[data-player-detail]')
      if (!container) return { error: 'no detail' }
      let pseudoAnimations = []
      const vt = document.startViewTransition(async () => {
        // 什么都不改，只是让浏览器走完过场
      })
      // 在过渡进行中查询 pseudo 元素动画（document.getAnimations 会包含 ::view-transition-*）
      await new Promise(r => setTimeout(r, 80))
      pseudoAnimations = document.getAnimations()
        .map(a => a.effect?.pseudoElement || '')
        .filter(p => p.includes('view-transition'))
      vt.skipTransition()
      return { pseudoAnimations }
    })()`)
    console.log('PSEUDO', JSON.stringify(result))
    if (result.error) { console.log('SKIP: no detail open'); return }
    assert.ok(result.pseudoAnimations.length > 0, '过渡期间应有 ::view-transition-* 伪元素动画在跑')
    console.log('PASS: crossfade 伪元素动画真实运行')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
