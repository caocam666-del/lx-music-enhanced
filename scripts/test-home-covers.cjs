// Exercise the actual Home setup block with injected list/cover dependencies.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { computed, reactive, watch } = require('vue')
const source = fs.readFileSync('src/renderer/views/Home/index.vue', 'utf8')
const setup = source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm, '')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const listeners = new Map()
const cleanups = []
const userLists = reactive([{ id: 'local-list', name: 'Local' }, { id: 'empty', name: 'Empty' }])
const songs = {
  love: [{ id: 'first', meta: { picUrl: 'https://example.test/first.jpg' } }, { id: 'second', meta: { picUrl: 'https://example.test/second.jpg' } }],
  default: [{ id: 'needs-cover', meta: {} }],
  'local-list': [{ id: 'embedded', source: 'local', meta: {} }],
  empty: [],
}
let running = 0
let peak = 0
const load = new Function('computed', 'reactive', 'watch', 'onBeforeUnmount', 'getListMusics', 'getPicPath', 'musicInfo', 'setShowPlayerDetail', 'userLists', 'loveList', 'defaultList', 'useI18n', 'window', setup + '\nreturn { collectionCovers, refreshCollectionCovers }')
const state = load(computed, reactive, (getter, callback, options) => { const stop = watch(getter, callback, options); cleanups.push(stop) }, fn => cleanups.push(fn),
  async id => { running++; peak = Math.max(peak, running); await sleep(5); running--; return songs[id] || [] },
  async ({ musicInfo }) => { await sleep(10); return musicInfo.source === 'local' ? 'data:image/png;base64,fixture' : 'https://example.test/resolved.jpg' },
  {}, () => {}, userLists, { id: 'love', name: 'Love' }, { id: 'default', name: 'Default' }, () => key => key,
  { app_event: { on: (event, fn) => listeners.set(event, fn), off: event => listeners.delete(event) } })
;(async () => {
  await sleep(180)
  assert.equal(state.collectionCovers.love, 'https://example.test/first.jpg', 'must use first, not second song')
  assert.equal(state.collectionCovers.default, 'https://example.test/resolved.jpg')
  assert.equal(state.collectionCovers['local-list'], 'data:image/png;base64,fixture')
  assert.equal(state.collectionCovers.empty, '')
  assert.ok(peak <= 3)
  songs.love = [{ id: 'new-first', meta: { picUrl: 'https://example.test/new.jpg' } }]
  listeners.get('myListUpdate')(['love'])
  await sleep(180)
  assert.equal(state.collectionCovers.love, 'https://example.test/new.jpg')
  for (const fn of cleanups) fn()
  assert.equal(listeners.size, 0)
  console.log('PASS: Home uses real first track, resolves local/missing art, updates on list events, and cleans up')
})().catch(error => { for (const fn of cleanups) fn(); console.error(error); process.exitCode = 1 })
