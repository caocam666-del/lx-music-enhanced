const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
function load(file, imports, extras = {}) {
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText
  const module = { exports: {} }
  vm.runInNewContext(output, { module, exports: module.exports, require: id => {
    if (id in imports) return imports[id]
    throw Error('Unexpected dependency ' + id)
  }, console, Buffer, Uint8Array, Date, setTimeout, clearTimeout, ...extras }, { filename: file })
  return module.exports
}
;(async () => {
  const settings = { 'list.localCoverOnline': false }
  let lookups = 0
  const utils = { getOnlineOtherSourcePicByLocal: async info => {
    lookups++
    assert.equal(info.meta.filePath, '')
    assert.equal(info.meta.songId, '')
    assert.ok(!JSON.stringify(info).includes('C:/private'))
    return { url: 'https://example.test/matched.jpg' }
  } }
  let embedded = 'data:image/png;base64,embedded'
  const local = load('src/renderer/core/music/local.ts', {
    '@common/utils/common': {}, '@renderer/store/list/action': {}, '@renderer/store/setting': { appSetting: settings },
    '@renderer/utils/ipc': {}, '@renderer/utils/music': {}, './utils': utils,
  }, { window: { lx: { worker: { main: { getMusicFilePic: async () => embedded } } } } })
  const song = () => ({ id: 'local', source: 'local', meta: { filePath: 'C:/private/music.mp3', songId: 'file' } })
  assert.equal(await local.getPicUrl({ musicInfo: song(), isRefresh: false }), embedded)
  assert.equal(lookups, 0)
  embedded = ''
  assert.equal(await local.getPicUrl({ musicInfo: song(), isRefresh: false }), '')
  assert.equal(lookups, 0, 'offline setting must not issue online queries')
  settings['list.localCoverOnline'] = true
  assert.equal(await local.getPicUrl({ musicInfo: song(), isRefresh: false }), 'https://example.test/matched.jpg')
  assert.equal(lookups, 1)

  const worker = load('src/renderer/worker/main/music.ts', {
    '@renderer/utils/music': { getLocalMusicFilePic: async () => ({ format: 'image/png', data: Buffer.alloc(410000, 1) }) },
  })
  assert.ok((await worker.getMusicFilePic('C:/private/large-cover.mp3')).startsWith('data:image/png;base64,'), 'large embedded art must not become inaccessible filesystem path')

  const queue = load('src/renderer/utils/lazyPic.ts', {
    '@renderer/utils/musicSdk': { default: {} }, '@common/utils/tools': { toOldMusicInfo: x => x },
    '@renderer/store/setting': { appSetting: settings }, '@renderer/core/music/local': { getPicUrl: async () => 'data:image/png;base64,queue' },
  })
  const image = { src: '', style: {} }
  const el = { querySelector: () => image }
  const rawSong = song()
  queue.lazyPicDirective.mounted(el, { value: { item: rawSong, visible: true } })
  await sleep(20)
  assert.equal(rawSong.meta.picUrl, 'data:image/png;base64,queue')
  assert.equal(image.src, rawSong.meta.picUrl, 'nonreactive row must display resolved image without scrolling')
  assert.equal(image.style.opacity, '1')
  queue.lazyPicDirective.unmounted(el)
  assert.equal(el.lxLazyPicAlive, false)
  console.log('PASS: local embedded priority, opt-in online lookup, large artwork data URL, raw-row image callback and cleanup')
})().catch(error => { console.error(error); process.exitCode = 1 })
