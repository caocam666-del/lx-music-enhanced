const fs=require('node:fs')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const ts=require('typescript')
const compile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
function load(code,imports,extra={}){const module={exports:{}};vm.runInNewContext(code,{module,exports:module.exports,require:id=>{if(!(id in imports))throw Error('unexpected '+id);return imports[id]},console,process,...extra});return module.exports}
const compareVer=(a,b)=>{const aa=String(a||'0').split('.').map(Number),bb=String(b||'0').split('.').map(Number);for(let i=0;i<Math.max(aa.length,bb.length);i++){const d=(aa[i]||0)-(bb[i]||0);if(d)return d;}return 0}
const migrate=load(compile('src/common/utils/migrateSetting.ts'),{'./index':{compareVer}}).default
const defaults={version:'2.13.1','player.volume':0.8,'player.isMute':true,'common.fontSize':16,'common.uiDensity':'comfortable','common.playBarColorSource':'theme','playDetail.layout':'standard','list.localCoverOnline':false,'tray.enable':true,'theme.id':'green'}
let data={revision:4,setting:{version:'1.9.0',player:{volume:0,isMute:false},themeId:1}}
const store={get:key=>data[key],override:value=>{data=structuredClone(value)}}
const globalObject={envParams:{cmdParams:{}},lx:{appSetting:{...defaults}}}
const api=load(compile('src/main/utils/index.ts'),{
 '@common/utils':{throttle:fn=>fn},'@common/utils/migrateSetting':{default:migrate},'@main/utils/store':{default:()=>store},
 '@common/constants':{STORE_NAMES:{APP_SETTINGS:'settings'}},'@common/defaultSetting':{default:defaults},'@common/defaultHotKey':{default:{}},'./migrate':{},electron:{},'@common/utils/nodejs':{},'@common/theme/index.json':{default:[]},
},{global:globalObject})
const migrated=api.updateSetting(data.setting,true,4).setting
assert.equal(migrated['player.volume'],0,'persisted legacy zero must survive migration')
assert.equal(migrated['player.isMute'],false)
assert.equal(migrated['common.fontSize'],16,'undefined legacy fields must not overwrite defaults')
assert.equal(migrated['theme.id'],'blue','persisted migration must not be discarded')
const stale={...migrated}
const revision=data.revision
api.updateSetting({'common.playBarColorSource':'cover','playDetail.layout':'split'})
api.updateSetting(stale,true,revision)
assert.equal(data.setting['common.playBarColorSource'],'cover')
assert.equal(data.setting['playDetail.layout'],'split')
api.updateSetting({'common.uiDensity':'compact'})
api.updateSetting({'list.localCoverOnline':true})
assert.equal(data.setting['common.uiDensity'],'compact')
assert.equal(data.setting['list.localCoverOnline'],true)
globalObject.envParams.cmdParams.hidden=true
api.updateSetting({'tray.enable':false})
api.updateSetting(data.setting,true,data.revision)
assert.equal(data.setting['tray.enable'],true,'hidden launch safety must be applied after merge')
console.log('PASS: real legacy migration preserves 0/false/defaults, latest snapshot wins stale init, independent deltas retained, hidden-launch tray safety')
