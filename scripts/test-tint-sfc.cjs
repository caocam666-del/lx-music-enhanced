const fs = require('node:fs')
const assert = require('node:assert/strict')
const { parse, compileTemplate } = require('@vue/compiler-sfc')
const files = [
  'src/renderer/App.vue',
  'src/renderer/components/layout/PlayDetail/DetailWindowControls.vue',
  'src/renderer/views/Setting/components/SettingAppearance.vue',
]
for (const filename of files) {
  const source = fs.readFileSync(filename, 'utf8')
  const { descriptor, errors } = parse(source, { filename })
  assert.deepEqual(errors, [], filename + ' SFC parse')
  const compiled = compileTemplate({ source: descriptor.template.content, filename, id: 'tint-test' })
  assert.deepEqual(compiled.errors, [], filename + ' template compile')
}
// App.vue 样式块花括号平衡（防止手改破坏 CSS）
const app = fs.readFileSync('src/renderer/App.vue', 'utf8')
const styleBlock = app.slice(app.lastIndexOf('<style'))
const open = (styleBlock.match(/{/g) || []).length
const close = (styleBlock.match(/}/g) || []).length
assert.equal(open, close, 'App.vue style braces must balance')
assert.ok(app.includes('id="lx-wallpaper-scrim"'), '蒙层节点需存在')
assert.ok(/#main\[data-cover-tint\] \{\s*background-image: radial-gradient\(ellipse at 8% 8%/.test(app), '封面光晕规则需完整')
console.log('PASS: 三个 SFC 解析与模板编译通过，App.vue 样式花括号平衡且蒙层/光晕规则完整')
