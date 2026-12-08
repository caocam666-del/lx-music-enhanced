// 验证详情页波浪进度条开关：使用独立设置 playDetail.waveProgress，不联动主播放栏
const fs = require('node:fs')
const assert = require('node:assert/strict')

const root = 'src/'
const playBar = fs.readFileSync(root + 'renderer/components/layout/PlayDetail/PlayBar.vue', 'utf8')
const settingDetail = fs.readFileSync(root + 'renderer/views/Setting/components/SettingPlayDetail.vue', 'utf8')
const progressBar = fs.readFileSync(root + 'renderer/components/common/ProgressBar.vue', 'utf8')
const defaultSetting = fs.readFileSync(root + 'common/defaultSetting.ts', 'utf8')
const settingKeys = fs.readFileSync(root + 'renderer/utils/settingKeys.ts', 'utf8')
const types = fs.readFileSync(root + 'common/types/app_setting.d.ts', 'utf8')

// 1) 独立设置键存在、默认 true、已登记
assert.match(defaultSetting, /'playDetail\.waveProgress': true/, 'playDetail.waveProgress 默认应为 true')
assert.ok(settingKeys.includes("'playDetail.waveProgress'"), '应登记在设置键中')
assert.ok(types.includes("'playDetail.waveProgress': boolean"), '应有类型定义')

// 2) 详情页 PlayBar 绑定独立键，不再绑定全局 playBarWave
assert.ok(playBar.includes(":wave=\"appSetting['playDetail.waveProgress'] !== false\""), '详情页进度条应绑定 playDetail.waveProgress')
assert.ok(!playBar.includes("appSetting['common.playBarWave']"), '详情页不应再读全局 playBarWave（避免联动主播放栏）')

// 3) 主播放栏仍用全局键（不受详情页开关影响）
const fullWidth = fs.readFileSync(root + 'renderer/components/layout/PlayBar/FullWidthProgress.vue', 'utf8')
assert.ok(fullWidth.includes("appSetting['common.playBarWave']"), '主播放栏应继续使用全局 playBarWave')

// 4) 设置开关两态：model-value 必须是字符串（否则 Checkbox 会 emit 布尔，导致 $event=='on' 恒 false）
assert.ok(settingDetail.includes('setting_play_detail_wave_on'), '缺少开启选项')
assert.ok(settingDetail.includes('setting_play_detail_wave_off'), '缺少关闭选项')
assert.ok(/appSetting\['playDetail\.waveProgress'\] !== false \? 'on' : 'off'/.test(settingDetail), 'model-value 必须是 on/off 字符串，修复点击后恒为关闭的 bug')
assert.equal((settingDetail.match(/'playDetail\.waveProgress'/g) || []).length >= 2, true, '开关两态都应写 playDetail.waveProgress')
assert.ok(settingDetail.includes('setting-key="playDetail.waveProgress"'), '恢复默认应指向新键')

// 5) ProgressBar：wave 控制 svg；wave=false 时直线轨道必须可见且垂直居中
assert.ok(/<svg v-if="wave"/.test(progressBar), '波浪 svg 应由 wave 控制')
assert.ok(progressBar.includes('.wave .progressBar'), 'wave 时隐藏直线填充')
assert.ok(/display: flex;\s*align-items: center;/.test(progressBar), 'progressWrap 应垂直居中直线进度条')
assert.ok(progressBar.includes('--color-slider-track') && progressBar.includes('24%'), '直线轨道应有可见兜底色')

// 6) 文案三语齐备
for (const lang of ['zh-cn', 'zh-tw', 'en-us']) {
  const obj = JSON.parse(fs.readFileSync(root + 'lang/' + lang + '.json', 'utf8'))
  assert.ok(obj['setting__play_detail_wave_progress'], lang + ' 缺少标题文案')
  assert.ok(obj['setting__play_detail_wave_progress_tip'], lang + ' 缺少说明文案')
}

console.log('PASS: 详情页波浪开关独立设置、不联动主播放栏、开关可正确开启/关闭、直线模式可见')
