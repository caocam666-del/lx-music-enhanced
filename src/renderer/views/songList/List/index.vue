<template>
  <div :class="$style.container">
    <header :class="$style.pageHeader">
      <div :class="$style.heading"><span :class="$style.eyebrow">{{ $t('ui_browse') }}</span><h1>{{ $t('song_list') }}</h1></div>
      <div :class="$style.headerActions">
        <base-selection :model-value="source" :class="$style.sourceSelect" :list="sourceList" item-key="id" item-name="name" @update:model-value="handleToggleSource" />
        <button type="button" :class="$style.openList" @click="visibleOpenSongListModal = true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7H5v12h12v-5M14 4h6v6M20 4l-10 10" /></svg>{{ $t('songlist__import_input_show_btn') }}</button>
      </div>
    </header>
    <div :class="$style.filters">
      <tag-list :source="source" :tag-id="tagId" :sort-id="sortId" />
      <sort-tab :source="source" :tag-id="tagId" :sort-id="sortId" />
    </div>
    <list-view :source="source" :tag-id="tagId" :sort-id="sortId" :page="page" />
    <open-list-modal v-model="visibleOpenSongListModal" :source-list="sourceList" />
  </div>
</template>

<script lang="ts">
import { computed, ref } from '@common/utils/vueTools'
import { getSongListSetting, setSongListSetting } from '@renderer/utils/data'
import TagList from './components/TagList.vue'
import SortTab from './components/SortTab.vue'
import OpenListModal from './components/OpenListModal.vue'
import ListView from './ListView.vue'
import { sources, listInfo, isVisibleListDetail } from '@renderer/store/songList/state'
import { sourceNames } from '@renderer/store'
import { useRoute, useRouter } from '@common/utils/vueRouter'

const source = ref<LX.OnlineSource>('kw')
const tagId = ref<string>('')
const sortId = ref<string>('')
const page = ref<number>(1)
interface Query {
  source?: string
  tagId?: string
  sortId?: string
  page?: string
}
const verifyQueryParams = async function(this: any, to: { query: Query, path: string }, from: any, next: (route?: { path: string, query: Query }) => void) {
  let _source = to.query.source
  let _tagId = to.query.tagId
  let _sortId = to.query.sortId
  let _page: string | undefined = to.query.page
  if (isVisibleListDetail.value) {
    next({ path: '/songList/detail', query: {} })
    return
  } else if (_source == null) {
    if (listInfo.key) {
      _source = listInfo.source
      _tagId = listInfo.tagId
      _sortId = listInfo.sortId
      _page = listInfo.page.toString()
    } else {
      const setting = await getSongListSetting()
      _source = setting.source
      _tagId = setting.tagId
      _sortId = setting.sortId
      _page = '1'
    }
    next({ path: to.path, query: { ...to.query, source: _source, tagId: _tagId, sortId: _sortId, page: _page } })
    return
  }
  next()
  source.value = _source as LX.OnlineSource
  tagId.value = _tagId ?? ''
  sortId.value = _sortId ?? ''
  page.value = _page ? parseInt(_page) : 1
  void setSongListSetting({ source: _source, tagId: _tagId, sortId: _sortId })
}
export default {
  name: 'SongList',
  components: { TagList, SortTab, ListView, OpenListModal },
  beforeRouteEnter: verifyQueryParams,
  beforeRouteUpdate: verifyQueryParams,
  setup() {
    const visibleOpenSongListModal = ref(false)
    const sourceList = computed(() => sources.map(s => ({ id: s, name: sourceNames.value[s] })))
    const router = useRouter()
    const route = useRoute()
    const handleToggleSource = (id: LX.OnlineSource) => {
      if (id == source.value) return
      void router.replace({ path: route.path, query: { source: id, tagId: '' } })
    }
    return { source, tagId, sortId, page, sourceList, handleToggleSource, visibleOpenSongListModal }
  },
}
</script>

<style lang="less" module>
.container { height: 100%; min-width: 0; padding: var(--ui-space, 24px); box-sizing: border-box; display: flex; flex-direction: column; position: relative; }
.pageHeader { flex: none; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px; margin-bottom: 22px; }
.heading { min-width: 0; h1 { margin: 4px 0 0; font-size: 28px; line-height: 1.25; font-weight: 750; letter-spacing: -.035em; color: var(--color-font); } }
.eyebrow { display: block; color: var(--ui-muted, var(--color-font-label)); font-size: 11px; line-height: 1.4; }
.headerActions { display: flex; align-items: center; gap: 10px; }
.sourceSelect { font-size: 12px; width: auto; min-width: 90px; :global(.label-content) { min-height: 36px; border-radius: 12px; background: var(--ui-panel, var(--color-content-background)); border: 1px solid var(--ui-border, var(--glass-stroke)); } }
.openList { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 36px; padding: 0 13px; border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: 12px; background: var(--ui-panel, var(--color-content-background)); color: var(--color-font); font: inherit; font-size: 12px; cursor: pointer; transition: background .16s; svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; } &:hover { background: var(--ui-selected, var(--color-primary-background-hover)); } }
.filters { position: relative; z-index: 2; flex: none; display: flex; align-items: center; flex-wrap: wrap; gap: 12px; padding-bottom: 18px; }
@media (max-width: 650px) { .pageHeader { gap: 12px; margin-bottom: 18px; } .heading h1 { font-size: 24px; } .headerActions { margin-left: auto; gap: 6px; } .openList { padding: 0 9px; } }
@media (max-height: 620px) { .pageHeader { margin-bottom: 14px; } .filters { padding-bottom: 12px; } }
@media (prefers-reduced-motion: reduce) { .openList { transition: none; } }
</style>
