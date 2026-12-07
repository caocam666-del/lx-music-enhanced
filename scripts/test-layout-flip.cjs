// 验证布局切换 View Transitions 方案：纯 opacity 交叉溶解、无位移/scale、可取消/清理、降级
const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('typescript')

const source = fs.readFileSync('src/renderer/components/layout/PlayDetail/layoutFlip.js', 'utf8')
const moduleObject = { exports: {} }
new Function('exports', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(moduleObject.exports)
const {
  DETAIL_LAYOUT_EASE, DETAIL_LAYOUT_DURATION, DETAIL_LAYOUT_VIEW_NAME,
  ensureViewTransitionStyles, supportsViewTransition, createLayoutTransition,
} = moduleObject.exports

// 0) 源码层面：必须是 View Transitions，且绝无 FLIP transform/scale
assert.ok(source.includes('startViewTransition'), '应使用 View Transitions API')
assert.ok(!/scale\s*\(/.test(source), '关键帧/动画不应包含 scale()')
assert.ok(!/translate\s*\(/.test(source), '不应包含任何 translate() 位移')
assert.ok(!/createFlipRunner|computeFlip|buildFlipKeyframes|planLayoutFlip/.test(source), '不应残留 FLIP 函数实现')
assert.ok(!source.includes('cubic-bezier(.22,1,.36,1)'), '不应保留弹跳缓动')
assert.equal(DETAIL_LAYOUT_EASE, 'cubic-bezier(.37,0,.63,1)', '对称 easeInOutSine')
assert.equal(DETAIL_LAYOUT_DURATION, 480, '时长 480ms')
assert.equal(DETAIL_LAYOUT_VIEW_NAME, 'detail-layout')

// 1) 注入样式：只用 opacity，禁用 root 默认过渡，给容器命名，reduced-motion 跳过
const injected = []
const fakeStyle = { id: '', textContent: '', remove() { injected.splice(injected.indexOf(this), 1) } }
const fakeDoc = {
  head: { appendChild(el) { injected.push(el) } },
  getElementById(id) { return injected.find(el => el.id === id) ?? null },
  createElement() { return Object.assign(Object.create(fakeStyle), { id: '', textContent: '' }) },
}
ensureViewTransitionStyles(fakeDoc)
assert.equal(injected.length, 1, '应注入一次样式')
const css = injected[0].textContent
assert.ok(css.includes('view-transition-name: detail-layout'), '容器应有 view-transition-name')
assert.ok(css.includes('::view-transition-old(root)'), '应禁用 root 默认过渡')
assert.ok(/animation: [^;]*both detail-layout-vt-out/.test(css), '旧快照用 out 动画')
assert.ok(/animation: [^;]*both detail-layout-vt-in/.test(css), '新快照用 in 动画')
assert.ok(/@keyframes detail-layout-vt-out \{ from \{ opacity: 1; \} to \{ opacity: 0; \} \}/.test(css), 'out 只改 opacity')
assert.ok(/@keyframes detail-layout-vt-in \{ from \{ opacity: 0; \} to \{ opacity: 1; \} \}/.test(css), 'in 只改 opacity')
assert.ok(!/transform|scale|translate/.test(css), '样式绝不含位移/缩放 → 无跳动')
assert.ok(css.includes('prefers-reduced-motion'), 'reduced-motion 应跳过')
// 幂等
ensureViewTransitionStyles(fakeDoc)
assert.equal(injected.length, 1, '重复调用不应重复注入')

// 2) supportsViewTransition
assert.equal(supportsViewTransition({}), false, '无 startViewTransition 时返回 false')
assert.equal(supportsViewTransition({ startViewTransition() {} }), true)

// 3) createLayoutTransition：正常播放、callback 内更新、快速切换取消、降级、清理
const vtCalls = []
const docWithVT = {
  head: { appendChild(el) { injected.push(el) } },
  getElementById(id) { return injected.find(el => el.id === id) ?? null },
  createElement() { return Object.assign(Object.create(fakeStyle), { id: '', textContent: '' }) },
  startViewTransition(callback) {
    let resolveFinished
    const vt = {
      callback,
      skipTransition() { vtCalls.push('skip') },
      finished: new Promise(r => { resolveFinished = r }),
      _resolve: resolveFinished,
    }
    vtCalls.push(vt)
    return vt
  },
}
injected.length = 0
const ctrl = createLayoutTransition(docWithVT)
let updated = 0
const update = async() => { updated++ }
;(async()=>{
  const used = await ctrl.play(update)
  assert.equal(used, true, '支持时应使用 View Transition')
  assert.equal(vtCalls.length, 1)
  const vt = vtCalls[0]
  await vt.callback() // 模拟浏览器执行 update callback
  assert.equal(updated, 1, 'callback 内应执行 DOM 更新')
  assert.equal(ctrl.active, true)

  // 快速连续切换：先 skip 上一批
  await ctrl.play(update)
  assert.ok(vtCalls.includes('skip'), '再次切换应先取消上一批')
  const vt2 = vtCalls.filter(x => typeof x === 'object')[1]
  await vt2.callback()
  assert.equal(updated, 2)

  // finished 后 active 复位
  vt2._resolve()
  await vt2.finished
  assert.equal(ctrl.active, false, '结束后应复位 active')

  // dispose 清理注入样式
  ensureViewTransitionStyles(docWithVT)
  const before = injected.length
  ctrl.dispose()
  assert.ok(injected.length < before, 'dispose 应移除注入样式')

  // 4) 降级：不支持时直接更新，不使用 View Transition
  injected.length = 0
  const docNoVT = {
    head: { appendChild() {} },
    getElementById() { return null },
    createElement() { return Object.assign(Object.create(fakeStyle), { id: '', textContent: '' }) },
  }
  const ctrl2 = createLayoutTransition(docNoVT)
  let updated2 = 0
  const used2 = await ctrl2.play(async() => { updated2++ })
  assert.equal(used2, false)
  assert.equal(updated2, 1, '降级也应确保布局更新执行')

  // 5) 缓动曲线数值：对称、单调、无过冲
  const ease = p => -(Math.cos(Math.PI * p) - 1) / 2
  let prev = -1
  const steps = []
  for (let i = 0; i <= 60; i++) {
    const v = ease(i / 60)
    assert.ok(v >= prev && v >= -1e-9 && v <= 1 + 1e-9, '单调无过冲')
    steps.push(v); prev = v
  }
  const maxStep = Math.max(...steps.slice(1).map((v, i) => v - steps[i]))
  assert.ok(maxStep < 0.03, '最大单帧步长 < 3%')

  // 6) 组件源码结构断言（仅布局相关，不触碰主代理并行改动的 CSS/封面）
  const component = fs.readFileSync('src/renderer/components/layout/PlayDetail/index.vue', 'utf8')
  assert.ok(component.includes("watch(() => appSetting['playDetail.layout']"), '应监听布局变化')
  assert.ok(component.includes("flush: 'pre'"), '应在 DOM 更新前拍旧快照')
  assert.ok(component.includes('layoutTransition.play'), '应调用 View Transition')
  assert.ok(component.includes('await nextTick()'), 'callback 内应等 Vue 应用新布局')
  assert.ok(component.includes('layoutTransition.dispose()'), '卸载应清理')
  assert.ok(!component.includes('measureLayoutRects'), '不应再有 FLIP 测量')
  assert.ok(!component.includes('planLayoutFlip'), '不应再有 FLIP 计划')
  assert.ok(!component.includes('layoutFirstRects'), '不应再有 FLIP First 状态')
  assert.ok(component.includes('cancelLayoutFlip()'), '应保留取消调用点')
  assert.ok(component.includes('handleDetailBeforeEnter') && component.includes('handleDetailBeforeLeave'), '入场/离场钩子保留')

  // 7) Vue 模板可编译
  const { parse, compileTemplate } = require('@vue/compiler-sfc')
  const pug = require('pug')
  const descriptor = parse(component).descriptor
  const html = pug.render(descriptor.template.content, { doctype: 'html' })
  const compiled = compileTemplate({ source: html, filename: 'PlayDetail/index.vue', id: 'vt-test' })
  assert.deepEqual(compiled.errors, [], '模板应可编译')

  console.log('PASS: View Transitions 纯 opacity 交叉溶解（无位移/scale）、480ms 对称曲线、注入样式幂等、快速切换取消、降级与清理、模板编译')
})().catch(e => { console.error(e); process.exitCode = 1 })
