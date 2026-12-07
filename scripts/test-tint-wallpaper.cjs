const fs = require('node:fs')
const ts = require('typescript')
const assert = require('node:assert/strict')

const source = fs.readFileSync('src/renderer/utils/globalCoverTheme.ts', 'utf8')
const moduleObject = { exports: {} }
new Function('exports', 'require', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(moduleObject.exports, id => {
  if (id === '@common/theme/utils') {
    // 真实 createThemeColors 会产出 --color-primary* 色阶，这里保留必要键
    return { createThemeColors: color => ({ '--color-primary': color, '--color-primary-light-100': color, '--color-theme': color }) }
  }
  throw new Error('unexpected dependency ' + id)
})
const {
  tintSurface, windowControlSurface, contrastRatio, buildCoverProperties, createCoverPropertyLayer, parseThemeRgb,
} = moduleObject.exports

const toHslLight = ([r, g, b]) => {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  return (max + min) / 2
}
const darkSurface = [24, 26, 32]
const lightSurface = [247, 249, 251]
const accent = [198, 72, 104]

// 1) 卡片混色：色相变化存在，亮度保持（近白表面允许 ≤2% 的极小下沉）
for (const [name, base] of [['dark', darkSurface], ['light', lightSurface]]) {
  const budget = name === 'light' ? 0.021 : 0.004
  for (const weight of [0.045, 0.09]) {
    const tinted = tintSurface(base, accent, weight)
    assert.ok(Math.abs(toHslLight(tinted) - toHslLight(base)) <= budget,
      `${name} surface lightness drift ${toHslLight(tinted) - toHslLight(base)} exceeds ${budget}`)
    assert.notDeepEqual(tinted, base, `${name} surface must actually shift hue`)
  }
}
const softTint = tintSurface(darkSurface, accent, 0.045)
const strongTint = tintSurface(darkSurface, accent, 0.09)
const dist = (a, b) => a.reduce((sum, value, index) => sum + Math.abs(value - b[index]), 0)
assert.ok(dist(strongTint, darkSurface) > dist(softTint, darkSurface), 'strong 模式混入应多于 soft')

// 2) 面板变量写入：包含卡片表面，且 elevated 混入略多
const props = buildCoverProperties(accent, 'strong', true, darkSurface)
for (const key of ['--ui-surface', '--ui-panel', '--ui-elevated', '--ui-hover', '--ui-selected', '--color-primary']) {
  assert.ok(props[key], 'missing ' + key)
}
assert.ok(props['--ui-panel'].includes('84%'), 'panel 应保留原有 84% 混合比例')
assert.ok(props['--ui-elevated'].includes('96%'), 'elevated 应保留原有 96% 比例')
assert.ok(!('--color-font' in props), '不得改写正文文字色')

// 3) 窗口按钮：任意封面色都必须满足白图标 4.5:1
const accents = [
  [255, 255, 255], [0, 0, 0], [255, 255, 0], [0, 255, 255], [255, 0, 255],
  [198, 72, 104], [12, 200, 90], [90, 90, 90], [250, 250, 240], [40, 10, 60],
]
for (const value of accents) {
  const surface = windowControlSurface(value)
  assert.ok(surface.contrast >= 4.5, `accent ${value} contrast ${surface.contrast} < 4.5`)
  assert.match(surface.surface, /^rgb\(/)
  assert.ok(surface.stroke)
}
// 无封面色时回退纯深色且仍清晰
const noAccent = windowControlSurface(null)
assert.ok(noAccent.contrast >= 4.5)
assert.equal(noAccent.tinted, false)
// 亮封面色应带轻微色相（tinted=true），暗封面色同样成立
assert.equal(windowControlSurface([250, 240, 235]).tinted, true)
// 对比度计算自检
assert.ok(contrastRatio([255, 255, 255], [0, 0, 0]) > 20)
assert.ok(contrastRatio([255, 255, 255], [255, 255, 255]) === 1)

// 4) 可逆层：关闭后精确恢复原值（含 !important 优先级）
const store = new Map([['--ui-panel', { value: 'rgb(1, 2, 3)', priority: 'important' }], ['--ui-hover', { value: '', priority: '' }]])
const style = {
  getPropertyValue: key => store.get(key)?.value ?? '',
  getPropertyPriority: key => store.get(key)?.priority ?? '',
  setProperty: (key, value, priority = '') => { store.set(key, { value, priority: String(priority) }) },
  removeProperty: key => { store.delete(key) },
}
const layer = createCoverPropertyLayer(style)
layer.apply({ '--ui-panel': 'rgb(9, 9, 9)', '--ui-hover': 'rgba(1,1,1,.2)' })
assert.equal(style.getPropertyValue('--ui-panel'), 'rgb(9, 9, 9)')
layer.restore()
assert.deepEqual(store.get('--ui-panel'), { value: 'rgb(1, 2, 3)', priority: 'important' }, '恢复需保留 important')
assert.equal(store.has('--ui-hover'), false, '原本不存在的变量应被移除')

// 5) App.vue 壁纸蒙层：按主题选色、仅在壁纸存在时启用
const app = fs.readFileSync('src/renderer/App.vue', 'utf8')
assert.ok(app.includes("html[data-theme-dark='0'] #lx-wallpaper-scrim"), '浅色主题需要独立蒙层规则')
assert.ok(/html\[data-theme-dark='0'\] #lx-wallpaper-scrim \{\s*background: #fff;/.test(app), '浅色主题应使用白色蒙层')
assert.ok(/#lx-wallpaper-scrim \{[^}]*background: #000;/.test(app), '深色主题应使用黑色蒙层')
assert.ok(app.includes("#container:has(#lx-wallpaper-bg[style*='url(']) #lx-wallpaper-scrim"), '仅壁纸存在时启用')
assert.ok(app.includes('#container:has(#lx-wallpaper-video[src]) #lx-wallpaper-scrim'), '视频壁纸同样启用')
assert.ok(app.includes('--wallpaper-scrim-opacity'), '蒙层透明度由设置驱动')
assert.ok(app.includes("appSetting['common.wallpaperScrim']"), '蒙层读取持久化设置')

// 6) 设置页滑块写入 appSetting
const setting = fs.readFileSync('src/renderer/views/Setting/components/SettingAppearance.vue', 'utf8')
assert.ok(setting.includes("setting__wallpaper_scrim"), '设置页需展示壁纸压暗标题')
assert.ok(setting.includes("updateSetting({'common.wallpaperScrim': Number($event.target.value)})"), '滑块需持久化')

// 7) parseThemeRgb 兼容 "r, g, b" 与 rgb()
assert.deepEqual(parseThemeRgb('198, 72, 104'), [198, 72, 104])
assert.deepEqual(parseThemeRgb('rgb(198, 72, 104)'), [198, 72, 104])

console.log('PASS: 卡片微调保持亮度、strong>soft、窗口按钮任意封面色对比度≥4.5、可逆层精确恢复、壁纸蒙层按主题选色且仅在壁纸存在时启用、设置项已持久化')
