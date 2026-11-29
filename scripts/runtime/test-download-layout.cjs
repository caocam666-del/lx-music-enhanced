const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
;(async () => {
  const c = await connect()
  try {
    const result = await c.evaluate(`(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const previousHash = location.hash;
      const previousDensity = window.lxData.appSetting['common.uiDensity'];
      location.hash = '#/download'; await wait(600);
      const seen = new Set(); let vm;
      const walk = v => { if (!v || seen.has(v)) return; seen.add(v); if (v.component) { if (v.component.type.name === 'Download') vm = v.component; walk(v.component.subTree); } if (Array.isArray(v.children)) v.children.forEach(walk); };
      walk(document.getElementById('container').__vueParentComponent.subTree);
      if (!vm) throw Error('Download component not mounted');
      const d = vm.setupState;
      const original = [...d.listAll]; const status = d.downloadStatus;
      const fixtures = [status.RUN, status.WAITING, status.PAUSE, status.ERROR, status.COMPLETED].map((state,i) => ({
        id:'qa-layout-'+i, status:state, isComplate:state===status.COMPLETED, progress:42, speed:'128 KB',
        statusText:state===status.ERROR?'Failure fixture with a very long diagnostic message '.repeat(5):'QA status',
        metadata:{quality:'320k',fileName:'qa.mp3',filePath:'',musicInfo:{id:'qa-song-'+i,source:'kw',name:'QA long title '.repeat(8),singer:'QA Artist',interval:'03:00',meta:{songId:i,albumName:'QA album'}}},
      }));
      const results=[];
      try {
        d.listAll.splice(0,d.listAll.length,...fixtures); await wait(300);
        for (const density of ['comfortable','compact']) {
          window.lxData.updateSetting({'common.uiDensity':density}); await wait(300);
          const card = document.querySelector('article[class*=taskCard]');
          const slot = card?.parentElement;
          const name = card?.querySelector('strong');
          results.push({density,expected:d.listItemHeight,slot:slot?.getBoundingClientRect().height,card:card?.getBoundingClientRect().height,visibleTasks:d.list.length,total:d.listAll.length,hasActions:card?.querySelectorAll('button').length,nameClipped:name && name.scrollWidth>name.clientWidth});
        }
        d.handleToggleSelectData(0); await wait(80);
        const selection = d.selectedList.length;
        d.activeTab='error'; await wait(100);
        results.push({filter:'error',count:d.list.length,selectedAfterFilter:d.selectedList.length,selectionBeforeFilter:selection});
      } finally {
        d.removeAllSelect(); d.listAll.splice(0,d.listAll.length,...original);
        window.lxData.updateSetting({'common.uiDensity':previousDensity}); location.hash=previousHash;
      }
      return results;
    })()`)
    for (const row of result) {
      console.log(JSON.stringify(row))
      if (row.filter) {
        assert.equal(row.selectionBeforeFilter, 1)
        assert.equal(row.selectedAfterFilter, 0)
        assert.equal(row.count, 1)
      } else {
        assert.equal(row.total, 5)
        assert.equal(row.visibleTasks, 5)
        assert.ok(Math.abs(row.slot - row.expected) <= 1, 'slot and virtualized height must match')
        assert.ok(row.card > 0 && row.card < row.slot)
        assert.ok(row.hasActions <= 3, 'row should not have a crowded full action strip')
      }
    }
    console.log('PASS: five task states, comfortable/compact exact row heights, filter-safe selection, at most three row buttons')
  } finally { c.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
