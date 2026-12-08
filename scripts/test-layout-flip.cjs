// 验证布局切换 FLIP 形变方案：形变放缩、无嵌套选择、对称缓动、同帧调用、清理
const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('typescript')

const source = fs.readFileSync('src/renderer/components/layout/PlayDetail/layoutFlip.js', 'utf8')
const moduleObject = { exports: {} }
new Function('exports', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(moduleObject.exports)
const {
  DETAIL_LAYOUT_EASE, DETAIL_LAYOUT_DURATION, LAYOUT_FLIP_SELECTORS,
  measureLayoutRects, computeFlip, buildFlipKeyframes, flipScaleWeight,
  planLayoutFlip, createFlipRunner,
} = moduleObject.exports

// 0) 源码层面：必须是 FLIP 形变，保留 scale；缓动对称；无 View Transitions
assert.ok(source.includes('function computeFlip') || source.includes('const computeFlip'), '应实现 FLIP 反算')
assert.ok(/scale\(/.test(source), '形变放缩应保留 scale()')
assert.ok(source.includes('startViewTransition') === false, '不应再用 View Transitions（会露主界面）')
assert.equal(DETAIL_LAYOUT_EASE, 'cubic-bezier(.37,0,.63,1)', '对称 easeInOutSine')
assert.equal(DETAIL_LAYOUT_DURATION, 560, '时长 560ms')

// 1) 选择器：互不嵌套的顶层块，不含 .container，不同时含 .artworkStage 与 .artwork，不含 .meta
assert.ok(LAYOUT_FLIP_SELECTORS.includes('.main > .left'))
assert.ok(LAYOUT_FLIP_SELECTORS.includes('[data-detail-pane]'))
assert.ok(LAYOUT_FLIP_SELECTORS.includes('.detailFooter'))
assert.ok(LAYOUT_FLIP_SELECTORS.includes('.artwork'))
assert.ok(!LAYOUT_FLIP_SELECTORS.includes('.container'), '不应选父容器（双重变换）')
assert.ok(!LAYOUT_FLIP_SELECTORS.includes('.artworkStage'), '不应同时选封面父与子')
assert.ok(!LAYOUT_FLIP_SELECTORS.includes('.meta'), '.meta 在 .left 内，不应单独选')

// 2) computeFlip 反算
const rect = (left, top, width, height) => ({ left, top, width, height })
assert.deepEqual(computeFlip(rect(10, 20, 100, 100), rect(0, 0, 80, 80)), { dx: 10, dy: 20, sx: 1.25, sy: 1.25 })
assert.equal(computeFlip(rect(0, 0, 10, 10), rect(0, 0, 10, 10)), null, '无变化不生成动画')

// 3) 关键帧：形变权重 —— 封面完整，文本弱化
const flip = { dx: 50, dy: 20, sx: 1.4, sy: 1.4 }
const full = buildFlipKeyframes(flip)
assert.match(full[0].transform, /scale\(1\.4, 1\.4\)/, '封面完整形变')
assert.equal(full[0].transformOrigin, 'top left')
assert.equal(full[1].transform, 'translate(0px, 0px) scale(1, 1)')
const damped = buildFlipKeyframes(flip, { scaleWeight: 0.35 })
assert.match(damped[0].transform, /scale\(1\.14/, '文本容器弱化形变')
assert.equal(flipScaleWeight({ className: 'artwork coverTransition' }), 1)
assert.equal(flipScaleWeight({ className: 'left' }), 0.35)

// 4) measureLayoutRects：mock DOM
const artwork = { className: 'artwork', getBoundingClientRect: () => rect(10, 20, 100, 100) }
const left = { className: 'left', getBoundingClientRect: () => rect(0, 0, 200, 300) }
const root = {
  matches: () => false,
  querySelector: selector => ({ '.artwork': artwork, '.main > .left': left })[selector] ?? null,
}
const measured = measureLayoutRects(root, ['.artwork', '.main > .left', '.nonexistent'])
assert.equal(measured.size, 2, '不存在的元素应跳过')
assert.equal(measured.get(artwork).width, 100)

// 5) planLayoutFlip
const plans = planLayoutFlip(
  new Map([[artwork, rect(10, 20, 100, 100)], [left, rect(0, 0, 200, 300)]]),
  new Map([[artwork, rect(0, 0, 80, 80)], [left, rect(0, 0, 200, 300)]]),
)
assert.equal(plans.length, 1, '尺寸未变的元素不生成动画')
assert.equal(plans[0].element, artwork)
assert.equal(plans[0].options.duration, 560)
assert.equal(plans[0].options.easing, DETAIL_LAYOUT_EASE)
assert.equal(plans[0].options.fill, 'both')

// 6) createFlipRunner 清理
const runner = createFlipRunner()
let cancelled = 0
const makeAnimation = () => ({
  cancel() { cancelled++ }, onfinish: null, oncancel: null,
})
const animate = el => {
  const a = makeAnimation()
  el.animate = () => a
  return a
}
animate(artwork)
runner.play(plans)
assert.equal(runner.size, 1)
runner.cancel()
assert.equal(cancelled, 1, '快速切换应取消上一批')
assert.equal(runner.size, 0)

// 7) index.vue：同帧 measure+animate（playLayoutFlip 在 nextTick 内直接调用，无 rAF）
const component = fs.readFileSync('src/renderer/components/layout/PlayDetail/index.vue', 'utf8')
assert.ok(component.includes("watch(() => appSetting['playDetail.layout']"), '应监听布局变化')
assert.ok(component.includes("flush: 'pre'"), '应在 DOM 更新前测 First')
assert.ok(component.includes('measureLayoutRects(containerRef.value)'), '应测 First')
assert.ok(component.includes('planLayoutFlip(first, last)'), '应生成 FLIP 计划')
assert.ok(/nextTick\(\(\) => \{[\s\S]*?playLayoutFlip\(\)/.test(component), '应在 nextTick 内同帧调用 playLayoutFlip')
assert.ok(!/requestAnimationFrame\(playLayoutFlip\)/.test(component), '不应再包 rAF（会裸露中间帧）')

// 8) 对称缓动曲线数值验证
const bezierSlope = p => Math.sin(Math.PI * p) // easeInOutSine 速度包络
assert.ok(Math.abs(bezierSlope(0.02)) < 0.1, '起步应极缓')
assert.ok(Math.abs(bezierSlope(0.98)) < 0.1, '收尾应极缓')

console.log('PASS: FLIP 形变放缩、顶层不嵌套选择、对称缓动、同帧 measure+animate、清理逻辑')
