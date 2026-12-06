/* eslint-disable @typescript-eslint/no-dynamic-delete -- bounded dictionaries intentionally remove expired keys */
import { reactive } from '@common/utils/vueTools'

export const STATISTICS_STORAGE_KEY = 'lx_listening_statistics_v1'
export const STATISTICS_DAY_LIMIT = 400
export const STATISTICS_TRACK_LIMIT = 3000
export type StatisticsPeriod = 'day' | 'week' | 'month'
export type StatisticsScope = 'all' | 'local' | 'online'
export interface ListeningTrack {
  id: string
  name: string
  singer: string
  album: string
  source: string
  local: boolean
}
export interface Counter { plays: number, seconds: number }
interface TimedCounter extends Counter { last: number }
interface SourceCounter extends Counter { hours: number[] }
export interface StatisticsDay extends Counter {
  hours: number[]
  sources: Record<string, SourceCounter>
  tracks: Record<string, TimedCounter>
}
export interface StatisticsState {
  version: 1
  since: number
  total: Counter
  days: Record<string, StatisticsDay>
  tracks: Record<string, ListeningTrack & TimedCounter>
}
export interface RankedItem extends TimedCounter { key: string, name: string, singer?: string, source?: string, share: number }

const emptyCounter = (): Counter => ({ plays: 0, seconds: 0 })
const emptyHours = (): number[] => Array.from({ length: 24 }, () => 0)
export const createStatisticsState = (now = Date.now()): StatisticsState => ({ version: 1, since: now, total: emptyCounter(), days: {}, tracks: {} })
export const statisticsDateKey = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const statisticsTrackKey = (track: ListeningTrack): string => JSON.stringify([track.source, track.id])
const safeNumber = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
const cleanText = (value: unknown): string => typeof value === 'string' ? value.slice(0, 600) : ''
const counterFrom = (value: any): Counter => ({ plays: Math.floor(safeNumber(value?.plays)), seconds: safeNumber(value?.seconds) })
const hoursFrom = (value: unknown): number[] => Array.from({ length: 24 }, (_, index) => Array.isArray(value) ? safeNumber(value[index]) : 0)
const entries = (value: unknown): Array<[string, any]> => value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : []

/** Only track metadata is kept; picture/audio URLs and API credentials are excluded. */
export const toListeningTrack = (input: any): ListeningTrack | null => {
  const info = input?.metadata?.musicInfo ?? input
  if (!info || typeof info.id !== 'string' || !info.id || typeof info.source !== 'string') return null
  return {
    id: cleanText(info.id),
    name: cleanText(info.name),
    singer: cleanText(info.singer),
    album: cleanText(info.meta?.albumName ?? info.album),
    source: cleanText(info.source),
    local: info.source === 'local',
  }
}

export const pruneStatistics = (state: StatisticsState, now = Date.now()): void => {
  const cutoff = new Date(now)
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() - STATISTICS_DAY_LIMIT + 1)
  const oldest = statisticsDateKey(cutoff)
  for (const day of Object.keys(state.days).sort().slice(0, -STATISTICS_DAY_LIMIT)) delete state.days[day]
  for (const day of Object.keys(state.days)) if (day < oldest) delete state.days[day]
  const ranked = Object.entries(state.tracks).sort((a, b) => b[1].last - a[1].last)
  for (const [key] of ranked.slice(STATISTICS_TRACK_LIMIT)) delete state.tracks[key]
  // Historical source/day totals remain exact even when old track metadata is
  // evicted. Ranking detail is explicitly limited to retained tracks.
  for (const day of Object.values(state.days)) {
    for (const key of Object.keys(day.tracks)) if (!Object.prototype.hasOwnProperty.call(state.tracks, key)) delete day.tracks[key]
  }
}

export const normalizeStatistics = (input: unknown, now = Date.now()): StatisticsState => {
  const state = createStatisticsState(now)
  const raw = input as any
  if (!raw || raw.version !== 1) return state
  state.since = safeNumber(raw.since) || now
  state.total = counterFrom(raw.total)
  const retained = entries(raw.tracks).sort((a, b) => safeNumber(b[1]?.last) - safeNumber(a[1]?.last)).slice(0, STATISTICS_TRACK_LIMIT)
  for (const [key, value] of retained) {
    const track = toListeningTrack(value)
    if (!track || statisticsTrackKey(track) !== key) continue
    state.tracks[key] = { ...track, ...counterFrom(value), last: safeNumber(value.last) }
  }
  for (const [date, value] of entries(raw.days).filter(([key]) => /^\d{4}-\d{2}-\d{2}$/.test(key)).sort(([a], [b]) => a.localeCompare(b)).slice(-STATISTICS_DAY_LIMIT)) {
    const day: StatisticsDay = { ...counterFrom(value), hours: hoursFrom(value.hours), sources: {}, tracks: {} }
    for (const [source, counts] of entries(value.sources)) {
      if (source === '__proto__' || source === 'constructor' || source === 'prototype') continue
      day.sources[source] = { ...counterFrom(counts), hours: hoursFrom(counts.hours) }
    }
    for (const [key, counts] of entries(value.tracks)) {
      if (Object.prototype.hasOwnProperty.call(state.tracks, key)) day.tracks[key] = { ...counterFrom(counts), last: safeNumber(counts.last) }
    }
    state.days[date] = day
  }
  pruneStatistics(state, now)
  return state
}

const retentionDates = new WeakMap<StatisticsState, string>()
const maintainRetention = (state: StatisticsState, newTrack: boolean, at: number) => {
  const date = statisticsDateKey(new Date(at))
  if (!newTrack && retentionDates.get(state) === date) return
  pruneStatistics(state, at)
  retentionDates.set(state, date)
}

const ensureCounters = (state: StatisticsState, track: ListeningTrack, at: number) => {
  const date = new Date(at)
  const key = statisticsTrackKey(track)
  const dayKey = statisticsDateKey(date)
  const day = state.days[dayKey] ??= { ...emptyCounter(), hours: emptyHours(), sources: {}, tracks: {} }
  const source = day.sources[track.source] ??= { ...emptyCounter(), hours: emptyHours() }
  const newTrack = !Object.prototype.hasOwnProperty.call(state.tracks, key)
  const row = state.tracks[key] ??= { ...track, ...emptyCounter(), last: at }
  Object.assign(row, track)
  const daily = day.tracks[key] ??= { ...emptyCounter(), last: at }
  row.last = Math.max(row.last, at)
  daily.last = Math.max(daily.last, at)
  return { day, source, row, daily, newTrack, hour: date.getHours() }
}

/** Records a qualified session ONCE. Caller owns session/threshold policy. */
export const recordQualifiedPlay = (state: StatisticsState, track: ListeningTrack, at = Date.now()): void => {
  if (!track.source || track.source === '__proto__' || track.source === 'constructor' || track.source === 'prototype') return
  const { day, source, row, daily, newTrack } = ensureCounters(state, track, at)
  for (const counts of [state.total, day, source, row, daily]) counts.plays++
  maintainRetention(state, newTrack, at)
}

/** Split wall-clock listening across LOCAL hour/day boundaries (including DST).
 * Playback position is deliberately not an input: seeking cannot add time.
 */
export const recordStatisticsSeconds = (state: StatisticsState, track: ListeningTrack, seconds: number, endedAt = Date.now()): void => {
  if (!Number.isFinite(seconds) || seconds <= 0 || !track.source || ['__proto__', 'constructor', 'prototype'].includes(track.source)) return
  // A single tick is never allowed to create more than one day's data.
  let remaining = Math.min(seconds, 86400)
  let cursor = endedAt - remaining * 1000
  let introducedTrack = false
  while (remaining > 0.000001) {
    const date = new Date(cursor)
    const boundary = new Date(cursor)
    boundary.setMinutes(60, 0, 0)
    const available = Math.max(0.001, (boundary.getTime() - cursor) / 1000)
    const amount = Math.min(remaining, available)
    const { day, source, row, daily, newTrack } = ensureCounters(state, track, cursor)
    introducedTrack ||= newTrack
    for (const counts of [state.total, day, source, row, daily]) counts.seconds += amount
    day.hours[date.getHours()] += amount
    source.hours[date.getHours()] += amount
    cursor += amount * 1000
    remaining -= amount
  }
  maintainRetention(state, introducedTrack, endedAt)
}

export const statisticsState = reactive(createStatisticsState())
export const statisticsStorageStatus = reactive({ failed: false })
let loaded = false
let saveTimer: ReturnType<typeof setTimeout> | undefined
export const loadStatistics = (): void => {
  if (loaded) return
  loaded = true
  try {
    const raw = localStorage.getItem(STATISTICS_STORAGE_KEY)
    Object.assign(statisticsState, normalizeStatistics(raw ? JSON.parse(raw) : null))
  } catch (error) { console.warn('[statistics] cannot read history', error) }
}
export const flushStatistics = (): void => {
  clearTimeout(saveTimer)
  saveTimer = undefined
  if (!loaded) return
  try {
    localStorage.setItem(STATISTICS_STORAGE_KEY, JSON.stringify(statisticsState))
    statisticsStorageStatus.failed = false
  } catch (error) {
    statisticsStorageStatus.failed = true
    console.warn('[statistics] cannot persist history', error)
  }
}
const scheduleSave = () => {
  if (saveTimer) return
  saveTimer = setTimeout(flushStatistics, 2000)
}
export const recordPlayStart = (input: unknown, at = Date.now()): void => {
  loadStatistics()
  const track = toListeningTrack(input)
  if (!track) return
  recordQualifiedPlay(statisticsState, track, at)
  scheduleSave()
}
export const recordListeningSeconds = (input: unknown, seconds: number, at = Date.now()): void => {
  loadStatistics()
  const track = toListeningTrack(input)
  if (!track) return
  recordStatisticsSeconds(statisticsState, track, seconds, at)
  scheduleSave()
}
export const clearStatistics = (): void => {
  loadStatistics()
  Object.assign(statisticsState, createStatisticsState())
  flushStatistics()
}

export const aggregateStatistics = (state: StatisticsState, period: StatisticsPeriod, scope: StatisticsScope, now = Date.now()) => {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  if (period === 'week') start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  else if (period === 'month') start.setDate(1)
  const end = new Date(start)
  if (period === 'day') end.setDate(end.getDate() + 1)
  else if (period === 'week') end.setDate(end.getDate() + 7)
  else end.setMonth(end.getMonth() + 1)
  const from = statisticsDateKey(start)
  const until = statisticsDateKey(end)
  const inScope = (source: string) => scope === 'all' || (scope === 'local' ? source === 'local' : source !== 'local')
  let plays = 0
  let seconds = 0
  const hours = emptyHours()
  const trackTotals = new Map<string, TimedCounter>()
  const daySeconds = new Map<string, number>()
  for (const [date, day] of Object.entries(state.days)) {
    if (date < from || date >= until) continue
    let value = 0
    for (const [source, counts] of Object.entries(day.sources)) {
      if (!inScope(source)) continue
      plays += counts.plays
      seconds += counts.seconds
      value += counts.seconds
      counts.hours.forEach((amount, hour) => { hours[hour] += amount })
    }
    daySeconds.set(date, value)
    for (const [key, counts] of Object.entries(day.tracks)) {
      const track = state.tracks[key]
      if (!track || !inScope(track.source)) continue
      const previous = trackTotals.get(key) ?? { ...emptyCounter(), last: 0 }
      previous.plays += counts.plays
      previous.seconds += counts.seconds
      previous.last = Math.max(previous.last, counts.last)
      trackTotals.set(key, previous)
    }
  }
  const rank = (rows: RankedItem[]) => rows.sort((a, b) => b.seconds - a.seconds || b.plays - a.plays || b.last - a.last)
  const topTracks = rank([...trackTotals].map(([key, counts]) => ({ ...counts, key, name: state.tracks[key].name, singer: state.tracks[key].singer, source: state.tracks[key].source, share: seconds ? counts.seconds / seconds : 0 })))
  const artists = new Map<string, RankedItem>()
  const albums = new Map<string, RankedItem>()
  const addGroup = (map: Map<string, RankedItem>, key: string, name: string, counts: TimedCounter) => {
    if (!name.trim()) return
    const row = map.get(key) ?? { key, name, ...emptyCounter(), last: 0, share: 0 }
    row.plays += counts.plays
    row.seconds += counts.seconds
    row.last = Math.max(row.last, counts.last)
    row.share = seconds ? row.seconds / seconds : 0
    map.set(key, row)
  }
  for (const [key, counts] of trackTotals) {
    const track = state.tracks[key]
    addGroup(artists, track.singer, track.singer, counts)
    addGroup(albums, JSON.stringify([track.singer, track.album]), track.album, counts)
  }
  const trend: Array<{ label: string, value: number }> = []
  for (let index = 0; index < 31; index++) {
    const date = new Date(start)
    date.setDate(date.getDate() + index)
    if (date >= end) break
    const key = statisticsDateKey(date)
    trend.push({ label: `${date.getMonth() + 1}.${date.getDate()}`, value: daySeconds.get(key) ?? 0 })
  }
  if (period === 'day') {
    trend.splice(0, trend.length, ...hours.map((value, hour) => ({ label: `${String(hour).padStart(2, '0')}:00`, value })))
  }
  return {
    plays,
    seconds,
    trackCount: trackTotals.size,
    artistCount: artists.size,
    albumCount: albums.size,
    trend,
    hours,
    topTracks,
    topArtists: rank([...artists.values()]),
    topAlbums: rank([...albums.values()]),
    recentTracks: [...topTracks].sort((a, b) => b.last - a.last).slice(0, 30),
    peakHour: hours.some(Boolean) ? hours.indexOf(Math.max(...hours)) : null,
    start: start.getTime(),
    end: end.getTime(),
    since: state.since,
  }
}
export const aggregate = (period: StatisticsPeriod, scope: StatisticsScope) => aggregateStatistics(statisticsState, period, scope)
