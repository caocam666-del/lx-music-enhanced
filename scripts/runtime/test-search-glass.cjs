const assert=require('node:assert/strict')
const {connect}=require('./ui-session.cjs')
;(async()=>{const c=await connect();let original;try{
 original=await c.evaluate('location.hash')
 await c.send('Page.reload',{ignoreCache:true})
 await new Promise(resolve=>setTimeout(resolve,1200))
 await c.evaluate(`(async()=>{for(let i=0;i<75;i++){if(window.lxData?.playMusicInfo?.musicInfo?.id)return;await new Promise(r=>setTimeout(r,150));}})()`)
 const rows=[]
 for(const route of ['#/search','#/list?id=default','#/setting',original.includes('/songList/detail')?original:'#/songList/detail?source=kw&id=digest-8__3678442295','#/list?id=default&qaLegacy=true']){
  const result=await c.evaluate(`(async()=>{
   const wait=ms=>new Promise(r=>setTimeout(r,ms));location.hash=${JSON.stringify(route)};
   for(let i=0;i<60;i++){if(document.querySelectorAll('[data-search-glass] input').length && document.querySelector('#container'))break;await wait(150);}
   await wait(400);
   let legacyVM;
   if(location.hash.includes('qaLegacy=true')) {
    const seen=new Set();const walk=v=>{if(!v||seen.has(v))return;seen.add(v);if(v.component){if(v.component.type.name==='MusicList')legacyVM=v.component;walk(v.component.subTree);}if(Array.isArray(v.children))v.children.forEach(walk);};
    walk(document.getElementById('container').__vueParentComponent.subTree);
    if(!legacyVM)throw Error('Legacy search fixture needs MusicList');
    legacyVM.setupState.isShowSearchBar=true;await wait(250);
   }
   const visible=()=>[...document.querySelectorAll('[data-search-glass] input')].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
   const localCount=${JSON.stringify(route)}.includes('/search')?1:2;
   for(let i=0;i<60&&visible().length<localCount;i++)await wait(150);
   const out=[];
   for(const input of visible()){
    input.focus();await wait(200);const box=input.closest('[data-search-glass]');const style=getComputedStyle(box),inside=getComputedStyle(input);
    out.push({route:location.hash,placeholder:input.placeholder,bg:style.backgroundColor,blur:style.backdropFilter,border:style.borderTopWidth,radius:style.borderRadius,shadow:style.boxShadow,inputOutline:inside.outlineStyle,inputShadow:inside.boxShadow,inputBg:inside.backgroundColor});input.blur();
   }
   if(legacyVM) { legacyVM.setupState.isShowSearchBar=false; if(out.length<3)throw Error('Legacy floating search was not visible'); }
   return out;
  })()`)
  assert.ok(result.length>0,'search fields must exist '+route);assert.ok(result.every(row=>row.route.startsWith(route.split('?')[0])),'must test intended route '+route);rows.push(...result)
 }
 for(const row of rows){console.log(JSON.stringify(row));assert.ok(row.blur.includes('blur(20px)'));assert.ok(row.bg.includes('0.14'));assert.ok(parseFloat(row.border)>0&&parseFloat(row.border)<=1.5);assert.ok(row.shadow.includes('3px'));assert.equal(row.inputOutline,'none');assert.equal(row.inputShadow,'none');assert.ok(row.inputBg==='rgba(0, 0, 0, 0)'||row.inputBg.includes('/ 0)'));}
 console.log('PASS: top, my-list, settings and playlist searches use translucent blurred floating frames with only one outer focus ring')
}finally{if(original)await c.evaluate('location.hash='+JSON.stringify(original)).catch(()=>{});c.close()}})().catch(error=>{console.error(error);process.exitCode=1})
