<template>
  <div ref="dom_root" :class="[$style.tagList, { [$style.active]: popupVisible }]" @keydown.esc.stop.prevent="handleEscape">
    <button ref="dom_btn" type="button" :class="$style.label" :aria-expanded="popupVisible" aria-haspopup="dialog" @click.stop="handleShow">
      <svg :class="$style.filterIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
      <span>{{ tagName }}</span>
      <svg :class="$style.chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
    </button>
    <transition :enter-active-class="$style.popEnter" :leave-active-class="$style.popLeave">
      <section v-if="popupVisible" :class="$style.popup" :style="popupStyle" role="dialog" :aria-label="$t('songlist__tag_info_hot_tag')" @click.stop>
        <div :class="$style.popupHeading"><strong>{{ $t('song_list') }}</strong><button type="button" :aria-label="$t('close')" @click="handleEscape">×</button></div>
        <div :class="$style.list" class="scroll">
          <button type="button" :class="[$style.tag, { [$style.selected]: !props.tagId }]" :aria-pressed="!props.tagId" @click="handleToggleTag('')">{{ $t('default') }}</button>
          <dl v-for="tagInfo in list" :key="tagInfo.name" :class="$style.category">
            <dt :class="$style.type">{{ tagInfo.name }}</dt>
            <dd :class="$style.tags">
              <button v-for="tag in tagInfo.list" :key="tag.id" type="button" :class="[$style.tag, { [$style.selected]: props.tagId === tag.id }]" :aria-pressed="props.tagId === tag.id" @click="handleToggleTag(tag.id)">{{ tag.name }}</button>
            </dd>
          </dl>
          <p v-if="loadError" :class="$style.loadError" role="status">{{ $t('list__load_failed') }}</p>
        </div>
      </section>
    </transition>
  </div>
</template>

<script setup>
import { watch, shallowReactive, ref, onMounted, onBeforeUnmount, computed, reactive } from '@common/utils/vueTools'
import { setTags, getTags } from '@renderer/store/songList/action'
import { tags } from '@renderer/store/songList/state'
import { useRouter, useRoute } from '@common/utils/vueRouter'
import { useI18n } from '@renderer/plugins/i18n'
const props = defineProps({
  source: { type: String, required: true },
  tagId: { type: String, required: true },
  sortId: { type: String, default: '' },
})
const router = useRouter()
const route = useRoute()
const t = useI18n()
const list = shallowReactive([])
const dom_btn = ref(null)
const dom_root = ref(null)
const popupVisible = ref(false)
const loadError = ref(false)
let requestVersion = 0
const handleToggleTag = id => {
  void router.replace({ path: route.path, query: { ...route.query, source: props.source, tagId: id, sortId: props.sortId, page: 1 } })
  popupVisible.value = false
  dom_btn.value?.focus({ preventScroll: true })
}
watch(() => props.source, async source => {
  const version = ++requestVersion
  list.splice(0)
  loadError.value = false
  popupVisible.value = false
  if (!source) return
  try {
    let tagInfo = tags[source]
    if (tagInfo == null) setTags(tagInfo = await getTags(source), source)
    if (version !== requestVersion) return
    list.splice(0, list.length, { name: t('songlist__tag_info_hot_tag'), list: [...tagInfo.hotTag] }, ...tagInfo.tags)
  } catch {
    if (version === requestVersion) loadError.value = true
  }
}, { immediate: true })
const tagName = computed(() => {
  if (!props.tagId) return t('default')
  for (const tags of list) {
    const tag = tags.list.find(t => t.id === props.tagId)
    if (tag) return tag.name
  }
  return props.tagId
})
const popupStyle = reactive({ width: '560px', maxHeight: '420px' })
const setTagPopupWidth = () => {
  const view = document.getElementById('view')
  if (!view || !dom_root.value) return
  const availableWidth = view.getBoundingClientRect().right - dom_root.value.getBoundingClientRect().left - 16
  popupStyle.width = Math.max(160, Math.min(640, availableWidth)) + 'px'
  popupStyle.maxHeight = Math.max(180, Math.min(480, view.clientHeight * 0.7)) + 'px'
}
const handleShow = () => { setTagPopupWidth(); popupVisible.value = !popupVisible.value }
const handleHide = event => {
  if (event && dom_root.value?.contains(event.target)) return
  popupVisible.value = false
}
const handleEscape = () => { popupVisible.value = false; dom_btn.value?.focus({ preventScroll: true }) }
onMounted(() => {
  document.addEventListener('click', handleHide)
  window.addEventListener('resize', setTagPopupWidth)
})
onBeforeUnmount(() => {
  ++requestVersion
  document.removeEventListener('click', handleHide)
  window.removeEventListener('resize', setTagPopupWidth)
})
</script>

<style lang="less" module>
.tagList { position: relative; flex: none; font-size: 12px; }
.label { display: flex; align-items: center; justify-content: center; gap: 9px; min-height: 36px; padding: 0 13px; border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: 12px; background: var(--ui-panel, var(--color-content-background)); color: var(--color-font); font: inherit; cursor: pointer; transition: background .16s, border-color .16s; &:hover { background: var(--ui-hover, var(--color-primary-background-hover)); } .active & { border-color: var(--color-primary); } }
.filterIcon, .chevron { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.chevron { width: 13px; transition: transform .18s ease; .active & { transform: rotate(180deg); } }
.popup { position: absolute; display: flex; flex-direction: column; left: 0; top: calc(100% + 10px); z-index: 20; box-sizing: border-box; overflow: hidden; border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: 18px; background: var(--ui-elevated, var(--color-content-background)); box-shadow: 0 18px 50px rgb(0 0 0 / .16); transform-origin: top left; }
.popupHeading { flex: none; display: flex; align-items: center; justify-content: space-between; min-height: 48px; padding: 0 18px; border-bottom: 1px solid var(--ui-border, var(--glass-stroke)); color: var(--color-font); strong { font-size: 13px; font-weight: 650; } button { width: 28px; height: 28px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--ui-muted, var(--color-font-label)); font-size: 20px; cursor: pointer; &:hover { background: var(--ui-hover, transparent); } } }
.list { overflow-y: auto; min-height: 0; padding: 16px; }
.category { margin-top: 18px; }
.type { margin-bottom: 10px; color: var(--ui-muted, var(--color-font-label)); font-size: 11px; font-weight: 600; }
.tags { display: flex; flex-wrap: wrap; gap: 7px; }
.tag { display: inline-flex; align-items: center; justify-content: center; padding: 7px 12px; border: 1px solid transparent; border-radius: 10px; background: var(--ui-hover, var(--color-button-background)); color: var(--color-font); font: inherit; line-height: 1.4; cursor: pointer; transition: color .16s, background .16s, border-color .16s; &:hover { background: var(--ui-selected, var(--color-button-background-hover)); } &.selected { color: var(--color-primary); background: var(--ui-selected, var(--color-primary-background-active)); border-color: color-mix(in srgb, var(--color-primary) 35%, transparent); } }
.loadError { margin-top: 14px; color: var(--ui-muted, var(--color-font-label)); font-size: 12px; }
.popEnter { animation: playlist-filter-in .18s cubic-bezier(.2,.8,.2,1) both; }
.popLeave { animation: playlist-filter-in .12s ease-in reverse both; }
@keyframes playlist-filter-in { from { opacity: 0; transform: translateY(-4px) scale(.985); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .popEnter, .popLeave { animation: none; } .label, .chevron, .tag { transition: none; } }
</style>
