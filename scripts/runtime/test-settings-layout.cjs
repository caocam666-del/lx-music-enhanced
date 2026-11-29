const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
;(async()=>{const c=await connect();try{
 const result=await c.evaluate(`(async()=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const oldHash=location.hash;const oldColor=window.lxData.appSetting['common.playBarColorSource'];
  location.hash='#/setting?name=SettingAppearance';await wait(500);
  const panel=document.getElementById('settings-panel-appearance_window');
  const before=panel?.querySelector('#basic_playbar_color_source');
  const count=document.querySelectorAll('[role="tablist"] [role="tab"]').length;
  let cover,theme,kept,searchCategories;
  try{
   const click=id=>{const el=document.getElementById(id);if(!el)throw Error('Missing setting control '+id);el.click();};
   click('setting_playbar_color_cover');await wait(150);cover=window.lxData.appSetting['common.playBarColorSource'];
   click('setting_playbar_color_theme');await wait(150);theme=window.lxData.appSetting['common.playBarColorSource'];
   document.querySelector('[data-category="desktop_lyric"]').click();await wait(200);
   document.querySelector('[data-category="appearance_window"]').click();await wait(150);
   kept=before===document.getElementById('settings-panel-appearance_window')?.querySelector('#basic_playbar_color_source');
   const search=document.querySelector('[class*="searchField"] input');
   search.value='主播放';search.dispatchEvent(new Event('input',{bubbles:true}));await wait(350);
   searchCategories=[...document.querySelectorAll('[role="tablist"] [role="tab"]')].map(el=>el.dataset.category);
  }finally{window.lxData.updateSetting({'common.playBarColorSource':oldColor});location.hash=oldHash;}
  return {count,cover,theme,kept,searchCategories};
 })()`)
 console.log(JSON.stringify(result));assert.equal(result.count,10);assert.equal(result.cover,'cover');assert.equal(result.theme,'theme');assert.ok(result.kept);assert.deepEqual(result.searchCategories,['appearance_window']);
 console.log('PASS: legacy route, 10 categories, live color controls, retained panel DOM, exact appearance search category')
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1})
