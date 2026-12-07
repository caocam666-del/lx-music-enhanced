// 验证封面取色同时应用到 #main 与 #player（进度条时间气泡跟随封面色）
const fs = require('node:fs')
const assert = require('node:assert/strict')
const src = fs.readFileSync('src/renderer/core/useApp/useGlobalCoverTheme.ts', 'utf8')

assert.ok(src.includes("document.getElementById('main')"), '应应用到 #main')
assert.ok(src.includes("document.getElementById('player')"), '应应用到 #player（进度条气泡所在）')
assert.ok(src.includes('for (const target of targets)'), '应对每个 target 创建控制器')
assert.ok(src.includes('for (const controller of controllers) controller.update'), '更新应广播到所有控制器')
assert.ok(src.includes('for (const controller of controllers) controller.dispose()'), '卸载应清理所有控制器')

// 时间气泡使用 --color-primary（会被播放器作用域的封面取色覆盖）
const bar = fs.readFileSync('src/renderer/components/common/ProgressBar.vue', 'utf8')
const bubbleBlock = bar.slice(bar.indexOf('.timeBubble {'), bar.indexOf('.timeBubble {') + 800)
assert.ok(bubbleBlock.includes('var(--wave-progress-color'), '时间气泡应与播放栏进度条同色源（--wave-progress-color），随主题/封面色变化')
assert.ok(bubbleBlock.includes('--detail-on-accent'), '气泡文字色应跟随强调色的前景色')

console.log('PASS: 封面取色覆盖 #main 与 #player，时间气泡基于主题强调色随封面色变化')
