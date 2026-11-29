const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
;(async()=>{const c=await connect();try{
  const output=await c.evaluate(`(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const settings=window.lxData.appSetting;
    const previous={'playDetail.layout':settings['playDetail.layout'],'playDetail.artworkMode':settings['playDetail.artworkMode']};
    const wasOpen=!!document.querySelector('[data-player-detail]');
    if(!wasOpen){document.querySelector('#player [class*="picContent"]').click();await wait(500);}
    const root=document.querySelector('[data-player-detail]');if(!root)throw Error('detail did not mount');
    const lyric=root.querySelector('[class*="LyricPlayer"]');
    const track=window.lxData.playMusicInfo?.musicInfo?.id;
    const rows=[];
    try{
      window.lxData.updateSetting({'playDetail.layout':'standard'});await wait(100);
      const artButton=root.querySelector('[data-artwork-mode-toggle]');
      const layoutButton=root.querySelector('[data-detail-layout-toggle]');
      const grouped=!!artButton?.closest('[class*="footerLeftControlBtns"]') && artButton.parentElement===layoutButton?.parentElement;
      if(!grouped)throw Error('artwork and layout controls must be in lower-left tools group');
      layoutButton.click();await wait(250);
      const art=root.querySelector('.artwork');const right=root.querySelector('[class*="LyricPlayer"]');const footer=root.querySelector('.detailFooter');
      const rect=el=>{const r=el?.getBoundingClientRect();return r?{x:r.x,y:r.y,w:r.width,h:r.height}:null};
      rows.push({grouped,split:root.classList.contains('splitLayout'),sameLyrics:lyric===right,trackUnchanged:track===window.lxData.playMusicInfo?.musicInfo?.id,art:rect(art),right:rect(right),footer:rect(footer),oldArea:!!root.querySelector('.artworkOptions')});
      artButton.click();await wait(150);
      rows.push({artworkApplied:art.classList.contains('artworkSquare')===(settings['playDetail.artworkMode']==='square')});
      layoutButton.click();await wait(150);
      rows.push({standardRestored:!root.classList.contains('splitLayout'),sameLyrics:lyric===root.querySelector('[class*="LyricPlayer"]')});
    }finally{window.lxData.updateSetting(previous);}
    return rows;
  })()`)
  output.forEach(row=>console.log(JSON.stringify(row)))
  assert.ok(output[0].grouped && output[0].split && output[0].sameLyrics && output[0].trackUnchanged)
  assert.equal(output[0].oldArea,false)
  assert.ok(output[0].right.x>output[0].art.x)
  assert.ok(output[0].footer.h>0 && output[0].right.h>output[0].footer.h)
  assert.ok(output[1].artworkApplied)
  assert.ok(output[2].standardRestored && output[2].sameLyrics)
  console.log('PASS: left tool-group placement; split/standard toggle preserves lyric DOM and track; artwork switch applies')
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1})
