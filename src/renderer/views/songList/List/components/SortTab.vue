<template>
  <div :class="$style.sorts" role="group">
    <button v-for="item in list" :key="item.id" type="button" :class="[$style.sort, { [$style.selected]: sortId === item.id }]" :aria-pressed="sortId === item.id" @click="handleToggle(item.id)">{{ item.name }}</button>
  </div>
</template>

<script setup>
import { watch, shallowReactive } from '@common/utils/vueTools'
import { sortList } from '@renderer/store/songList/state'
import { useRouter, useRoute } from '@common/utils/vueRouter'
const props = defineProps({
  source: { type: String, required: true },
  tagId: { type: String, required: true },
  sortId: { type: String, default: '' },
})
const router = useRouter()
const route = useRoute()
const list = shallowReactive([])
const handleToggle = id => {
  void router.replace({ path: route.path, query: { ...route.query, source: props.source, tagId: props.tagId, sortId: id, page: 1 } })
}
watch(() => props.source, source => {
  if (!source) return
  list.splice(0, list.length, ...(sortList[source] ?? []))
  if (!props.sortId && list.length) handleToggle(list[0].id)
}, { immediate: true })
</script>

<style lang="less" module>
.sorts { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 3px; padding: 3px; border-radius: 12px; background: var(--ui-hover, color-mix(in srgb, var(--color-font) 5%, transparent)); }
.sort { min-height: 30px; padding: 0 14px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: var(--ui-muted, var(--color-font-label)); font: inherit; font-size: 12px; cursor: pointer; transition: color .16s, background .16s, box-shadow .16s; &:hover { color: var(--color-font); } &.selected { color: var(--color-primary); background: var(--ui-elevated, var(--color-content-background)); box-shadow: 0 2px 7px rgb(0 0 0 / .05); border-color: var(--ui-border, var(--glass-stroke)); } }
@media (prefers-reduced-motion: reduce) { .sort { transition: none; } }
</style>
