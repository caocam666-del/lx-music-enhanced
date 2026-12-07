// 自定义源设置区 UI 结构回归：卡片布局、版本截断、状态徽标、控件分离、功能保留
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { parse, compileTemplate, compileStyleAsync } = require('@vue/compiler-sfc')

const file = 'src/renderer/views/Setting/components/SettingPlay.vue'
const source = fs.readFileSync(file, 'utf8')
const { descriptor, errors } = parse(source)
assert.deepEqual(errors, [], 'SFC 解析应无错误')

;(async () => {
  // 1) 模板可编译
  const tpl = compileTemplate({ source: descriptor.template.content, filename: file, id: 'custom-source-ui' })
  assert.deepEqual(tpl.errors, [], 'Pug 模板应编译通过')

  // 2) Less + CSS Modules 可编译
  const style = descriptor.styles[0]
  const css = await compileStyleAsync({
    source: style.content.replace(/@import[^;]+;/g, ''),
    filename: file,
    id: 'custom-source-ui',
    modules: true,
    preprocessLang: 'less',
  })
  assert.deepEqual(css.errors, [], '卡片 Less 样式应编译通过')

  // 3) 卡片结构断言
  assert.ok(source.includes('.sourceCards'), '应有卡片容器')
  assert.ok(source.includes(':class="[$style.sourceCard,'), '每个源应为独立卡片')
  assert.ok(source.includes('[$style.sourceCardActive]'), '主源卡片应有选中态')
  assert.ok(source.includes(':data-source-id="item.id"'), '应标记 source id')

  // 4) 版本截断 + title
  assert.ok(/span\(v-if="item\.desc" :class="\$style\.versionBadge" :title="item\.desc"\)/.test(source), '版本徽标应有 title')
  assert.ok(/\.versionBadge\s*\{[^}]*text-overflow:\s*ellipsis/s.test(source), '版本徽标应省略号截断')
  assert.ok(/\.versionBadge\s*\{[^}]*max-width:\s*45%/s.test(source), '版本徽标应限制宽度')
  assert.ok(/\.sourceCardName\s*\{[^}]*text-overflow:\s*ellipsis/s.test(source), '源名应省略号截断')

  // 5) 状态徽标（彩色 badge，不再拼在名字后）
  assert.ok(source.includes('statusKind === \'success\''), '应有成功态徽标')
  assert.ok(source.includes("$style.statusSuccess"), '应有成功色样式')
  assert.ok(source.includes("$style.statusFailed"), '应有失败色样式')
  assert.ok(source.includes("$style.statusIniting"), '应有进行中色样式')
  assert.ok(!/\{\{ item\.name \}\}\s*\{\{ item\.desc/.test(source), '名称与版本不应直接拼接')

  // 6) 主源与候选控件分离、无重叠的 flex 布局
  assert.ok(source.includes('.sourceCardInfo'), '应有左侧信息列')
  assert.ok(source.includes('.sourceCardActions'), '应有右侧操作列')
  assert.ok(/\.sourceCard\s*\{[^}]*display:\s*flex/s.test(source), '卡片应为 flex 布局')
  assert.ok(/\.sourceCardInfo\s*\{[^}]*min-width:\s*0/s.test(source), '信息列应可收缩避免溢出')
  assert.ok(/\.sourceCardActions\s*\{[^}]*flex:\s*none/s.test(source), '操作列应固定不挤压')
  assert.ok(source.includes('.candidateToggle {'), '候选应为独立 toggle 容器')
  assert.ok(source.includes('.toggleTrack {'), '候选应有 toggle 轨道样式')
  assert.ok(source.includes('input:checked + .toggleTrack'), '候选应有选中态开关样式')
  const customBlock = source.slice(source.indexOf('.sourceCards'), source.indexOf('.p.gap-top'))
  assert.ok(/label\(:class="\$style\.candidateToggle"[\s\S]*?type="checkbox"[\s\S]*?toggleTrack/.test(customBlock), '候选应为 label 中的自定义 toggle')

  // 7) 功能调用保留
  assert.ok(source.includes("updateSetting({'common.apiSource': $event})"), '主源单选功能应保留')
  assert.ok(source.includes('toggleSource(item.id, $event.target.checked)'), '候选 toggle 功能应保留')
  assert.ok(source.includes('isSourceEnabled(item.id)'), '候选状态读取应保留')
  assert.ok(source.includes('getApiStatus()'), '状态提示逻辑应保留')
  assert.ok(source.includes('isShowUserApiModal = true'), '自定义源管理入口应保留')
  assert.ok(/\.sourceCardActions[^}]*\}\s*@media[\s\S]*?flex-direction:\s*column/.test(source) || /@media \(max-width: 720px\)[\s\S]*?\.sourceCard\s*\{[\s\S]*?flex-direction:\s*column/.test(source), '窄窗应换行')

  console.log('PASS: 卡片结构、版本/名称截断与 title、彩色状态 badge、左右分列无重叠、主源与候选控件分离、功能调用与窄窗换行均保留')
})().catch(error => { console.error(error); process.exitCode = 1 })
