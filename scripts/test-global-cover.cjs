// Run: node scripts/test-global-cover.cjs (no browser, imports actual TS controller).
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const themeUtils = require('../src/common/theme/utils')
const code = ts.transpileModule(fs.readFileSync('src/renderer/utils/globalCoverTheme.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
const moduleObject = { exports: {} }
vm.runInNewContext(code, { exports: moduleObject.exports, module: moduleObject, require: name => {
  assert.equal(name, '@common/theme/utils')
  return themeUtils
} })
const api = moduleObject.exports
const base = [40, 100, 180]
const cover = [180, 60, 140]
const off = api.mixCoverAccent(base, cover, 'off')
assert.deepEqual([...off], base)
assert.deepEqual([...api.mixCoverAccent(base, [140, 140, 140], 'strong')], base)
const soft = api.mixCoverAccent(base, cover, 'soft')
const strong = api.mixCoverAccent(base, cover, 'strong')
const distance = color => Math.hypot(...color.map((channel, index) => channel - base[index]))
assert.ok(distance(strong) > distance(soft), 'strong 模式应比 soft 偏移更多色相')
const hue = ([r,g,b]) => { r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;if(!delta)return 0;return ((max===r?(g-b)/delta+(g<b?6:0):max===g?(b-r)/delta+2:(r-g)/delta+4)/6)%1 }
const delta = (a,b) => ((b-a+1.5)%1)-.5
// 鲜艳封面色（通常来自流光背景调色板）：色相主导，soft 0.66 / strong 0.88
assert.ok(Math.abs(delta(hue(base),hue(soft))/delta(hue(base),hue(cover))-.66)<.01, '鲜艳色 soft 权重应为 0.66')
assert.ok(Math.abs(delta(hue(base),hue(strong))/delta(hue(base),hue(cover))-.88)<.01, '鲜艳色 strong 权重应为 0.88')
// 低饱和封面色：保持原有的克制混色 soft 0.35 / strong 0.6
const mutedCover = [160, 110, 120]
const mutedSoft = api.mixCoverAccent(base, mutedCover, 'soft')
const mutedStrong = api.mixCoverAccent(base, mutedCover, 'strong')
assert.ok(Math.abs(delta(hue(base),hue(mutedSoft))/delta(hue(base),hue(mutedCover))-.35)<.01, '低饱和 soft 权重应为 0.35')
assert.ok(Math.abs(delta(hue(base),hue(mutedStrong))/delta(hue(base),hue(mutedCover))-.6)<.01, '低饱和 strong 权重应为 0.6')
const properties = api.buildCoverProperties(strong, 'strong', false)
const originalPalette = themeUtils.createThemeColors('rgb(40, 100, 180)', undefined, false, false)
for (const key of Object.keys(originalPalette).filter(key => key.startsWith('--color-primary') || key === '--color-theme')) assert.ok(key in properties, key)
assert.ok(!('--color-font' in properties))
assert.ok(!('--color-850' in properties))
assert.ok(!('--color-content-background' in properties))
assert.ok(!Object.keys(properties).some(key => /lyric|detail|wallpaper|lx-bg-alpha/.test(key)))

function styleStore(initial = {}) {
  const values = new Map(Object.entries(initial).map(([key, entry]) => [key, { ...entry }]))
  return {
    values,
    getPropertyValue: key => values.get(key)?.value || '',
    getPropertyPriority: key => values.get(key)?.priority || '',
    setProperty: (key, value, priority = '') => values.set(key, { value, priority }),
    removeProperty: key => values.delete(key),
  }
}
const initial = { '--color-primary': { value: 'rgb(40, 100, 180)', priority: 'important' }, '--ui-selected': { value: 'rgba(4, 8, 12, .2)', priority: '' }, '--lx-bg-alpha': { value: '.35', priority: '' } }
const style = styleStore(initial)
const attributes = new Map()
const target = { style, setAttribute: (key, value) => attributes.set(key, value), removeAttribute: key => attributes.delete(key) }
let baseState = { primary: 'rgb(40, 100, 180)', dark: false }
let clock = 0
let reduced = false
let frameId = 0
const frames = new Map()
const controller = api.createCoverThemeController({ target, readBase: () => baseState, now: () => clock,
  requestFrame: callback => { const id = ++frameId; frames.set(id, callback); return id },
  cancelFrame: id => frames.delete(id), reducedMotion: () => reduced,
})
function finish() { for (let i=0;frames.size&&i<30;i++) { clock+=20;const callbacks=[...frames.values()];frames.clear();callbacks.forEach(callback=>callback(clock)) } assert.equal(frames.size,0,'zero idle frames') }
controller.update('soft', '180, 60, 140')
assert.equal(frames.size,1)
finish()
assert.equal(style.getPropertyValue('--color-primary'), propertiesFor('soft'))
function propertiesFor(mode) { return api.buildCoverProperties(api.mixCoverAccent(api.parseThemeRgb(baseState.primary), cover, mode), mode, baseState.dark)['--color-primary'] }
const first = style.getPropertyValue('--color-primary')
controller.update('soft', '180, 60, 140');finish()
assert.equal(style.getPropertyValue('--color-primary'), first, 'reapplying must not compound tint')
// Emulate setTheme changing ROOT while main holds its isolated layer.
baseState = { primary:'rgb(130, 70, 35)', dark:true }
controller.update('strong', '180, 60, 140');finish()
assert.equal(style.getPropertyValue('--color-primary'), propertiesFor('strong'), 'new root palette is used, not previous tinted main palette')
controller.update('off', '180, 60, 140')
assert.deepEqual(Object.fromEntries(style.values), initial, 'restore exact preexisting inline strings AND priorities')
assert.equal(attributes.size,0)
reduced=true;controller.update('soft', '180, 60, 140');assert.equal(frames.size,0)
assert.equal(style.getPropertyValue('--color-primary'),propertiesFor('soft'))
reduced=false;controller.update('strong','80, 160, 40');assert.equal(frames.size,1)
controller.dispose();assert.equal(frames.size,0)
assert.deepEqual(Object.fromEntries(style.values),initial)
assert.equal(attributes.size,0)
console.log('PASS: 35%/60% hue mixing; grey fallback; accent-only full palette; exact inline+priority restoration; new-theme base without drift; reduced motion and zero idle/disposed rAF')
