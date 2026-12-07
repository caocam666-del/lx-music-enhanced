// 验证封面旋转控制器：方形平滑转正、圆形恢复旋转、reduced 直接归零、清理
const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('typescript')

const source = fs.readFileSync('src/renderer/components/layout/PlayDetail/artworkRotation.js', 'utf8')
const moduleObject = { exports: {} }
new Function('exports', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(moduleObject.exports)
const { createArtworkRotation } = moduleObject.exports

// mock window/DOM
const style = { animationPlayState: '', transform: '', animation: '' }
let cancelled = 0
let animated = null
const img = {
  style,
  animate(frames, opts) {
    animated = { frames, opts, onfinish: null, oncancel: null }
    return {
      cancel() { cancelled++ },
      get onfinish() { return animated.onfinish },
      set onfinish(v) { animated.onfinish = v },
      get oncancel() { return animated.oncancel },
      set oncancel(v) { animated.oncancel = v },
    }
  },
}
global.window = { getComputedStyle: () => ({ transform: 'matrix(0.5, 0.866, -0.866, 0.5, 0, 0)' }) } // 60°

;(async () => {
  const ctrl = createArtworkRotation()

  // 1) 方形：读取 60° 并动画回 0，无 scale
  ctrl.sync(img, true, false, true)
  assert.ok(animated, '方形应触发转正动画')
  assert.match(animated.frames[0].transform, /rotate\(59\.99/, '起点应是当前旋转角（约 60°）')
  assert.equal(animated.frames[1].transform, 'rotate(0deg)', '终点应是正立')
  assert.ok(!JSON.stringify(animated.frames).includes('scale'), '不得用 scale（会被裁切/弹跳）')
  assert.equal(style.animationPlayState, 'paused', '动画期间冻结 CSS 旋转')
  assert.equal(animated.opts.duration, 360)
  // 完成回调锁定正立
  animated.onfinish()
  assert.equal(style.transform, 'rotate(0deg)', '完成后锁定正立')
  assert.equal(style.animation, 'none', '完成后停掉 CSS 旋转')

  // 2) 圆形：清除 inline 锁定，恢复旋转
  ctrl.sync(img, false, false, true)
  assert.equal(style.transform, '', '圆形应清除 inline transform')
  assert.equal(style.animation, '', '圆形应恢复 CSS 动画')
  assert.equal(style.animationPlayState, '', '播放时应正常运行')

  // 3) 圆形暂停：animationPlayState = paused
  ctrl.sync(img, false, false, false)
  assert.equal(style.animationPlayState, 'paused', '暂停时冻结旋转')

  // 4) reduced：直接归零，不建动画
  const beforeAnimated = animated
  ctrl.sync(img, true, true, true)
  assert.equal(animated, beforeAnimated, 'reduced 不应创建动画')
  assert.equal(style.transform, 'rotate(0deg)', 'reduced 直接归零')

  // 5) dispose 清理
  ctrl.sync(img, true, false, true)
  const a = animated
  ctrl.dispose()
  assert.ok(cancelled > 0, 'dispose 应取消进行中的动画')

  console.log('PASS: 方形封面平滑转正（无 scale）、圆形恢复旋转、暂停冻结、reduced 归零、卸载清理')
})().catch(e => { console.error(e); process.exitCode = 1 })
