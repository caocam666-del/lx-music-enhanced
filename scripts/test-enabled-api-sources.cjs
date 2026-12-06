const fs = require('node:fs')
const ts = require('typescript')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const source = fs.readFileSync('src/renderer/core/apiSource.ts', 'utf8')
const moduleObject = { exports: {} }
const appSetting = { 'common.enabledApiSources': '', 'common.apiSource': 'temp' }
const userApi = { list: [{ id: 'user_api_a' }, { id: 'user_api_b' }, { id: 'user_api_c' }] }
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
new Function('exports', 'require', code)(moduleObject.exports, id => ({
  '@renderer/store': { apiSource: { value: 'temp' }, qualityList: { value: {} }, userApi },
  '@renderer/store/setting': { appSetting, setApiSource() {} },
  '@renderer/utils/ipc': { setUserApi: async() => {} },
  '@renderer/utils/musicSdk': { default: { supportQuality: {} } },
  '@renderer/utils/musicSdk/api-source-info': [],
}[id]))
const getIds = moduleObject.exports.getEnabledApiSourceIds
assert.deepEqual(getIds(), ['user_api_a', 'user_api_b', 'user_api_c'], '空配置应兼容旧行为：全部自定义源')
appSetting['common.enabledApiSources'] = 'user_api_a,user_api_c'
assert.deepEqual(getIds(), ['user_api_a', 'user_api_c'], '仅返回勾选的源')
appSetting['common.apiSource'] = 'user_api_b'
assert.deepEqual(getIds(), ['user_api_b', 'user_api_a', 'user_api_c'], '当前主源即使未勾选也应参与，避免换源计数错乱')
appSetting['common.enabledApiSources'] = ' user_api_b , , '
assert.deepEqual(getIds(), ['user_api_b'], '容错空白与多余逗号')
console.log('PASS: 自定义源多选候选、空配置兼容、当前源保护与空白容错')
