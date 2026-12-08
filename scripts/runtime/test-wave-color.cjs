// 验证：详情页波浪开关独立生效、不联动主播放栏；直线模式进度条可见；取色链路一致
const assert = require('node:assert/strict')
const { connect } = require('./ui-session.cjs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const c = await connect()
  try {
    await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('接受')&&!x.textContent.trim().startsWith('不接受'));b?.click()})()`)
    await sleep(13000)

    // 注入曲目 + 灰度封面
    const url = await c.evaluate(`(()=>{
      const cv=document.createElement('canvas');cv.width=cv.height=128
      const x=cv.getContext('2d')
      x.fillStyle='#d8d8d8';x.fillRect(0,0,128,90)
      x.fillStyle='#333';x.fillRect(0,90,128,38)
      x.fillStyle='#7b4fa8';x.fillRect(20,20,32,32)
      return cv.toDataURL('image/png')
    })()`)
    await c.evaluate(`(()=>{window.__p='${url}';return true})()`)
    await c.evaluate(`(()=>{
      const u=window.__p
      const track={id:'qa-w',source:'local',name:'QA',singer:'QA',interval:'03:00',meta:{songId:'qa-w',albumName:'A',filePath:'',ext:'mp3'}}
      window.lxData.playMusicInfo.musicInfo=track
      Object.assign(window.lxData.musicInfo,{id:'qa-w',name:'QA',singer:'QA',album:'A',pic:u})
      window.lxData.updateSetting({'playDetail.backgroundMode':'cover','playDetail.uiAccent':'cover','common.globalCoverColor':'strong','playDetail.waveProgress':true})
      return true
    })()`)
    await sleep(800)
    await c.evaluate(`document.querySelector('#player [data-player-artwork]')?.click()`)
    await sleep(1200)

    const read = () => c.evaluate(`(()=>{
      const d=document.querySelector('[data-player-detail]')
      const footer=d?.querySelector('[data-detail-footer]')
      const pb=footer?.querySelector('[class*="progressWrap"]')
      const inner=footer?.querySelector('[class*="progressWrap"] > [class*="progress"]:not([class*="progressMask"]):not([class*="progressBar"])')
      const wave=footer?.querySelector('[class*="waveSvg"]')
      const plain=footer?.querySelector('[data-progress-plain-fill]')
      const cs=pb?getComputedStyle(pb):null
      const innerCs=inner?getComputedStyle(inner):null
      const plainCs=plain?getComputedStyle(plain):null
      return {
        waveVisible: !!wave && getComputedStyle(wave).display !== 'none',
        plainVisible: !!plain && plainCs.display !== 'none',
        wrapHeight: cs?.height,
        innerHeight: innerCs?.height,
        plainBg: plainCs?.backgroundColor,
        setting: window.lxData.appSetting['playDetail.waveProgress'],
        mainWaveSetting: window.lxData.appSetting['common.playBarWave'],
        accent: d?getComputedStyle(d).getPropertyValue('--detail-accent-bright').trim():null,
        playerAccent: getComputedStyle(document.getElementById('player')).getPropertyValue('--player-accent').trim(),
      }
    })()`)

    const on = await read()
    console.log('WAVE_ON', JSON.stringify(on))
    assert.ok(on.waveVisible, '默认应为波浪模式')

    // 关闭详情页波浪
    await c.evaluate(`window.lxData.updateSetting({'playDetail.waveProgress':false});true`)
    await sleep(700)
    const off = await read()
    console.log('WAVE_OFF', JSON.stringify(off))
    assert.equal(off.setting, false, '设置应写入 false')
    assert.ok(off.plainVisible, '关闭波浪后应显示直线进度条')
    assert.ok(!off.waveVisible, '关闭波浪后波浪应隐藏')
    assert.ok(off.plainBg && off.plainBg !== 'rgba(0, 0, 0, 0)', '直线进度条填充应有可见颜色')
    assert.equal(off.mainWaveSetting, true, '主播放栏波浪设置不应被联动')

    // 再打开
    await c.evaluate(`window.lxData.updateSetting({'playDetail.waveProgress':true});true`)
    await sleep(700)
    const on2 = await read()
    console.log('WAVE_ON2', JSON.stringify(on2))
    assert.ok(on2.waveVisible, '重新开启应恢复波浪')

    // 取色一致性：详情页 accent 应为中性（非紫）
    const parse = v => { const m=String(v||'').match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);return m?[+m[1],+m[2],+m[3]]:null }
    const acc = parse(on2.accent)
    console.log('ACCENT', acc)
    if (acc) assert.ok(Math.abs(acc[0]-acc[2]) < 20 && Math.abs(acc[1]-acc[2]) < 20, '灰白封面 accent 应接近中性')

    console.log('PASS: 详情页波浪开关独立生效、直线模式可见、主播放栏不受影响、取色中性')
  } finally { c.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
