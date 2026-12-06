<template>
  <div :class="$style.ranking">
    <ol v-if="items.length">
      <li v-for="(item, index) in items.slice(0, limit || 30)" :key="item.key">
        <span :class="$style.position">{{ index + 1 }}</span>
        <div :class="$style.info"><strong :title="item.name">{{ item.name || '—' }}</strong><p v-if="item.singer" :title="item.singer">{{ item.singer }}</p><div :class="$style.track"><span :style="{ width: `${Math.min(100, item.share * 100)}%` }" /></div></div>
        <div :class="$style.value"><span>{{ $t('ui_statistics_plays_count', { count: item.plays }) }}</span><small>{{ Math.round(item.seconds / 60) }} min · {{ Math.round(item.share * 100) }}%</small></div>
      </li>
    </ol>
    <p v-else :class="$style.empty">{{ $t('ui_statistics_empty') }}</p>
  </div>
</template>

<script setup>
defineProps({
  items: { type: Array, default: () => [] },
  limit: { type: Number, default: 30 },
})
</script>

<style lang="less" module>
.ranking { min-width: 0; ol { list-style: none; padding: 0; margin: 0; } li { display: flex; align-items: center; gap: 13px; padding: 15px 0; border-bottom: 1px solid var(--ui-border); } li:last-child { border-bottom: 0; } }
.position { flex: none; min-width: 20px; color: var(--ui-muted); text-align: center; font-size: 12px; font-variant-numeric: tabular-nums; }
.info { flex: 1; min-width: 0; strong, p { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; display: block; } strong { font-size: 13px; font-weight: 600; } p { font-size: 11px; color: var(--ui-muted); margin: 4px 0 0; } }
.track { height: 3px; border-radius: 4px; background: var(--ui-hover); margin-top: 9px; overflow: hidden; span { display: block; height: 100%; background: var(--color-primary); opacity: .55; border-radius: inherit; } }
.value { flex: none; display: flex; flex-direction: column; text-align: right; gap: 5px; font-size: 11px; color: var(--ui-text); font-variant-numeric: tabular-nums; small { color: var(--ui-muted); font-size: 10px; } }
.empty { color: var(--ui-muted); text-align: center; padding: 48px 12px; line-height: 1.7; font-size: 12px; }
</style>
