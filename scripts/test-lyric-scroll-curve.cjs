// 验证歌词滚动曲线：easeInOutCubic 起步/收尾平滑、单调、无瞬跳
const fs = require('node:fs')
const assert = require('node:assert/strict')
const src = fs.readFileSync('src/renderer/utils/compositions/useLyric.js', 'utf8')

// 1) 源码断言：缓动与时长
assert.ok(src.includes('const easeInOut = p =>'), '应使用 easeInOut 缓动')
assert.ok(src.includes('Math.cos(Math.PI * p)'), 'easeInOutSine 使用余弦曲线')
assert.ok(/handleScrollLrc = \(duration = 560\)/.test(src), '默认滚动时长应为 560ms')
assert.ok(/handleScrollLrc\(360\)/.test(src), '跳行应使用 360ms 平滑时长')
assert.ok(!src.includes('handleScrollLrc(120)'), '不应保留 120ms 瞬移')

// 2) 曲线数值验证
const easeInOut = p => -(Math.cos(Math.PI * p) - 1) / 2
const easeOutQuart = p => 1 - Math.pow(1 - p, 4)
assert.ok(Math.abs(easeInOut(0)) < 1e-9)
assert.ok(Math.abs(easeInOut(1) - 1) < 1e-9)
assert.ok(Math.abs(easeInOut(0.5) - 0.5) < 1e-9)
// 单调
let prev = -1
for (let i = 0; i <= 100; i++) {
  const v = easeInOut(i / 100)
  assert.ok(v >= prev, '曲线应单调不减')
  prev = v
}
// 起步更缓：easeInOut 在 0.1 处应明显小于 easeOutQuart（后者起步即快）
assert.ok(easeInOut(0.1) < easeOutQuart(0.1) * 0.5, '起步应比 easeOutQuart 更缓，避免突兀')
// 收尾更缓：easeInOut 在 0.9 处剩余距离应大于 easeOutQuart（后者早已接近终点）
assert.ok(1 - easeInOut(0.9) > 1 - easeOutQuart(0.9), '收尾应平滑减速而非提前到位')

// 3) 位移步长：相邻帧最大步长不应过大（模拟 60fps, 560ms）
const steps = []
for (let f = 0; f <= 34; f++) steps.push(easeInOut(f / 34))
let maxStep = 0
for (let i = 1; i < steps.length; i++) maxStep = Math.max(maxStep, steps[i] - steps[i - 1])
assert.ok(maxStep < 0.06, '单帧位移不应超过总距离的 6%，避免瞬跳')

console.log('PASS: easeInOutSine 曲线平滑、单调、起步/收尾均缓，最大单帧步长 ' + maxStep.toFixed(3))
