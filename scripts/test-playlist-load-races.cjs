const fs=require('node:fs')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const ts=require('typescript')
const deferreds=new Map()
const state={tags:{},listInfo:{list:[]},listDetailInfo:{id:'',source:'kw',key:null,list:[],info:{},total:0,page:1,limit:30},selectListInfo:{},isVisibleListDetail:{value:false},openSongListInputInfo:{}}
const imports={
 '@renderer/utils':{deduplicationList:x=>x,toNewMusicInfo:x=>x},
 '@renderer/utils/musicSdk':{default:{kw:{songList:{getListDetail:(id)=>new Promise((resolve,reject)=>deferreds.set(id,{resolve,reject}))}}}},
 '@common/utils/vueTools':{markRaw:x=>x,markRawList:x=>x},'./state':state,
}
const code=ts.transpileModule(fs.readFileSync('src/renderer/store/songList/action.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const moduleObject={exports:{}}
vm.runInNewContext(code,{exports:moduleObject.exports,module:moduleObject,require:id=>{if(!(id in imports))throw Error(id);return imports[id]},console:{log:()=>{}},window:{i18n:{t:key=>key}}})
const api=moduleObject.exports
const select=(id,name)=>api.setSelectListInfo({id,name,source:'kw',img:'https://example.test/'+id,author:'QA',desc:'Description',play_count:'10'})
const result=(id)=>({source:'kw',list:[{id}],info:{name:id},total:1,limit:30,page:1})
;(async()=>{
 select('A','Title A');const a=api.getAndSetListDetail('A','kw',1)
 assert.equal(state.listDetailInfo.info.name,'Title A','title should exist before network returns')
 select('B','Title B');const b=api.getAndSetListDetail('B','kw',1)
 deferreds.get('B').resolve(result('B'));await b
 deferreds.get('A').reject(Error('late failure'));await a
 assert.equal(state.listDetailInfo.id,'B')
 assert.equal(state.listDetailInfo.list[0].id,'B','late A failure must not erase B')
 select('C','Title C');const c=api.getAndSetListDetail('C','kw',1)
 deferreds.get('C').reject(Error('current source failure'));await c.catch(()=>{})
 assert.equal(state.listDetailInfo.id,'C')
 assert.equal(state.listDetailInfo.info.name,'Title C','current failure should retain visible header and identity')
 assert.equal(state.listDetailInfo.noItemLabel,'list__load_failed')
 assert.equal(state.listDetailInfo.list.length,0)
 console.log('PASS: immediate selected header, stale request isolation, current failure retains nonblank playlist shell')
})().catch(error=>{console.error(error);process.exitCode=1})
