// Runs actual statistics/store + tracking code with a deterministic clock.
// node scripts/test-statistics-local.cjs
const fs = require('node:fs')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const ts = require('typescript')
const Vue = require('vue')
const { parse, compileScript, compileTemplate } = require('@vue/compiler-sfc')
function moduleOf(file, imports, extras = {}) {
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } })
  const module = { exports: {} }
  vm.runInNewContext(output.outputText, { module, exports: module.exports, require: id => { if (!(id in imports)) throw Error(id); return imports[id] }, console, Date, setTimeout, clearTimeout, ...extras }, { filename: file })
  return module.exports
}
let raw = null
const storage = { getItem: () => raw, setItem: (_key, text) => { raw = text } }
const stats = moduleOf('src/renderer/store/statistics.ts', { '@common/utils/vueTools': { reactive: value => value } }, { localStorage: storage })
const track = (id, source, singer = 'Artist', album = 'Album') => ({ id, source, name: id, singer, album, local: source === 'local' })
const when = (day, hour = 12, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()
const state = stats.createStatisticsState(when(1))
const local = track('local-a', 'local', 'Local Artist', 'Local Album')
const online = track('online-a', 'kw', 'Online Artist', 'Online Album')
stats.recordStatisticsSeconds(state, local, 90, when(6))
stats.recordQualifiedPlay(state, local, when(6))
stats.recordStatisticsSeconds(state, online, 180, when(5))
stats.recordQualifiedPlay(state, online, when(5))
// Old listening must never appear in the selected current window or artist ranking.
stats.recordStatisticsSeconds(state, track('old', 'kw', 'Old Artist', 'Old Album'), 1000, when(1))
stats.recordQualifiedPlay(state, track('old', 'kw', 'Old Artist', 'Old Album'), when(1))
let data = stats.aggregateStatistics(state, 'day', 'all', when(6, 18))
assert.equal(data.plays, 1)
assert.equal(data.seconds, 90)
assert.equal(data.trackCount, 1)
assert.equal(data.artistCount, 1)
assert.equal(data.topTracks[0].name, 'local-a')
assert.equal(stats.aggregateStatistics(state, 'day', 'online', when(6, 18)).seconds, 0)
data = stats.aggregateStatistics(state, 'week', 'local', when(6))
assert.equal(data.seconds, 90)
assert.equal(data.topArtists[0].name, 'Local Artist')
data = stats.aggregateStatistics(state, 'month', 'online', when(6))
assert.equal(data.plays, 2)
assert.equal(data.seconds, 1180)
assert.equal(data.trackCount, 2)
assert.equal(data.artistCount, 2)
assert.equal(data.albumCount, 2)
// Midnight is split: 10 seconds on Dec 5 and 10 on Dec 6.
const midnight = stats.createStatisticsState(when(5))
stats.recordStatisticsSeconds(midnight, local, 20, new Date(2026, 11, 6, 0, 0, 10).getTime())
assert.equal(midnight.days['2026-12-05'].seconds, 10)
assert.equal(midnight.days['2026-12-06'].seconds, 10)
assert.equal(midnight.days['2026-12-05'].hours[23], 10)
assert.equal(midnight.days['2026-12-06'].hours[0], 10)
assert.equal(midnight.days['2026-12-06'].sources.local.seconds, 10)
assert.equal(stats.aggregateStatistics(midnight, 'day', 'local', when(6)).seconds, 10)
assert.equal(stats.normalizeStatistics({ version: 99 }).total.seconds, 0)
const clean = stats.normalizeStatistics(JSON.parse(JSON.stringify(midnight)), when(6))
assert.equal(clean.days['2026-12-06'].seconds, 10)
const bounded = stats.createStatisticsState(when(6))
for (let index = 0; index < 3010; index++) stats.recordStatisticsSeconds(bounded, track('track-' + index, 'kw'), 1, when(6) + index)
assert.equal(Object.keys(bounded.tracks).length, 3000)
assert.equal(Object.keys(bounded.days['2026-12-06'].tracks).length, 3000)
assert.equal(stats.aggregateStatistics(bounded, 'day', 'all', when(6, 18)).seconds, 3010, 'source totals remain exact after ranking metadata eviction')
const oldDay = new Date(when(6)); oldDay.setDate(oldDay.getDate() - 401)
bounded.days[stats.statisticsDateKey(oldDay)] = { seconds: 1, plays: 1, hours: [], sources: {}, tracks: {} }
stats.pruneStatistics(bounded, when(6))
assert.ok(!bounded.days[stats.statisticsDateKey(oldDay)])

let clock = 0
const timers = new Map()
const events = new Map()
const documentEvents = new Map()
const windowEvents = new Map()
let timerId = 0
const player = { isPlay: Vue.ref(false), musicInfo: Vue.reactive({ id: null }), playMusicInfo: Vue.reactive({ musicInfo: null }) }
const progress = { nowPlayTime: 0, maxPlayTime: 120 }
let played = 0
let seconds = 0
let flushed = 0
const trackerState = Vue.reactive({ total: { plays: 0, seconds: 0 } })
const tracker = moduleOf('src/renderer/core/useApp/useStatistics.ts', {
  '@common/utils/vueTools': { watch: Vue.watch },
  '@renderer/store/player/state': player,
  '@renderer/store/player/playProgress': { playProgress: progress },
  '@renderer/store/statistics': { ...stats, statisticsState: trackerState, loadStatistics() {}, recordPlayStart() { played++ }, recordListeningSeconds(_track, value) { seconds += value }, flushStatistics() { flushed++ } },
}, {
  performance: { now: () => clock },
  setInterval: fn => { const id = ++timerId; timers.set(id, fn); return id },
  clearInterval: id => timers.delete(id),
  window: { app_event: { on: (event, fn) => events.set(event, fn), off: event => events.delete(event) }, addEventListener: (event, fn) => windowEvents.set(event, fn), removeEventListener: event => windowEvents.delete(event) },
  document: { hidden: false, addEventListener: (event, fn) => documentEvents.set(event, fn), removeEventListener: event => documentEvents.delete(event) },
})
const stop = tracker.startStatisticsTracking()
assert.strictEqual(tracker.startStatisticsTracking(), stop, 'startup tracking must be singleton')
player.playMusicInfo.musicInfo = { id: 'test', source: 'kw', name: 'Track', singer: 'Artist', meta: { albumName: 'Album' } }
player.musicInfo.id = 'test'
assert.equal(timers.size, 0, 'selecting a song must not count playback')
const advance = amount => { clock += amount * 1000; for (const fn of timers.values()) fn() }
player.isPlay.value = true
advance(10)
assert.equal(seconds, 10)
assert.equal(played, 0)
progress.nowPlayTime = 110 // Seeking near the end does not count elapsed media position.
advance(10)
assert.equal(seconds, 20)
assert.equal(played, 0)
player.isPlay.value = false
advance(100)
assert.equal(seconds, 20, 'paused wall time must be excluded')
player.isPlay.value = true
advance(5)
documentEvents.get('visibilitychange')() // Hidden is a save boundary, not a pause.
advance(5)
assert.equal(seconds, 30)
assert.equal(played, 1, 'one qualified session after 30s')
advance(50)
assert.equal(played, 1, 'long listening may not repeatedly count one session')
events.get('playerEnded')()
advance(100)
assert.equal(seconds, 80, 'ended/waiting time must be excluded')
events.get('playerPlaying')()
advance(30)
assert.equal(played, 2, 'repeat-one with same track ID must count a new qualified session')
progress.maxPlayTime = 20
events.get('playerEnded')()
events.get('playerPlaying')()
advance(10)
assert.equal(played, 3, 'short track qualifies at half duration')
trackerState.total = { plays: 0, seconds: 0 }
advance(10)
assert.equal(played, 4, 'clearing history restarts session qualification instead of keeping old dedupe')
stop()
assert.equal(timers.size, 0)
assert.equal(events.size, 0)
assert.equal(documentEvents.size, 0)
assert.equal(windowEvents.size, 0)
assert.ok(flushed > 0)
for (const file of ['src/renderer/views/Statistics/index.vue', 'src/renderer/views/Statistics/components/ListeningChart.vue', 'src/renderer/views/Statistics/components/ListeningRanking.vue']) {
  const { descriptor } = parse(fs.readFileSync(file, 'utf8'))
  compileScript(descriptor, { id: 'test-statistics' })
  const result = compileTemplate({ source: descriptor.template.content, filename: file, id: 'test-statistics' })
  assert.deepEqual(result.errors, [])
}
console.log('PASS: exact date/source rankings and counts; midnight/hour attribution; bounded retention; playback threshold, no seek credit, pause excluded, background counted, repeat-one sessions; cleanup and three Vue templates')
