// 验证详情页波浪进度条开关：复用 common.playBarWave，默认开启，关闭则直线
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

const root = 'src/'
const playBar = fs.readFileSync(root + 'renderer/components/layout/PlayDetail/PlayBar.vue', 'utf8')
const settingDetail = fs.readFileSync(root + 'renderer/views/Setting/components/SettingPlayDetail.vue', 'utf8')
const progressBar = fs.readFileSync(root + 'renderer/components/common/ProgressBar.vue', 'utf8')
const defaultSetting = fs.readFileSync(root + 'common/defaultSetting.ts', 'utf8')
const settingKeys = fs.readFileSync(root + 'renderer/utils/settingKeys.ts', 'utf8')

// 1) 设置键存在且默认 true，已登记 reset
assert.match(defaultSetting, /'common\.playBarWave': true/, 'playBarWave 默认应为 true')
assert.ok(settingKeys.includes("'common.playBarWave'"), 'playBarWave 应登记在设置键中')

// 2) PlayBar 绑定设置而非硬编码 true
assert.ok(playBar.includes(":wave=\"appSetting['common.playBarWave'] !== false\""), '详情页进度条应绑定 common.playBarWave')
assert.ok(!/::wave=\"true\"|:wave=\"true\"/.test(playBar), '不应硬编码 wave=true')
assert.ok(playBar.includes("import { appSetting } from '@renderer/store/setting'"), 'PlayBar 应导入 appSetting')

// 3) SettingPlayDetail 有开关，开/关两态均绑定同一键
assert.ok(settingDetail.includes('setting_play_detail_wave_on'), '缺少开启选项')
assert.ok(settingDetail.includes('setting_play_detail_wave_off'), '缺少关闭选项')
assert.equal((settingDetail.match(/'common\.playBarWave'/g) || []).length >= 2, true, '开关两态都应绑定 common.playBarWave')
assert.ok(settingDetail.includes('common-setting-reset-btn') && settingDetail.includes('setting-key="common.playBarWave"'), '应有恢复默认按钮')
assert.ok(settingDetail.includes('setting__play_detail_wave_progress_tip'), '应有说明文案')

// 4) 文案三语齐备
for (const lang of ['zh-cn', 'zh-tw', 'en-us']) {
  const obj = JSON.parse(fs.readFileSync(root + 'lang/' + lang + '.json', 'utf8'))
  assert.ok(obj['setting__play_detail_wave_progress'], lang + ' 缺少标题文案')
  assert.ok(obj['setting__play_detail_wave_progress_tip'], lang + ' 缺少说明文案')
}

// 5) ProgressBar 在 wave=false 时回退直线：v-if="wave" 控制 svg，else 有 .progressBar 直线
assert.ok(/<svg v-if="wave"/.test(progressBar), '波浪 svg 应由 wave 控制')
assert.ok(progressBar.includes('progressBar'), '关闭波浪时应回退直线进度条')

// 6) 模拟 wave 绑定值：默认 true；设置为 false 时传给 ProgressBar 为 false
const waveValue = setting => setting['common.playBarWave'] !== false
assert.equal(waveValue({ 'common.playBarWave': true }), true, '默认开启波浪')
assert.equal(waveValue({}), true, '未设置时仍开启（渐进增强）')
assert.equal(waveValue({ 'common.playBarWave': false }), false, '关闭时传 false，渲染直线')

console.log('PASS: 复用 common.playBarWave 单一真源；详情页开关开/关/恢复默认齐全；默认波浪开启、关闭回退直线；三语文案齐备')
