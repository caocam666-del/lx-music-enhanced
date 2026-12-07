// 验证布局切换 FLIP 计算、动画参数与清理逻辑（纯函数 + mock DOM）
const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('typescript')

const source = fs.readFileSync('src/renderer/components/layout/PlayDetail/layoutFlip.js', 'utf8')
const moduleObject = { exports: {} }
new Function('exports', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(moduleObject.exports)
const {
  LAYOUT_FLIP_SELECTORS, measureLayoutRects,
  computeFlip, buildFlipKeyframes, flipScaleWeight, planLayoutFlip, createFlipRunner,
} = moduleObject.exports

const rect = (left, top, width, height) => ({ left, top, width, height })

// 1) FLIP 反算
const flip = computeFlip(rect(100, 80, 400, 400), rect(50, 60, 300, 300))
assert.deepEqual(flip, { dx: 50, dy: 20, sx: 400 / 300, sy: 400 / 300 })
assert.equal(computeFlip(rect(0, 0, 10, 10), rect(0, 0, 10, 10)), null, '无变化不生成动画')
assert.equal(computeFlip(rect(0, 0, 10, 10), null), null, '缺 Last 不生成动画')

// 2) 关键帧：完整 scale 与受控 scale
const full = buildFlipKeyframes(flip)
assert.equal(full[0].transformOrigin, 'top left')
assert.match(full[0].transform, /translate\(50px, 20px\) scale\(1\.333/)
assert.equal(full[1].transform, 'none')
assert.equal(full[0].opacity, undefined, '布局切换不做淡入淡出，避免闪一下')
assert.equal(full[1].opacity, undefined)
const damped = buildFlipKeyframes(flip, { scaleWeight: 0.4 })
assert.match(damped[0].transform, /scale\(1\.133/, '受控缩放仍可显式指定')
assert.equal(flipScaleWeight({ className: 'artwork coverTransition' }), 1)
assert.equal(flipScaleWeight({ className: 'meta' }), 0, '文本容器只位移不缩放，避免文字拉伸跳动')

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

// 4) 计划生成
const lastRects = new Map([
  [artwork, rect(0, 0, 80, 80)],
  [left, rect(0, 0, 200, 300)],
])
const plans = planLayoutFlip(
  new Map([[artwork, rect(10, 20, 100, 100)], [left, rect(0, 0, 200, 300)]]),
  lastRects,
)
assert.equal(plans.length, 1, '尺寸未变的元素不生成动画')
assert.equal(plans[0].element, artwork)
assert.equal(plans[0].options.duration, 480)
assert.equal(plans[0].options.easing, 'cubic-bezier(.22,1,.36,1)')
assert.equal(plans[0].options.fill, 'none', 'fill:none 让动画自然结束回落到布局，避免结束瞬间跳动')

// 5) 动画登记与清理：快速切换先取消上一批
const runner = createFlipRunner()
let cancelled = 0
let finished = 0
const makeAnimation = () => ({
  cancel() { cancelled++ },
  onfinish: null,
  oncancel: null,
})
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

// onfinish 只从登记表移除，不 cancel（fill:none 自然回落，避免结束瞬间跳动）
const a2 = animate(artwork)
runner.play(plans)
assert.equal(runner.size, 1)
a2.onfinish()
assert.equal(runner.size, 0, '结束后应从登记表移除')
assert.equal(cancelled, 1, 'onfinish 不应再 cancel 动画')

// reduced-motion 由组件层跳过；此处验证 runner 无动画时不报错
const emptyRunner = createFlipRunner()
emptyRunner.play([])
assert.equal(emptyRunner.size, 0)

// 6) 组件源码结构断言
const component = fs.readFileSync('src/renderer/components/layout/PlayDetail/index.vue', 'utf8')
assert.ok(component.includes("watch(() => appSetting['playDetail.layout']"), '应监听布局变化')
assert.ok(component.includes("flush: 'pre'"), '应在 DOM 更新前测量 First')
assert.ok(component.includes('measureLayoutRects(containerRef.value)'), '应测量 First')
assert.ok(component.includes('planLayoutFlip(first, last)'), '应生成 FLIP 计划')
assert.ok(component.includes('cancelLayoutFlip()'), '快速切换应取消上一批')
assert.ok(component.includes('cancelMotion()') && component.includes('cancelLayoutFlip()'), '离场/卸载应同时清理')
assert.ok(component.includes('handleDetailBeforeEnter'), '入场动画钩子应保留')
assert.ok(component.includes('handleDetailBeforeLeave'), '离场飞回钩子应保留')

// 7) Vue 模板可编译
const { parse, compileTemplate } = require('@vue/compiler-sfc')
const pug = require('pug')
const descriptor = parse(component).descriptor
const html = pug.render(descriptor.template.content, { doctype: 'html' })
const compiled = compileTemplate({ source: html, filename: 'PlayDetail/index.vue', id: 'flip-test' })
assert.deepEqual(compiled.errors, [], '模板应可编译')

console.log('PASS: FLIP 反算、关键帧、受控缩放、快速切换取消、清理逻辑、reduced-motion 与模板编译')
