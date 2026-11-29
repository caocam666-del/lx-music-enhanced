const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
;(async()=>{const c=await connect();try{
 const result=await c.evaluate(`(async()=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  if(!location.hash.includes('/songList/detail')) location.hash='#/songList/detail?source=kw&id=digest-8__3678442295';
  let header;
  for (let i=0;i<60;i++) { header=document.querySelector('[data-virtual-header]'); if(header)break; await wait(200); }
  if(!header)throw Error('No unified playlist header: '+location.hash);
  const scroller=header.parentElement;const sticky=scroller.querySelector('[data-virtual-sticky]');
  const vm=scroller.__vueParentComponent;const d=vm.setupState;
  for (let i=0;i<60 && vm.props.list.length<20;i++) await wait(200);
  if(vm.props.list.length<20)throw Error('Playlist songs did not finish loading');
  const h=header.offsetHeight;const rowH=vm.props.itemHeight;
  scroller.scrollTop=0;await wait(100);
  const before=header.getBoundingClientRect().top;
  const back=document.querySelector('[data-playlist-back]');const backBefore=back?.getBoundingClientRect().top;
  scroller.scrollTop=h+300;await wait(150);
  const y=scroller.getBoundingClientRect().top;const stickyY=sticky.getBoundingClientRect().top;
  const delta=before-header.getBoundingClientRect().top;
  const button=back?.querySelector('button');const br=button?.getBoundingClientRect();
  const backFixed=back && Math.abs(back.getBoundingClientRect().top-backBefore)<1;
  const backHit=br && button.contains(document.elementFromPoint(br.x+br.width/2,br.y+br.height/2));
  const backOutsideScroll=back && scroller.getBoundingClientRect().top>=back.getBoundingClientRect().bottom;
  const stickyBg=getComputedStyle(sticky).backgroundColor;
  const top=scroller.scrollTop;const expected=Math.floor(Math.max(0,top-h)/rowH);
  const visible=d.views.filter(item=>item.visible).map(item=>item.index);
  d.scrollToIndex(10);await wait(150);
  const tenth=d.views.find(item=>item.index===10);
  const content=scroller.querySelector('.list');
  const row=content && [...content.children].find(el=>Math.abs(parseFloat(el.style.top)-10*rowH)<0.1);
  const rowY=row?.getBoundingClientRect().top;const edge=sticky.getBoundingClientRect().bottom;
  d.scrollTo(0);await wait(100);
  return {backFixed,backHit,backOutsideScroll,stickyBg,headerHeight:h,rowHeight:rowH,scrollTop:top,headerMoved:delta,stickyTop:stickyY,scrollerTop:y,expected,firstVisible:visible[0],index10Exists:!!tenth,rowY,toolbarBottom:edge,headerRestored:Math.abs(header.getBoundingClientRect().top-before)<1};
 })()`)
 console.log(JSON.stringify(result));assert.ok(result.backFixed&&result.backHit&&result.backOutsideScroll,'return control must remain fixed, outside and unobscured');assert.equal(result.stickyBg,'rgba(0, 0, 0, 0)');assert.ok(result.headerHeight>100);assert.ok(result.headerMoved>result.headerHeight);assert.ok(Math.abs(result.stickyTop-result.scrollerTop)<1);assert.equal(result.firstVisible,result.expected);assert.ok(result.index10Exists);assert.ok(Math.abs(result.rowY-result.toolbarBottom)<1);assert.ok(result.headerRestored);
 console.log('PASS: header scrolls naturally, search sticks at top, visible range and scrollToIndex account for header, scrollToTop restores hero')
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1})
