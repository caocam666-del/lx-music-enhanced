<template>
  <div :class="$style.container">
    <div :class="$style.topline" data-playlist-back><button type="button" :class="$style.backButton" @click="handleBack"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7" /></svg>{{ $t('back') }}</button></div>
    <div :class="$style.list">
      <material-online-list
        ref="listRef" :page="listDetailInfo.page" :limit="listDetailInfo.limit" :total="listDetailInfo.total"
        :list="listDetailInfo.list" :no-item="listDetailInfo.noItemLabel"
        @play-list="handlePlayList" @toggle-page="togglePage"
      >
        <template #header>
          <section :class="$style.hero" :aria-label="listDetailInfo.info.name || $t('song_list')">
            <div :class="$style.artwork">
              <svg v-if="!heroCover || coverFailed" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3Zm12-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z" /></svg>
              <img v-else :key="heroCover" :src="heroCover" alt="" decoding="async" @error="coverFailed = true">
            </div>
            <div :class="$style.heroInfo">
              <p :class="$style.eyebrow">{{ $t('song_list') }}<span>{{ sourceNames[listDetailInfo.source] || listDetailInfo.source }}</span></p>
              <h1 :title="listDetailInfo.info.name">{{ listDetailInfo.info.name || $t('song_list') }}</h1>
              <div :class="$style.metadata">
                <span v-if="listDetailInfo.info.author" :class="$style.author">{{ listDetailInfo.info.author }}</span>
                <span v-if="listDetailInfo.total"><svg-icon name="music" />{{ listDetailInfo.total }}</span>
                <span v-if="listDetailInfo.info.play_count"><svg-icon name="headphones" />{{ listDetailInfo.info.play_count }}</span>
              </div>
              <p v-if="listDetailInfo.info.desc || listDetailInfo.desc" :class="$style.description" :title="listDetailInfo.info.desc || listDetailInfo.desc">{{ listDetailInfo.info.desc || listDetailInfo.desc }}</p>
              <div :class="$style.actions">
                <button type="button" :class="[$style.action, $style.primary]" :disabled="!!listDetailInfo.noItemLabel || !!busyAction" @click="handleHeroAction('play')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7Z" /></svg>{{ $t('list__play') }}</button>
                <button type="button" :class="$style.action" :disabled="!!listDetailInfo.noItemLabel || !!busyAction" @click="handleHeroAction('collect')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S3 14.6 3 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 9 2.8C21 14.6 12 20 12 20Z" /></svg>{{ $t('list__collect') }}</button>
                <span v-if="busyAction" :class="$style.busy" role="status">{{ $t('list__loading') }}</span>
              </div>
            </div>
          </section>
          <p v-if="actionError" :class="$style.actionError" role="status">{{ actionError }}</p>
        </template>
      </material-online-list>
    </div>
  </div>
</template>

<script lang="ts">
import { ref, watch, computed } from '@common/utils/vueTools'
import { sourceNames } from '@renderer/store'
import { listDetailInfo } from '@renderer/store/songList/state'
import { setVisibleListDetail } from '@renderer/store/songList/action'
import { useRouter } from '@common/utils/vueRouter'
import { addSongListDetail, playSongListDetail } from './action'
import useList from './useList'
import useKeyBack from './useKeyBack'


const source = ref<LX.OnlineSource>('kw')
const id = ref<string>('')
const page = ref<number>(1)
const picUrl = ref<string>('')
const refresh = ref<boolean>(false)


interface Query {
  source?: string
  id?: string
  page?: string
  picUrl?: string
  refresh?: 'true'
  fromName?: string
}

const verifyQueryParams = async function(this: any, to: { query: Query, path: string }, from: any, next: (route?: { path: string, query: Query }) => void) {
  let _source = to.query.source
  let _id = to.query.id
  let _page: string | undefined = to.query.page
  let _picUrl: string | undefined = to.query.picUrl
  let _refresh: 'true' | undefined = to.query.refresh

  if (_source == null || _id == null) {
    if (listDetailInfo.key) {
      _source = listDetailInfo.source
      _id = listDetailInfo.id
      _page = listDetailInfo.page.toString()
      _picUrl = listDetailInfo.info.img
    } else {
      setVisibleListDetail(false)
      next({ path: '/songList/list', query: {} })
      return
    }

    next({
      path: to.path,
      query: { ...to.query, source: _source, id: _id, page: _page, picUrl: _picUrl, refresh: _refresh },
    })
    return
  }
  next()
  setVisibleListDetail(true)
  source.value = _source as LX.OnlineSource
  id.value = _id
  page.value = _page ? parseInt(_page) : 1
  picUrl.value = _picUrl ?? ''
  refresh.value = _refresh ? _refresh == 'true' : false
  if (to.query.fromName) window.lx.songListInfo.fromName = to.query.fromName
}


export default {
  name: 'SongListDetail',
  beforeRouteEnter: verifyQueryParams,
  beforeRouteUpdate: verifyQueryParams,
  setup() {
    const router = useRouter()

    const {
      listRef,
      listDetailInfo,
      getListData,
      handlePlayList,
    } = useList()


    const heroCover = computed(() => picUrl.value || (listDetailInfo.info.img ?? ''))
    const coverFailed = ref(false)
    const busyAction = ref('')
    const actionError = ref('')
    watch(heroCover, () => { coverFailed.value = false })
    const handleHeroAction = async(action: 'play' | 'collect') => {
      if (busyAction.value) return
      busyAction.value = action
      actionError.value = ''
      // Capture identity because the route may change before a request completes.
      const listId = listDetailInfo.id
      const listSource = listDetailInfo.source
      const name = listDetailInfo.info.name
      try {
        if (action === 'play') await playSongListDetail(listId, listSource, listDetailInfo.list)
        else await addSongListDetail(listId, listSource, name)
      } catch (error) {
        actionError.value = window.i18n.t('list__load_failed')
        console.warn('[playlist] action failed', error)
      } finally {
        busyAction.value = ''
      }
    }

    const togglePage = (page: number) => {
      void getListData(source.value, id.value, page, refresh.value)
    }

    const handleBack = () => {
      setVisibleListDetail(false)
      if (window.lx.songListInfo.fromName) void router.replace({ name: window.lx.songListInfo.fromName })
      else router.back()
    }

    useKeyBack(handleBack)

    watch([source, id, page, refresh], async([_source, _id, _page, _refresh]) => {
      if (!_source || !_id) return router.replace({ path: '/songList/list' })
      // console.log(_source, _id, _page, _refresh, picUrl.value)
      // source.value = _source
      // id.value = _id
      // refresh.value = _refresh
      // page.value = _page ?? 1
      void getListData(_source, _id, _page, _refresh)
    }, {
      immediate: true,
    })

    return {
      heroCover,
      coverFailed,
      busyAction,
      actionError,
      handleHeroAction,
      sourceNames,
      source,
      id,
      page,
      picUrl,
      listDetailInfo,
      listRef,
      togglePage,
      addSongListDetail,
      playSongListDetail,
      handlePlayList,
      handleBack,
    }
  },
}
</script>

<style lang="less" module>
.container { height: 100%; min-width: 0; padding: var(--ui-space, 24px); box-sizing: border-box; display: flex; flex-direction: column; overflow: hidden; }
.topline { flex: none; margin-bottom: 14px; position: relative; z-index: 5; isolation: isolate; }
.backButton { display: inline-flex; align-items: center; gap: 7px; min-height: 30px; padding: 0 8px 0 0; border: 0; border-radius: 9px; background: transparent; color: var(--ui-muted, var(--color-font-label)); font: inherit; font-size: 12px; cursor: pointer; svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; } &:hover { color: var(--color-primary); } }
.hero { flex: none; min-width: 0; display: flex; align-items: center; gap: clamp(20px, 3vw, 36px); padding: 24px; margin-bottom: 20px; border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: 20px; background: linear-gradient(115deg, var(--ui-selected, var(--color-content-background)), var(--ui-panel, var(--color-content-background))); }
.artwork { position: relative; flex: none; width: clamp(120px, 17vw, 190px); aspect-ratio: 1; display: grid; place-items: center; border-radius: 18px; overflow: hidden; background: color-mix(in srgb, var(--color-primary) 12%, var(--color-content-background)); box-shadow: 0 12px 30px rgb(0 0 0 / .12); img { width: 100%; height: 100%; object-fit: cover; } svg { width: 42%; height: 42%; fill: none; stroke: var(--color-primary); stroke-width: 1; opacity: .65; } }
.heroInfo { flex: 1; min-width: 0; h1 { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; margin: 7px 0 10px; color: var(--color-font); font-size: clamp(22px, 2.6vw, 34px); line-height: 1.22; font-weight: 750; letter-spacing: -.035em; } }
.eyebrow { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 10px; font-weight: 600; color: var(--ui-muted, var(--color-font-label)); line-height: 1.4; span { padding: 3px 7px; border-radius: 7px; background: var(--ui-hover, transparent); color: var(--color-primary); font-weight: 500; } }
.metadata { display: flex; flex-wrap: wrap; align-items: center; gap: 7px 15px; font-size: 12px; color: var(--ui-muted, var(--color-font-label)); line-height: 1.5; span { display: inline-flex; align-items: center; gap: 5px; } svg { width: 12px; height: 12px; } }
.author { color: var(--color-font); font-weight: 550; }
.description { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; margin-top: 10px; max-width: 760px; font-size: 12px; line-height: 1.6; color: var(--ui-muted, var(--color-font-label)); overflow-wrap: anywhere; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; margin-top: 18px; }
.action { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 36px; padding: 0 18px; border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: 12px; background: var(--ui-panel, var(--color-content-background)); color: var(--color-font); font: inherit; font-size: 12px; cursor: pointer; transition: transform .16s ease, background .16s ease; svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.6; } &:hover:not(:disabled) { transform: translateY(-1px); background: var(--ui-selected, var(--color-primary-background-hover)); } &:active:not(:disabled) { transform: scale(.97); } &:disabled { opacity: .55; cursor: default; } }
.primary { border-color: transparent; background: var(--color-primary); color: var(--color-on-primary, var(--color-primary-font, #fff)); svg { fill: currentColor; stroke: none; } &:hover:not(:disabled) { background: color-mix(in srgb, var(--color-primary) 90%, var(--color-font)); } }
.busy { font-size: 11px; color: var(--ui-muted, var(--color-font-label)); }
.actionError { flex: none; padding: 9px 13px; margin: 0 0 12px; border-radius: 12px; background: var(--ui-hover, transparent); color: var(--color-font); font-size: 12px; }
.list { position: relative; min-width: 0; min-height: 0; flex: 1 1 auto; }
@media (max-width: 760px) { .hero { align-items: flex-start; padding: 18px; gap: 18px; } .artwork { width: 112px; } .heroInfo h1 { font-size: 22px; } .description { -webkit-line-clamp: 2; } .actions { margin-top: 12px; } .action { padding: 0 12px; } }
@media (max-width: 520px) { .hero { padding: 14px; gap: 12px; } .artwork { width: 86px; border-radius: 14px; } .heroInfo h1 { font-size: 19px; } .description { display: none; } .metadata { gap: 5px 9px; font-size: 11px; } }
@media (max-height: 700px) { .topline { margin-bottom: 8px; } .hero { padding: 16px 20px; margin-bottom: 12px; } .artwork { width: clamp(100px, 13vw, 132px); } .heroInfo h1 { font-size: 24px; } .description { -webkit-line-clamp: 1; margin-top: 6px; } .actions { margin-top: 10px; } }
@media (prefers-reduced-motion: reduce) { .action { transition: none; } }
</style>
