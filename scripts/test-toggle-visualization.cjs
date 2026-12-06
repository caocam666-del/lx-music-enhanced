const fs = require('node:fs'), assert = require('node:assert/strict'), vm = require('node:vm'), ts = require('typescript')
const { ref } = require('vue')
const settings = { 'player.audioVisualization': false, 'player.mediaDeviceId': 'external', 'common.playBarVisualization': false }
let confirms = 0, switchDevice = 0, accept = false, failDevice = false
const code = ts.transpileModule(fs.readFileSync('src/renderer/utils/compositions/useToggleVisualization.js', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
const imports = {
  '@common/utils/vueTools': { ref },
  '@renderer/plugins/Dialog': { dialog: { confirm: async () => { confirms++; return accept } } },
  '@renderer/plugins/player': { setMediaDeviceId: async () => { switchDevice++; if (failDevice) throw Error('device failed') } },
  '@renderer/store/setting': { appSetting: settings, updateSetting: values => Object.assign(settings, values), saveMediaDeviceId: value => { settings['player.mediaDeviceId'] = value }, setEnableAudioVisualization: value => { settings['player.audioVisualization'] = value } },
}
const moduleObject = { exports: {} }
vm.runInNewContext(code, { exports: moduleObject.exports, module: moduleObject, require: id => imports[id], window: { i18n: { t: key => key } } })
;(async () => {
  const api = moduleObject.exports.useToggleVisualization()
  await api.toggleAudioVisualization()
  assert.equal(settings['player.audioVisualization'], false)
  assert.equal(settings['common.playBarVisualization'], false)
  assert.equal(switchDevice, 0, 'declined device switch must not enable analyser')
  accept = true; failDevice = true
  await api.toggleAudioVisualization()
  assert.equal(settings['player.audioVisualization'], false)
  assert.equal(settings['common.playBarVisualization'], false)
  failDevice = false
  await api.toggleAudioVisualization()
  assert.equal(settings['player.audioVisualization'], true)
  assert.equal(settings['common.playBarVisualization'], true)
  assert.equal(settings['player.mediaDeviceId'], 'default')
  await api.toggleAudioVisualization()
  assert.equal(settings['player.audioVisualization'], false)
  assert.equal(settings['common.playBarVisualization'], false)
  assert.equal(confirms, 3)
  assert.equal(api.visualizationPending.value, false)
  console.log('PASS: visualization confirmation cancel/device failure preserve settings; successful enable/disable updates both gates and default output')
})().catch(error => { console.error(error); process.exitCode = 1 })
