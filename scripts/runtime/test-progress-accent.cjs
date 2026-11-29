const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
;(async () => {
  const c = await connect()
  try {
    const results = await c.evaluate(`(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const settings = window.lxData.appSetting;
      const keys = ['playDetail.uiAccent', 'common.playBarColorSource', 'common.playBarProgressStyle', 'common.playBarWave'];
      const previous = Object.fromEntries(keys.map(key => [key, settings[key]]));
      const results = [];
      try {
        window.lxData.updateSetting({ 'playDetail.uiAccent':'rgb(220,80,60)', 'common.playBarColorSource':'cover' });
        for (const colorSource of ['cover','theme']) {
          window.lxData.updateSetting({ 'common.playBarColorSource':colorSource });
        for (const mode of ['full','middle','mini']) {
          for (const wave of [true,false]) {
            window.lxData.updateSetting({ 'common.playBarProgressStyle':mode, 'common.playBarWave':wave });
            await wait(400);
            const host = document.getElementById('player');
            const probe = document.createElement('span'); probe.style.color='var(--player-accent)'; host.appendChild(probe);
            const canonical = getComputedStyle(probe).color; probe.remove();
            const button = host.querySelector('[data-player-toggle], button[class*="togglePlayBtn"]');
            const line = host.querySelector('[class*="waveLinePlayed"]');
            const bar = host.querySelector('[class*="progressBar2"], [class*="MiniCapsuleProgress__fill"]');
            const tools=[...host.querySelectorAll('[data-player-tools] button, [class*="PlayControls__controlBtn"]:not([data-player-toggle]), [class*="__likeBtn"], [class*="__timeLabel"], [class*="MiniCapsuleProgress__currentTime"], [class*="MiniCapsuleProgress__totalTime"]')].filter(el=>el.getClientRects().length).map(el=>({label:el.getAttribute('aria-label')||el.textContent.trim(),color:getComputedStyle(el).color}));
            const addLabel=window.i18n.t('player__add_music_to');
            const duplicateAdd=[...host.querySelectorAll('button')].filter(el=>el.getClientRects().length&&el.getAttribute('aria-label')===addLabel).length;
            probe.style.color='var(--color-primary)';host.appendChild(probe);const theme=getComputedStyle(probe).color;probe.remove();
            results.push({ colorSource,theme,tools,duplicateAdd,mode,wave,canonical,button:button && getComputedStyle(button).backgroundColor,stroke:line && getComputedStyle(line).stroke,fill:bar && getComputedStyle(bar).backgroundColor,gradient:bar && getComputedStyle(bar).backgroundImage });
          }
        }
        }
      } finally { window.lxData.updateSetting(previous); }
      return results;
    })()`)
    for (const result of results) {
      console.log(JSON.stringify(result))
      assert.notEqual(result.canonical, 'rgb(0, 0, 0)')
      if (result.colorSource==='theme') assert.equal(result.canonical,result.theme)
      for(const tool of result.tools) assert.equal(tool.color,result.canonical,result.mode+': '+tool.label+' must share accent')
      assert.equal(result.duplicateAdd,1,result.mode+': exactly one add-to-list action')
      assert.equal(result.button, result.canonical, `${result.mode}: button must follow canonical accent`)
      if (result.wave) assert.equal(result.stroke, result.canonical, `${result.mode}: wave must match control`)
      else assert.ok(result.fill === result.canonical || result.gradient?.includes(result.canonical), `${result.mode}: plain fill must match control`)
    }
    console.log('PASS: full, middle, mini; wave and plain progress match custom control color')
  } finally { c.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
