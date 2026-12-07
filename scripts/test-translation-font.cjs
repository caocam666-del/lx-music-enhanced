// 验证「歌词翻译字号」：默认不变、70/160 按比例、非法值回退、主歌词不受影响
const fs = require('node:fs')
const assert = require('node:assert/strict')

const lyricPath = 'src/renderer/components/layout/PlayDetail/LyricPlayer.vue'
const settingPath = 'src/renderer/views/Setting/components/SettingPlayDetail.vue'
const lyricSource = fs.readFileSync(lyricPath, 'utf8')
const settingSource = fs.readFileSync(settingPath, 'utf8')

// 1) 从 SFC 中提取纯函数并执行（与运行时同一份实现）
const start = lyricSource.indexOf('// TRANSLATION_SCALE_HELPER_START')
const end = lyricSource.indexOf('// TRANSLATION_SCALE_HELPER_END')
assert.ok(start > 0 && end > start, '翻译字号换算函数必须存在于 LyricPlayer')
const helperSource = lyricSource.slice(start, end)
const normalize = new Function(`${helperSource}; return normalizeTranslationScale`)()
const scaleOf = value => Math.round(normalize(value) * 100)

// 2) 默认 100% 必须与历史 0.58em 完全一致
assert.equal(scaleOf(100), 100, '默认 100% 应返回 1 倍')
assert.equal(scaleOf(undefined), 100, '未设置时回退 100')
assert.equal(scaleOf(null), 100, 'null 回退 100')

// 3) 70 / 160 端点与中间值按比例
assert.equal(scaleOf(70), 70)
assert.equal(scaleOf(160), 160)
assert.equal(scaleOf(130), 130)
assert.equal(scaleOf(85), 85)

// 4) 越界与非法值收敛，绝不产生 0 或 NaN 字号
for (const bad of [0, -5, 20, 999, 'abc', NaN, Infinity, '', {}]) {
  const value = normalize(bad)
  assert.ok(Number.isFinite(value) && value >= 0.7 && value <= 1.6, `非法值 ${String(bad)} 应回退到合法区间`)
}
assert.equal(scaleOf(0), 100, '0 视为未设置')
assert.equal(scaleOf('abc'), 100, '非数字回退 100')
assert.equal(scaleOf(20), 70, '过小值收敛到 70')
assert.equal(scaleOf(999), 160, '过大值收敛到 160')

// 5) 变量只作用于翻译行，主歌词字号声明保持不变
assert.ok(lyricSource.includes("'--lyric-translation-scale'"), '根节点需写入翻译字号变量')
assert.ok(
  lyricSource.includes('font-size: calc(0.58em * var(--lyric-translation-scale, 1))'),
  '翻译行字号必须由变量缩放，且默认值 1 等价于 0.58em',
)
const mainFontMatches = lyricSource.match(/font-size: var\(--playDetail-lrc-font-size, 16px\);/g) || []
assert.ok(mainFontMatches.length >= 1, '主歌词字号声明必须保持不变')
// 主歌词字号变量本身不被翻译倍数影响
assert.ok(
  !/--playDetail-lrc-font-size':\s*[^\n]*translation/i.test(lyricSource),
  '主歌词字号变量不得混入翻译倍数',
)

// 6) 字号变化后必须重新对齐滚动锚点
assert.ok(
  /watch\(\(\) => appSetting\['playDetail\.translationFontScale'\][\s\S]{0,160}handleScrollLrc\(0\)/.test(lyricSource),
  '翻译字号变化后需重新计算滚动位置',
)

// 7) 设置页滑块范围与实时写入
assert.ok(/type="range" min="70" max="160" step="5"/.test(settingSource), '滑块范围应为 70-160 步进 5')
assert.ok(
  settingSource.includes("updateSetting({ 'playDetail.translationFontScale'"),
  '滑块需实时写入设置',
)
assert.ok(settingSource.includes('setting__play_detail_translation_font'), '设置项标题需使用已备好的文案键')

console.log('PASS: 默认 100% 不变；70/160 按比例；非法值收敛；主歌词字号不受影响；变更后重算滚动；滑块范围与写入正确')
