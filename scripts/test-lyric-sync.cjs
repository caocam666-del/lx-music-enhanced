// 验证歌词高亮与滚动同步：onScrollStart 同帧调用、ResizeObserver 去重、过渡时长协调
const fs = require('node:fs')
const assert = require('node:assert/strict')

const useSrc = fs.readFileSync('src/renderer/utils/compositions/useLyric.js', 'utf8')
const sfc = fs.readFileSync('src/renderer/components/layout/PlayDetail/LyricPlayer.vue', 'utf8')

// 1) useLyric 暴露 onScrollStart 参数
assert.match(useSrc, /onScrollStart\s*=\s*\(\)\s*=>\s*\{\}/, 'useLyric 应有 onScrollStart 默认参数')

// 2) handleScrollLrc 在第一行同步调用 onScrollStart（早于任何 return）
const fnStart = useSrc.indexOf('const handleScrollLrc = (duration = 560) => {')
assert.ok(fnStart > 0, 'handleScrollLrc 应存在')
const braceStart = useSrc.indexOf('{', fnStart)
let depth = 0, fnEnd = -1
for (let i = braceStart; i < useSrc.length; i++) {
  if (useSrc[i] === '{') depth++
  else if (useSrc[i] === '}') { depth--; if (depth === 0) { fnEnd = i; break } }
}
const body = useSrc.slice(braceStart + 1, fnEnd)
const firstNonEmpty = body.split('\n').map(l => l.trim()).find(l => l && !l.startsWith('//'))
assert.ok(/^onScrollStart\(\)/.test(firstNonEmpty), `onScrollStart 应在函数最开头同步调用，实际: ${firstNonEmpty}`)

// 3) 直接执行 handleScrollLrc 函数体，验证 early-return 场景下 onScrollStart 仍被调用
const buildFn = (ctx) => new Function(
  'onScrollStart', 'dom_lyric', 'dom_lines', 'isSkipMouseEnter', 'isStopScroll',
  'cancelScrollFn', 'lyric', 'centerActiveLine', 'getScrollAnchorRatio',
  'document', 'window', 'performance',
  'return function(duration){' + body + '\n}',
)(
  ctx.onScrollStart, ctx.dom_lyric, ctx.dom_lines, ctx.isSkipMouseEnter, ctx.isStopScroll,
  ctx.cancelScrollFn, ctx.lyric, ctx.centerActiveLine, ctx.getScrollAnchorRatio,
  ctx.document, ctx.window, ctx.performance,
)
const noAnimWindow = { matchMedia: () => ({ matches: true }) }
const doc = { documentElement: { classList: { contains: () => false } } }
const perf = { now: () => 0 }

// 场景 A：dom_lines 为空（lines 未就绪）→ early return，但 onScrollStart 仍调用
let calls = 0
let fn = buildFn({
  onScrollStart: () => { calls++ },
  dom_lyric: { value: {} },
  dom_lines: [],
  isSkipMouseEnter: false,
  isStopScroll: { value: false },
  cancelScrollFn: null,
  lyric: { line: 0 },
  centerActiveLine: () => false,
  getScrollAnchorRatio: () => 0.38,
  document: doc, window: noAnimWindow, performance: perf,
})
fn()
assert.equal(calls, 1, 'lines 未就绪时 onScrollStart 也应安全调用')

// 场景 B：正常滚动 → onScrollStart 调用，且用 rAF 驱动
calls = 0
let rafScheduled = 0
fn = buildFn({
  onScrollStart: () => { calls++ },
  dom_lyric: { value: { getBoundingClientRect: () => ({ top: 0 }), clientHeight: 300, clientWidth: 300, scrollTop: 0, scrollHeight: 1000 } },
  dom_lines: [{ getBoundingClientRect: () => ({ top: 400 }), clientHeight: 40 }],
  isSkipMouseEnter: false,
  isStopScroll: { value: false },
  cancelScrollFn: null,
  lyric: { line: 0 },
  centerActiveLine: () => false,
  getScrollAnchorRatio: () => 0.38,
  document: doc,
  window: { matchMedia: () => ({ matches: false }), requestAnimationFrame: () => { rafScheduled++; return 1 } },
  performance: perf,
})
fn(560)
assert.equal(calls, 1, '滚动开始时应同步调用一次 onScrollStart')
assert.ok(rafScheduled >= 1, '应使用 rAF 驱动平滑滚动')

// 4) line 变化只走同步回调，不在 watch 依赖里（避免 nextTick 晚一拍重复 apply）
const watchDepsLine = sfc.split('\n').find(l => l.includes('watch([() => lyric.lines'))
assert.ok(watchDepsLine, '应存在 applyLyricDepth 的 watch')
const watchDepsClean = watchDepsLine.replace(/lyric\.lines/g, '')
assert.ok(!watchDepsClean.includes('lyric.line'), 'watch 依赖不应再包含单独的 lyric.line')
assert.ok(/onScrollStart:\s*\(\)\s*=>\s*\{\s*applyLyricDepthRef\(\)\s*\}/.test(sfc), '应把 applyLyricDepth 作为 onScrollStart 传入')

// 5) ResizeObserver 只注册一次：LyricPlayer 不应再 new ResizeObserver
const lyricResizeCount = (sfc.match(/new ResizeObserver/g) || []).length
assert.equal(lyricResizeCount, 0, 'LyricPlayer 不应再重复注册 ResizeObserver')
const useLyricResizeCount = (useSrc.match(/new window\.ResizeObserver/g) || []).length
assert.equal(useLyricResizeCount, 1, 'useLyric 应只保留一个 layoutObserver')
assert.match(useSrc, /handleScrollLrc\(80\)/, 'resize 应使用 80ms 平滑值而非瞬跳')
assert.ok(useSrc.includes('observe(dom_lyric_text.value)') || useSrc.includes('observe(dom_lyric_text'), '应继续观察 dom_lyric_text 捕获行高变化')

// 6) CSS transition 时长与 560ms 滚动协调
assert.match(sfc, /transition:\s*opacity\s*\.4s\s*ease,\s*transform\s*\.5s\s*ease,\s*filter\s*\.4s\s*ease/, '高亮过渡应与滚动时长协调')

// 7) reduced-motion / disableAnimation 保留 transition:none
assert.match(sfc, /prefers-reduced-motion[\s\S]*?\.line-content\)\s*\{\s*transition:\s*none/, 'reduced-motion 应保留 transition:none')
assert.match(sfc, /\.disableAnimation[\s\S]*?\.line-content\)\s*\{\s*transition:\s*none/, 'disableAnimation 应保留 transition:none')

console.log('PASS: onScrollStart 同帧同步调用、lines 未就绪安全、行变化不再走 nextTick、ResizeObserver 去重、过渡时长与滚动协调、reduced-motion 保留')
