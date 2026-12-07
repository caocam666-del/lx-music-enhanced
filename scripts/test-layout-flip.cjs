// 验证布局切换 translate-only FLIP：无 scale、平滑缓动、fill 处理与清理逻辑
const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('typescript')

const source = fs.readFileSync('src/renderer/components/layout/PlayDetail/layoutFlip.js', 'utf8')
const moduleObject = { exports: {} }
new Function('exports', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(moduleObject.exports)
const {
  DETAIL_LAYOUT_EASE, LAYOUT_FLIP_SELECTORS, measureLayoutRects,
  computeFlip, buildFlipKeyframes, planLayoutFlip, createFlipRunner,
} = moduleObject.exports

const rect = (left, top, width, height) => ({ left, top, width, height })

// 0) 源码层面确保没有 scale 形变、没有旧弹跳缓动
assert.ok(!/scale\s*\(/.test(source.replace(/translate\([^)]*\)/, '')), '关键帧不应包含 scale()')
assert.ok(!source.includes('scaleWeight'), '不应再有 scaleWeight 概念')
assert.ok(source.includes('translate-only') || source.includes('只做位移'), '应明确只做位移')
assert.ok(!source.includes('cubic-bezier(.22,1,.36,1)'), '不应保留 easeOutQuint 弹跳缓动')

// 1) FLIP 反算：sx/sy 保留作诊断，但位移正确
const flip = computeFlip(rect(100, 80, 400, 400), rect(50, 60, 300, 300))
assert.deepEqual(flip, { dx: 50, dy: 20, sx: 400 / 300, sy: 400 / 300 })
assert.equal(computeFlip(rect(0, 0, 10, 10), rect(0, 0, 10, 10)), null, '位移为 0 不生成动画')
assert.equal(computeFlip(rect(0, 0, 10, 10), null), null, '缺 Last 不生成动画')
// translate-only：尺寸变了但位置没变 → 不需要动画
assert.equal(computeFlip(rect(0, 0, 100, 100), rect(0, 0, 300, 300)), null, '纯尺寸变化不生成 FLIP 动画')

// 2) 关键帧：只有 translate，无 scale
const full = buildFlipKeyframes(flip)
assert.equal(full[0].transformOrigin, 'top left')
assert.equal(full[0].transform, 'translate(50px, 20px)', '起始帧只有位移')
assert.ok(!/scale/.test(full[0].transform), '起始帧不得包含 scale')
assert.equal(full[1].transform, 'none', '终点与自然态完全一致，结束不闪')
assert.equal(full[0].opacity, undefined, '默认不加淡入淡出')
const faded = buildFlipKeyframes(flip, { opacity: true })
assert.equal(faded[0].opacity, 0.94, '可选极轻浮现')
assert.equal(faded[1].opacity, 1)

// 3) measureLayoutRects：mock DOM
const artwork = { className: 'artwork', getBoundingClientRect: () => rect(10, 20, 100, 100) }
const left = { className: 'left', getBoundingClientRect: () => rect(0, 0, 200, 300) }
const root = {
  matches: () => false,
  querySelector: selector => ({
    '.artwork': artwork,
    '.main > .left': left,
  })[selector] ?? null,
}
const measured = measureLayoutRects(root, ['.artwork', '.main > .left', '.container'])
assert.equal(measured.size, 2, '不存在的元素应跳过')
assert.equal(measured.get(artwork).width, 100)
assert.ok(LAYOUT_FLIP_SELECTORS.includes('.detailFooter'))

// 4) 计划生成：平滑缓动 + fill none
const lastRects = new Map([
  [artwork, rect(0, 0, 80, 80)],
  [left, rect(0, 0, 200, 300)],
])
const plans = planLayoutFlip(
  new Map([[artwork, rect(10, 20, 100, 100)], [left, rect(0, 0, 200, 300)]]),
  lastRects,
)
assert.equal(plans.length, 1, '位移为 0 的元素不生成动画')
assert.equal(plans[0].element, artwork)
assert.ok(!/scale/.test(plans[0].keyframes[0].transform))
assert.equal(plans[0].options.duration, 460)
assert.equal(plans[0].options.easing, DETAIL_LAYOUT_EASE)
assert.equal(DETAIL_LAYOUT_EASE, 'cubic-bezier(.37,0,.63,1)', 'easeInOutSine 对称平滑曲线')
assert.equal(plans[0].options.fill, 'none', '终点与自然态一致，fill:none 结束不闪')

// 5) 缓动曲线数值：对称、单调、起步收尾缓、无过冲、单帧步长合理
// cubic-bezier(.37,0,.63,1) 近似 easeInOutSine
const easeInOutSine = p => -(Math.cos(Math.PI * p) - 1) / 2
assert.ok(Math.abs(easeInOutSine(0)) < 1e-9)
assert.ok(Math.abs(easeInOutSine(1) - 1) < 1e-9)
assert.ok(Math.abs(easeInOutSine(0.5) - 0.5) < 1e-9, '对称曲线中点为 0.5')
let prev = -1
const steps = []
for (let i = 0; i <= 60; i++) {
  const v = easeInOutSine(i / 60)
  assert.ok(v >= prev, '曲线单调不减，无过冲（回弹）')
  assert.ok(v >= -1e-9 && v <= 1 + 1e-9, '值域 [0,1]，无过冲')
  steps.push(v)
  prev = v
}
const maxStep = Math.max(...steps.slice(1).map((v, i) => v - steps[i]))
assert.ok(maxStep < 0.03, '最大单帧步长 < 3%，滑行平滑（60 帧采样）')
// 起步/收尾比中段缓：首段步长明显小于中段
assert.ok((steps[1] - steps[0]) < maxStep * 0.2, '起步应平缓')
assert.ok((steps[60] - steps[59]) < maxStep * 0.2, '收尾应平缓')

// 6) 动画登记与清理：快速切换先取消上一批
const runner = createFlipRunner()
let cancelled = 0
const makeAnimation = () => ({ cancel() { cancelled++ }, onfinish: null, oncancel: null })
const animate = element => {
  const animation = makeAnimation()
  element.animate = () => animation
  return animation
}
const a1 = animate(artwork)
runner.play(plans)
assert.equal(runner.size, 1)
runner.cancel()
assert.equal(cancelled, 1, '切换前应取消上一批动画')
assert.equal(runner.size, 0)

const a2 = animate(artwork)
runner.play(plans)
assert.equal(runner.size, 1)
a2.onfinish()
assert.equal(runner.size, 0, '结束后应从登记表移除')
assert.equal(cancelled, 1, 'onfinish 不应再 cancel（fill:none 自然回落）')

const emptyRunner = createFlipRunner()
emptyRunner.play([])
assert.equal(emptyRunner.size, 0)

// 7) 组件源码结构断言（只涉及布局动画相关 JS，不触碰 CSS）
const component = fs.readFileSync('src/renderer/components/layout/PlayDetail/index.vue', 'utf8')
assert.ok(component.includes("watch(() => appSetting['playDetail.layout']"), '应监听布局变化')
assert.ok(component.includes("flush: 'pre'"), '应在 DOM 更新前测量 First')
assert.ok(component.includes('measureLayoutRects(containerRef.value)'), '应测量 First')
assert.ok(component.includes('planLayoutFlip(first, last)'), '应生成 FLIP 计划')
assert.ok(component.includes('cancelLayoutFlip()'), '快速切换应取消上一批')
assert.ok(component.includes('cancelMotion()') && component.includes('cancelLayoutFlip()'), '离场/卸载应同时清理')
assert.ok(component.includes('handleDetailBeforeEnter'), '入场动画钩子应保留')
assert.ok(component.includes('handleDetailBeforeLeave'), '离场飞回钩子应保留')
assert.ok(component.includes('translate-only FLIP'), '注释应说明只做位移')

// 8) Vue 模板可编译
const { parse, compileTemplate } = require('@vue/compiler-sfc')
const pug = require('pug')
const descriptor = parse(component).descriptor
const html = pug.render(descriptor.template.content, { doctype: 'html' })
const compiled = compileTemplate({ source: html, filename: 'PlayDetail/index.vue', id: 'flip-test' })
assert.deepEqual(compiled.errors, [], '模板应可编译')

console.log('PASS: translate-only FLIP（无 scale）、easeInOutSine 平滑曲线（最大单帧 ' + (maxStep * 100).toFixed(1) + '%）、fill:none 结束不闪、快速切换取消、清理与模板编译')
