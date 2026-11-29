<template>
  <div :class="$style.container">
    <p v-if="playError" :class="$style.actionError" role="status">{{ playError }}</p>
    <div v-show="!props.listInfo.noItemLabel" ref="dom_list_ref" :class="$style.listContent" class="scroll">
      <ul :class="$style.grid">
        <li v-for="(item, index) in props.listInfo.list" :key="`${item.source}_${item.id}`" :class="$style.card">
          <div :class="$style.artwork">
            <button type="button" :class="$style.coverLink" :aria-label="item.name" @click="toDetail(item)">
              <span :class="$style.placeholder" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3Zm12-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z" /></svg></span>
              <img
                v-if="item.img && failedCovers[`${item.source}_${item.id}`] !== item.img"
                :key="item.img" :class="$style.img" :loading="Number(index) < 8 ? 'eager' : 'lazy'" decoding="async" :src="item.img" alt=""
                @error="failedCovers[`${item.source}_${item.id}`] = item.img"
              >
            </button>
            <span v-if="item.play_count" :class="$style.listenCount"><svg-icon name="headphones" />{{ item.play_count }}</span>
            <button
              type="button" :class="$style.playButton" :disabled="playingKey !== ''"
              :aria-label="`${$t('list__play')} · ${item.name}`" :title="`${$t('list__play')} · ${item.name}`"
              @click.stop="playPlaylist(item)"
            >
              <span v-if="playingKey === `${item.source}_${item.id}`" :class="$style.loadingDot" aria-hidden="true" />
              <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 11 7-11 7Z" /></svg>
            </button>
          </div>
          <div :class="$style.description">
            <button type="button" :class="$style.title" :title="item.name" @click="toDetail(item)">{{ item.name }}</button>
            <p :class="$style.author" :title="item.author">{{ item.author || '—' }}</p>
            <div :class="$style.metadata">
              <span v-if="item.total != null"><svg-icon name="music" />{{ item.total }}</span>
              <span v-if="item.time" :class="$style.time">{{ item.time }}</span>
              <span v-if="visibleSource" :class="$style.source">{{ item.source }}</span>
            </div>
          </div>
        </li>
      </ul>
      <div :class="$style.pagination">
        <material-pagination :count="props.listInfo.total" :limit="props.listInfo.limit" :page="props.listInfo.page" @btn-click="togglePage" />
      </div>
    </div>
    <div v-show="props.listInfo.noItemLabel" :class="$style.empty" role="status">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3Zm12-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z" /></svg>
      <p v-text="props.listInfo.noItemLabel" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onBeforeUnmount } from '@common/utils/vueTools'
import type { ListInfo, ListInfoItem } from '@renderer/store/songList/state'
import { useRoute, useRouter } from '@common/utils/vueRouter'
import { playSongListDetail } from '../../Detail/action'
import { setSelectListInfo } from '@renderer/store/songList/action'

const props = withDefaults(defineProps<{
  listInfo: ListInfo
  visibleSource?: boolean
}>(), { visibleSource: false })
const router = useRouter()
const route = useRoute()
const dom_list_ref = ref<HTMLElement | null>(null)
const failedCovers = reactive<Record<string, string>>({})
const playingKey = ref('')
const playError = ref('')
let mounted = true
onBeforeUnmount(() => { mounted = false })
const emit = defineEmits(['toggle-page'])
const togglePage = (page: number) => { emit('toggle-page', page) }
const toDetail = (info: ListInfoItem) => {
  setSelectListInfo(info)
  void router.push({
    path: '/songList/detail',
    query: { source: info.source, id: info.id, picUrl: info.img, fromName: route.name as string },
  })
}
const playPlaylist = async(info: ListInfoItem) => {
  if (playingKey.value) return
  playingKey.value = `${info.source}_${info.id}`
  playError.value = ''
  try {
    await playSongListDetail(info.id, info.source)
  } catch (error) {
    if (mounted) playError.value = window.i18n.t('list__load_failed')
    console.warn('[playlist] playback failed', error)
  } finally {
    if (mounted) playingKey.value = ''
  }
}
defineExpose({
  scrollTo(top: number) { dom_list_ref.value?.scrollTo({ top }) },
  getScrollTop() { return dom_list_ref.value?.scrollTop ?? 0 },
})
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.container { position: relative; flex: 1 1 auto; min-height: 0; min-width: 0; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
.listContent { flex: 1 1 auto; min-height: 0; min-width: 0; overflow-y: auto; padding: 6px 4px 0; box-sizing: border-box; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); align-items: start; gap: 26px 20px; padding: 2px; margin: 0; list-style: none; }
.card { min-width: 0; border-radius: 20px; padding: 0 0 10px; transition: background-color .18s ease; &:hover, &:focus-within { background: var(--ui-hover, color-mix(in srgb, var(--color-font) 4%, transparent)); } }
.artwork { position: relative; width: 100%; aspect-ratio: 1; border-radius: 18px; isolation: isolate; box-shadow: 0 7px 20px rgb(0 0 0 / .08); transition: box-shadow .2s ease; .card:hover &, .card:focus-within & { box-shadow: 0 12px 28px rgb(0 0 0 / .16); } }
.coverLink { display: block; position: relative; width: 100%; height: 100%; aspect-ratio: 1; border: 0; border-radius: inherit; overflow: hidden; padding: 0; cursor: pointer; background: var(--ui-selected, var(--color-content-background)); }
.placeholder { position: absolute; inset: 0; display: grid; place-items: center; background: linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 15%, var(--color-content-background)), var(--color-content-background)); svg { width: 34%; fill: none; stroke: var(--color-primary); stroke-width: 1.2; opacity: .65; } }
.img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform .4s cubic-bezier(.2,.8,.2,1); .card:hover &, .card:focus-within & { transform: scale(1.035); } }
.listenCount { pointer-events: none; position: absolute; top: 10px; right: 10px; display: inline-flex; align-items: center; gap: 5px; max-width: calc(100% - 20px); padding: 5px 8px; border-radius: 20px; background: rgb(0 0 0 / .42); color: #fff; font-size: 10px; line-height: 1; font-variant-numeric: tabular-nums; svg { width: 11px; height: 11px; } }
.playButton { position: absolute; bottom: 12px; right: 12px; display: grid; place-items: center; width: 42px; height: 42px; padding: 0; border: 0; border-radius: 50%; background: var(--color-primary); color: var(--color-on-primary, var(--color-primary-font, #fff)); box-shadow: 0 5px 16px rgb(0 0 0 / .22); cursor: pointer; opacity: 0; transform: translateY(7px) scale(.94); transition: opacity .18s ease, transform .18s ease; svg { width: 23px; height: 23px; fill: currentColor; } .card:hover &, .card:focus-within & { opacity: 1; transform: translateY(0) scale(1); } &:hover { transform: scale(1.08); } &:active { transform: scale(.95); } &:disabled { cursor: wait; } }
.description { padding: 12px 9px 0; min-width: 0; }
.title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; width: 100%; overflow: hidden; min-height: 2.9em; border: 0; padding: 0; background: transparent; color: var(--color-font); text-align: left; font: inherit; font-size: 14px; font-weight: 650; line-height: 1.45; cursor: pointer; &:hover { color: var(--color-primary); } }
.author { font-size: 12px; line-height: 1.4; color: var(--ui-muted, var(--color-font-label)); margin-top: 6px; .mixin-ellipsis-1(); }
.metadata { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 9px; min-height: 15px; margin-top: 7px; font-size: 10px; line-height: 1.3; color: var(--ui-muted, var(--color-font-label)); span { display: inline-flex; align-items: center; gap: 4px; } svg { height: 11px; width: 11px; } }
.time { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.source { margin-left: auto; padding: 2px 6px; border-radius: 6px; background: var(--ui-hover, transparent); text-transform: uppercase; }
.pagination { flex: none; display: flex; justify-content: center; padding: 26px 0 12px; }
.actionError { flex: none; margin: 0 4px 10px; padding: 10px 14px; border-radius: 12px; color: var(--color-font); background: var(--ui-hover, transparent); font-size: 12px; }
.empty { flex: 1; min-height: 160px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; color: var(--ui-muted, var(--color-font-label)); svg { width: 46px; height: 46px; fill: none; stroke: currentColor; stroke-width: 1; opacity: .55; } p { max-width: 80%; text-align: center; font-size: 15px; line-height: 1.6; } }
@media (max-width: 600px) { .grid { grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 18px 12px; } .description { padding: 10px 5px 0; } .title { font-size: 13px; } .playButton { width: 36px; height: 36px; right: 9px; bottom: 9px; } }
@media (hover: none) { .playButton { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .img, .playButton, .artwork, .card { transition: none; } .card:hover .img { transform: none; } }
.loadingDot { width: 15px; height: 15px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: playlist-spin 1s linear infinite; }
@keyframes playlist-spin { to { transform: rotate(360deg); } }
</style>
