<template>
  <main :class="$style.page" class="scroll" data-statistics-page>
    <header :class="$style.heading">
      <div><h1>{{ t('ui_statistics') }}</h1><p>{{ t('ui_statistics_subtitle') }}</p></div>
      <div :class="$style.actions"><button type="button" class="ui-action" :aria-label="t('list_update_modal__update')" @click="refresh"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 13-3l2 2M4 17l2 2a8 8 0 0 0 13-3" /></svg></button><button type="button" class="ui-action" @click="clearHistory">{{ t('ui_statistics_clear') }}</button></div>
    </header>
    <div :class="$style.tabs" role="tablist" :aria-label="t('ui_statistics')">
      <button v-for="tab in tabs" :key="tab.id" type="button" role="tab" :aria-selected="activeTab === tab.id" :aria-controls="`statistics-${tab.id}`" :class="{ [$style.selected]: activeTab === tab.id }" @click="activeTab = tab.id">{{ t(tab.label) }}</button>
    </div>
    <section :class="$style.controls" :aria-label="t('ui_statistics_overview')">
      <div :class="$style.segments"><button v-for="option in periods" :key="option.id" type="button" :aria-pressed="period === option.id" :class="{ [$style.selected]: period === option.id }" @click="period = option.id">{{ t(option.label) }}</button></div>
      <div :class="$style.periodNavigation"><button type="button" :disabled="!canPrevious" :aria-label="periodNavigationLabels.previous" @click="movePeriod(-1)">‹</button><p :class="$style.range">{{ dateRange }}</p><button type="button" :disabled="!canNext" :aria-label="periodNavigationLabels.next" @click="movePeriod(1)">›</button></div>
      <div :class="[$style.segments, $style.scopes]"><button v-for="option in scopes" :key="option.id" type="button" :aria-pressed="scope === option.id" :class="{ [$style.selected]: scope === option.id }" @click="scope = option.id">{{ t(option.label) }}</button></div>
    </section>
    <p :class="$style.notice">{{ collectionNotice }}</p>
    <p v-if="statisticsStorageStatus.failed" :class="$style.warning" role="alert">{{ storageNotice }}</p>
    <section :class="$style.metrics" :aria-label="t('ui_statistics_overview')">
      <article v-for="metric in metrics" :key="metric.label" class="ui-surface"><span>{{ t(metric.label) }}</span><strong>{{ metric.value }}</strong></article>
    </section>
    <section v-if="activeTab === 'overview'" id="statistics-overview" role="tabpanel">
      <div :class="$style.twoColumns">
        <article :class="$style.panel" class="ui-surface"><h2>{{ t('ui_statistics_trend') }}</h2><ListeningChart :items="summary.trend" :label="t('ui_statistics_trend')" gradient-id="statistics-trend" /></article>
        <article :class="$style.panel" class="ui-surface"><div :class="$style.panelHeading"><h2>{{ t('ui_statistics_rhythm') }}</h2><span v-if="summary.peakHour != null">{{ t('ui_statistics_peak', { time: `${String(summary.peakHour).padStart(2, '0')}:00` }) }}</span></div><ListeningChart :items="hourItems" :label="t('ui_statistics_rhythm')" bars gradient-id="statistics-hours" /></article>
      </div>
      <article :class="$style.panel" class="ui-surface"><h2>{{ t('ui_statistics_top_songs') }}</h2><ListeningRanking :items="summary.topTracks" :limit="8" /></article>
    </section>
    <section v-else-if="activeTab === 'artists'" id="statistics-artists" role="tabpanel" :class="$style.twoColumns">
      <article :class="$style.panel" class="ui-surface"><h2>{{ t('ui_statistics_top_artists') }}</h2><ListeningRanking :items="summary.topArtists" /></article>
      <article :class="$style.panel" class="ui-surface"><h2>{{ t('ui_statistics_top_albums') }}</h2><ListeningRanking :items="summary.topAlbums" /></article>
    </section>
    <section v-else-if="activeTab === 'tracks'" id="statistics-tracks" role="tabpanel"><article :class="$style.panel" class="ui-surface"><h2>{{ t('ui_statistics_song_ranking') }}</h2><ListeningRanking :items="summary.topTracks" :limit="100" /></article></section>
    <section v-else id="statistics-report" role="tabpanel">
      <article :class="$style.panel" class="ui-surface"><h2>{{ t('ui_statistics_report') }}</h2><p :class="$style.report">{{ dateRange }} · {{ t('ui_statistics_plays_count', { count: summary.plays }) }} · {{ formatDuration(summary.seconds) }} · {{ summary.trackCount }} {{ t('ui_statistics_tracks') }}</p><p :class="$style.notice">{{ thresholdNotice }}</p></article>
      <article :class="$style.panel" class="ui-surface"><h2>{{ t('ui_statistics_recent') }}</h2><ListeningRanking :items="summary.recentTracks" /></article>
    </section>
    <p v-if="!summary.seconds && !summary.plays" :class="$style.empty" role="status">{{ t('ui_statistics_no_record') }}</p>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { dialog } from '@renderer/plugins/Dialog'
import { aggregateStatistics, statisticsState, statisticsStorageStatus, loadStatistics, clearStatistics, flushStatistics, type StatisticsPeriod, type StatisticsScope } from '@renderer/store/statistics'
import ListeningChart from './components/ListeningChart.vue'
import ListeningRanking from './components/ListeningRanking.vue'
const t = useI18n()
loadStatistics()
const now = ref(Date.now())
const activeTab = ref('overview')
const period = ref<StatisticsPeriod>('week')
const scope = ref<StatisticsScope>('all')
const tabs = [
  { id: 'overview', label: 'ui_statistics_overview' },
  { id: 'artists', label: 'ui_statistics_artists_albums' },
  { id: 'tracks', label: 'ui_statistics_song_ranking' },
  { id: 'report', label: 'ui_statistics_report' },
] as const
const periods: Array<{ id: StatisticsPeriod, label: 'ui_statistics_period_day' | 'ui_statistics_period_week' | 'ui_statistics_period_month' }> = [
  { id: 'day', label: 'ui_statistics_period_day' }, { id: 'week', label: 'ui_statistics_period_week' }, { id: 'month', label: 'ui_statistics_period_month' },
]
const scopes: Array<{ id: StatisticsScope, label: 'ui_statistics_scope_all' | 'ui_statistics_scope_local' | 'ui_statistics_scope_online' }> = [
  { id: 'all', label: 'ui_statistics_scope_all' }, { id: 'local', label: 'ui_statistics_scope_local' }, { id: 'online', label: 'ui_statistics_scope_online' },
]
const summary = computed(() => aggregateStatistics(statisticsState, period.value, scope.value, now.value))
const formatDuration = (seconds: number) => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds % 3600 / 60)
  return `${hours}h ${minutes}m`
}
const metrics = computed(() => [
  { label: 'ui_statistics_plays' as const, value: summary.value.plays.toLocaleString() },
  { label: 'ui_statistics_tracks' as const, value: summary.value.trackCount.toLocaleString() },
  { label: 'ui_statistics_artists' as const, value: `${summary.value.artistCount} / ${summary.value.albumCount}` },
  { label: 'ui_statistics_duration' as const, value: formatDuration(summary.value.seconds) },
])
const dateRange = computed(() => {
  const formatter = new Intl.DateTimeFormat(window.i18n.locale, { month: 'short', day: 'numeric' })
  return t('ui_statistics_week_range', { start: formatter.format(summary.value.start), end: formatter.format(summary.value.end - 1) })
})
const hourItems = computed(() => summary.value.hours.map((value, hour) => ({ label: `${String(hour).padStart(2, '0')}`, value })))
const collectionNotice = computed(() => {
  // t() registers the language dependency; old history does not exist and is never fabricated.
  t('ui_statistics')
  const since = new Date(statisticsState.since).toLocaleDateString(window.i18n.locale)
  if (window.i18n.locale === 'en-us') return `Collecting since ${since}. No earlier history is imported. Up to 400 days and 3,000 recent tracks are retained; rankings cover retained detail only.`
  if (window.i18n.locale === 'zh-tw') return `自 ${since} 啟用後開始統計，不會補造舊記錄。保留最近 400 天及 3,000 首歌曲明細；榜單僅涵蓋保留明細。`
  return `自 ${since} 启用后开始统计，不会补造旧记录。保留最近 400 天及 3,000 首歌曲明细；榜单仅涵盖保留明细。`
})
const thresholdNotice = computed(() => {
  t('ui_statistics')
  if (window.i18n.locale === 'en-us') return 'A play is counted after 30 seconds or half the track, whichever is shorter. Listening time is real playback time; paused time and seek distance are excluded. Background playback is included.'
  if (window.i18n.locale === 'zh-tw') return '每次播放聽滿 30 秒或歌曲一半（取較短者）才記 1 次；時長只計實際播放，暫停與拖動進度不增加。背景播放照常計入。'
  return '每次播放听满 30 秒或歌曲一半（取较短者）才记 1 次；时长只计实际播放，暂停与拖动进度不增加。后台播放照常计入。'
})
const storageNotice = computed(() => {
  t('ui_statistics')
  return window.i18n.locale === 'en-us' ? 'History could not be saved. Check available local storage space.' : window.i18n.locale === 'zh-tw' ? '統計暫時無法儲存，請檢查本機儲存空間。' : '统计暂时无法保存，请检查本地存储空间。'
})
const canPrevious = computed(() => {
  const earliest = Math.max(statisticsState.since, Date.now() - 399 * 86400000)
  return summary.value.start > new Date(new Date(earliest).setHours(0, 0, 0, 0)).getTime()
})
const canNext = computed(() => summary.value.end <= Date.now())
const periodNavigationLabels = computed(() => {
  t('ui_statistics')
  return window.i18n.locale === 'en-us' ? { previous: 'Previous period', next: 'Next period' }
    : window.i18n.locale === 'zh-tw' ? { previous: '上一時段', next: '下一時段' } : { previous: '上一时段', next: '下一时段' }
})
const movePeriod = (direction: number) => {
  const date = new Date(summary.value.start)
  if (period.value === 'month') date.setMonth(date.getMonth() + direction)
  else date.setDate(date.getDate() + direction * (period.value === 'week' ? 7 : 1))
  now.value = Math.max(statisticsState.since, Math.min(Date.now(), date.getTime()))
}
const refresh = () => { now.value = Date.now(); flushStatistics() }
const clearHistory = async() => {
  const confirmed = await dialog.confirm({ message: t('ui_statistics_clear_confirm'), confirmButtonText: t('ui_statistics_clear') })
  if (confirmed) { clearStatistics(); refresh() }
}
</script>

<style lang="less" module>
.page { height: 100%; box-sizing: border-box; overflow-y: auto; min-width: 0; padding: var(--ui-space); color: var(--ui-text); }
.heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 22px; h1 { margin: 0; font-size: 27px; font-weight: 700; letter-spacing: -.03em; } p { margin-top: 7px; font-size: 12px; color: var(--ui-muted); } }
.actions { display: flex; gap: 8px; button { font-size: 12px; } svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.6; } }
.tabs, .segments { display: flex; align-items: center; gap: 5px; padding: 5px; border: 1px solid var(--ui-border); border-radius: 13px; background: var(--ui-panel); button { border: 0; padding: 9px 15px; border-radius: 9px; white-space: nowrap; background: transparent; color: var(--ui-muted); cursor: pointer; font: inherit; font-size: 12px; transition: color .16s, background .16s; &:hover { background: var(--ui-hover); } &:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; } &.selected { color: var(--color-primary); background: var(--ui-selected); font-weight: 600; } } }
.tabs { display: inline-flex; max-width: 100%; overflow-x: auto; box-sizing: border-box; margin-bottom: 18px; }
.controls { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: 13px; }
.periodNavigation { display: flex; align-items: center; gap: 10px; button { display: grid; place-items: center; width: 28px; height: 28px; border: 1px solid var(--ui-border); border-radius: 9px; background: var(--ui-panel); color: var(--ui-text); font-size: 22px; cursor: pointer; &:disabled { opacity: .35; cursor: default; } &:hover:not(:disabled) { background: var(--ui-selected); color: var(--color-primary); } } }
.range { font-size: 12px; color: var(--ui-muted); margin: 0; }
.scopes { margin-left: auto; }
.notice { color: var(--ui-muted); line-height: 1.7; font-size: 11px; margin: 0 0 18px; }
.warning { padding: 10px 14px; background: var(--ui-selected); color: var(--color-primary); border-radius: 10px; font-size: 12px; }
.metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; article { padding: 20px; min-width: 0; border-radius: 17px; } span { display: block; color: var(--ui-muted); font-size: 12px; } strong { display: block; font-size: clamp(21px, 2.2vw, 30px); line-height: 1.3; font-weight: 650; margin-top: 14px; white-space: nowrap; font-variant-numeric: tabular-nums; } }
.twoColumns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
.panel { min-width: 0; padding: 21px; margin-bottom: 18px; border-radius: 18px; h2 { font-size: 15px; margin: 0 0 20px; font-weight: 600; } }
.panelHeading { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; span { color: var(--ui-muted); font-size: 10px; } }
.report { font-size: 15px; font-weight: 500; line-height: 1.8; margin: 0 0 16px; }
.empty { color: var(--ui-muted); text-align: center; padding: 14px; font-size: 12px; }
@media (max-width: 1050px) { .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); } .twoColumns { grid-template-columns: 1fr; gap: 0; } }
@media (max-width: 620px) { .page { padding: 16px 12px; } .heading { align-items: flex-start; h1 { font-size: 24px; } } .actions { flex-direction: column; } .tabs button, .segments button { padding: 8px 11px; } .scopes { margin-left: 0; } .metrics { gap: 10px; article { padding: 15px; } } .panel { padding: 16px; } }
@media (prefers-reduced-motion: reduce) { .tabs button, .segments button { transition: none; } }
</style>
