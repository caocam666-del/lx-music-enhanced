<template>
  <div :class="[$style.list, { [$style.heroCollapsed]: heroCollapsed }]" @scroll.capture="handleListViewportScroll">
    <header :class="$style.playlistHeader" :inert="heroCollapsed">
      <div :class="$style.playlistMark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h11M4 9h11M4 13h7M15 18V7l6-1v10M15 18a2 2 0 1 1-2-2 2 2 0 0 1 2 2Zm6-2a2 2 0 1 1-2-2 2 2 0 0 1 2 2Z" /></svg></div>
      <div :class="$style.playlistHeading"><p>{{ $t('song_list') }}<span v-if="playlistSource"> · {{ playlistSource }}</span></p><h2 :title="playlistTitle">{{ playlistTitle }}</h2><span :class="$style.playlistCount">{{ $t('ui_playlist_track_count', { count: list.length }) }}</span></div>
      <button type="button" :class="$style.playPlaylist" :disabled="!list.length" :aria-label="$t('list__play')" @click="handlePlayMusic(0, true)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 11 7-11 7Z" /></svg><span>{{ $t('list__play') }}</span></button>
    </header>
    <!-- Luminous Harmonic: 歌单内工具行 — 搜索栏 + 定位当前播放歌曲 -->
    <div v-show="list.length" :class="$style.toolbar">
      <div :class="$style.searchBox" data-search-glass>
        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" space="preserve">
          <path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z" />
        </svg>
        <input v-model="filterKey" data-focus-ring="container" type="text" :placeholder="$t('list__search_tip')" :aria-label="$t('list__search')">
        <button v-show="filterKey" :class="$style.clearBtn" type="button" :aria-label="$t('setting__search_clear')" @click="filterKey = ''">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" space="preserve">
            <use xlink:href="#icon-close" />
          </svg>
        </button>
      </div>
      <button data-locate-playing :class="$style.locateBtn" type="button" :disabled="!playerInfo.isPlayList" :title="$t('list__locate_playing')" :aria-label="$t('list__locate_playing')" @click="locatePlaying">
        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" space="preserve">
          <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8.94 3A9 9 0 0 0 13 3.06V1h-2v2.06A9 9 0 0 0 3.06 11H1v2h2.06A9 9 0 0 0 11 20.94V23h2v-2.06A9 9 0 0 0 20.94 13H23v-2h-2.06zM12 19a7 7 0 1 1 0-14 7 7 0 0 1 0 14z" />
        </svg>
      </button>
      <common-scroll-to-top-btn @click="scrollToTop" />
    </div>
    <!-- Luminous Harmonic: Pure-music 风格歌单列表 — 封面 + 两行文字 + 时长, 无表头 -->
    <div v-show="displayList.length" ref="dom_listContent" :key="listId" :class="[$style.content, $style.contentFade]">
      <base-virtualized-list v-if="actionButtonsVisible" ref="listRef" :list="displayList" :overscan="2" key-name="id" :item-height="listItemHeight" container-class="scroll" content-class="list" @contextmenu.capture="handleListRightClick">
        <template #default="{ item, visible }">
          <div
            class="list-item" :data-music-id="item.id" :class="[{ selected: rightClickSelectedIndex == getIndex(item) || selectedIndex == getIndex(item) }, { active: playerInfo.isPlayList && playerInfo.playIndex == getIndex(item) }]"
            @click="handleListItemClick($event, getIndex(item))" @contextmenu="handleListItemRightClick($event, getIndex(item))"
          >
            <div v-lazy-pic="{ item, visible }" :class="$style.cover">
              <div :class="$style.coverFallback">
                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="55%" viewBox="0 0 512 512" space="preserve">
                  <use xlink:href="#icon-musicFile" />
                </svg>
              </div>
              <img
                :src="item.meta.picUrl || undefined" :style="{ opacity: item.meta.picUrl ? 1 : 0 }" loading="eager" :fetchpriority="visible ? 'high' : 'low'" decoding="async"
                :class="$style.coverImg" :aria-label="item.name"
                @error="$event.target.style.display = 'none'"
              >
              <div v-if="playerInfo.isPlayList && playerInfo.playIndex == getIndex(item)" :class="[$style.playingBadge, { [$style.playingBadgePaused]: !isPlay }]" @click.stop="togglePlay()">
                <span v-if="isPlay" :class="$style.equalizer"><i></i><i></i><i></i><i></i></span>
                <svg v-else version="1.1" xmlns="http://www.w3.org/2000/svg" height="45%" viewBox="0 0 1024 1024" space="preserve">
                  <use xlink:href="#icon-play" />
                </svg>
              </div>
            </div>
            <div :class="$style.info">
              <div :class="$style.name">
                <span class="select" :aria-label="item.name">{{ item.name }}</span>
                <span v-if="item.meta._qualitys && (item.meta._qualitys.ape || item.meta._qualitys.flac || item.meta._qualitys.wav || item.meta._qualitys.flac24bit)" class="no-select badge badge-theme-primary">{{ $t('tag__lossless') }}</span>
                <span v-if="isShowSource" class="no-select badge badge-theme-tertiary">{{ item.source }}</span>
              </div>
              <div :class="$style.sub">
                <span class="select" :aria-label="item.singer">{{ item.singer }}</span>
                <span v-if="item.meta.albumName" class="select"> - {{ item.meta.albumName }}</span>
              </div>
            </div>
            <span :class="$style.interval">{{ item.interval || '--/--' }}</span>
            <div :class="$style.buttons">
              <material-list-buttons :index="getIndex(item)" :remove-btn="false" :download-btn="assertApiSupport(item.source)" @btn-click="handleListBtnClick" />
            </div>
          </div>
        </template>
      </base-virtualized-list>
      <base-virtualized-list v-else ref="listRef" :list="displayList" key-name="id" :item-height="listItemHeight" container-class="scroll" content-class="list" @contextmenu.capture="handleListRightClick">
        <template #default="{ item, visible }">
          <div
            class="list-item" :data-music-id="item.id" :class="[{ selected: rightClickSelectedIndex == getIndex(item) || selectedIndex == getIndex(item) }, { active: playerInfo.isPlayList && playerInfo.playIndex == getIndex(item) }]"
            @click="handleListItemClick($event, getIndex(item))" @contextmenu="handleListItemRightClick($event, getIndex(item))"
          >
            <div v-lazy-pic="{ item, visible }" :class="$style.cover">
              <div :class="$style.coverFallback">
                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="55%" viewBox="0 0 512 512" space="preserve">
                  <use xlink:href="#icon-musicFile" />
                </svg>
              </div>
              <img
                :src="item.meta.picUrl || undefined" :style="{ opacity: item.meta.picUrl ? 1 : 0 }" loading="eager" :fetchpriority="visible ? 'high' : 'low'" decoding="async"
                :class="$style.coverImg" :aria-label="item.name"
                @error="$event.target.style.display = 'none'"
              >
              <div v-if="playerInfo.isPlayList && playerInfo.playIndex == getIndex(item)" :class="[$style.playingBadge, { [$style.playingBadgePaused]: !isPlay }]" @click.stop="togglePlay()">
                <span v-if="isPlay" :class="$style.equalizer"><i></i><i></i><i></i><i></i></span>
                <svg v-else version="1.1" xmlns="http://www.w3.org/2000/svg" height="45%" viewBox="0 0 1024 1024" space="preserve">
                  <use xlink:href="#icon-play" />
                </svg>
              </div>
            </div>
            <div :class="$style.info">
              <div :class="$style.name">
                <span class="select" :aria-label="item.name">{{ item.name }}</span>
                <span v-if="item.meta._qualitys && (item.meta._qualitys.ape || item.meta._qualitys.flac || item.meta._qualitys.wav || item.meta._qualitys.flac24bit)" class="no-select badge badge-theme-primary">{{ $t('tag__lossless') }}</span>
                <span v-if="isShowSource" class="no-select badge badge-theme-tertiary">{{ item.source }}</span>
              </div>
              <div :class="$style.sub">
                <span class="select" :aria-label="item.singer">{{ item.singer }}</span>
                <span v-if="item.meta.albumName" class="select"> - {{ item.meta.albumName }}</span>
              </div>
            </div>
            <span :class="$style.interval">{{ item.interval || '--/--' }}</span>
          </div>
        </template>
      </base-virtualized-list>
    </div>
    <div v-show="!displayList.length" :class="$style.noItem">
      <p v-text="$t('no_item')" />
    </div>
    <!-- Luminous Harmonic: 批量操作条（选中后从底部滑出） -->
    <common-batch-action-bar
      :count="selectedList.length"
      @clear="removeAllSelect"
      @action="handleBatchAction"
    />
    <common-list-add-modal
      v-model:show="isShowListAdd" :is-move="isMove" :from-list-id="listId"
      :music-info="selectedAddMusicInfo" :exclude-list-id="excludeListIds" teleport="#view"
    />
    <common-list-add-multiple-modal
      v-model:show="isShowListAddMultiple" :from-list-id="listId"
      :is-move="isMoveMultiple" :music-list="selectedList" :exclude-list-id="excludeListIds" teleport="#view" @confirm="removeAllSelect"
    />
    <common-download-modal v-model:show="isShowDownload" :music-info="selectedDownloadMusicInfo" teleport="#view" :list-id="listId" />
    <common-download-multiple-modal v-model:show="isShowDownloadMultiple" :list="selectedList" teleport="#view" :list-id="listId" @confirm="removeAllSelect" />
    <search-list :list="list" :visible="isShowSearchBar" @action="handleMusicSearchAction" />
    <music-sort-modal v-model:show="isShowMusicSortModal" :music-info="selectedSortMusicInfo" :selected-num="selectedNum" @confirm="sortMusic" />
    <music-toggle-modal v-model:show="isShowMusicToggleModal" :music-info="selectedToggleMusicInfo" @toggle="toggleSource" />
    <base-menu v-model="isShowItemMenu" :menus="menus" :xy="menuLocation" item-name="name" @menu-click="handleMenuClick" />
  </div>
</template>

<script>
/* eslint-disable @typescript-eslint/no-unused-vars -- pug 模板中使用的变量/函数 eslint 无法检测 */
import { computed, ref, watch } from '@common/utils/vueTools'
import { lazyPicDirective } from '@renderer/utils/lazyPic'
import { clipboardWriteText } from '@common/utils/electron'
import { assertApiSupport } from '@renderer/store/utils'
import SearchList from './components/SearchList.vue'
import MusicSortModal from './components/MusicSortModal.vue'
import MusicToggleModal from './components/MusicToggleModal.vue'
import useListInfo from './useListInfo'
import useList from './useList'
import useMenu from './useMenu'
import usePlay from './usePlay'
import useMusicDownload from './useMusicDownload'
import useMusicAdd from './useMusicAdd'
import useSort from './useSort'
import useMusicActions from './useMusicActions'
import useSearch from './useSearch'
import useListScroll from './useListScroll'
import useMusicToggle from './useMusicToggle'
import { appSetting } from '@renderer/store/setting'
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { isPlay } from '@renderer/store/player/state' // eslint-disable-line
import { togglePlay } from '@renderer/core/player/action'
import { addListMusics } from '@renderer/store/list/action'
import { loveList, defaultList, userLists } from '@renderer/store/list/state'
import { sourceNames } from '@renderer/store'
import { useI18n } from '@renderer/plugins/i18n'
import { dialog } from '@renderer/plugins/Dialog'
export default {
  name: 'MusicList',
  directives: {
    // Nearby overscan rows preload their covers; visible rows jump the queue.
    'lazy-pic': lazyPicDirective,
  },
  components: {
    SearchList,
    MusicSortModal,
    MusicToggleModal,
  },
  props: {
    listId: {
      type: String,
      required: true,
    },
  },
  emits: ['show-menu'],
  setup(props, { emit }) {
    const actionButtonsVisible = appSetting['list.actionButtonsVisible']
    const t = useI18n()
    const heroCollapsed = ref(false)
    const handleListViewportScroll = (event) => {
      if (!event.target?.classList?.contains('scroll')) return
      if (event.target.scrollTop > 40) heroCollapsed.value = true
      else if (event.target.scrollTop <= 4) heroCollapsed.value = false
    }
    watch(() => props.listId, () => { heroCollapsed.value = false })
    const currentPlaylist = computed(() => props.listId === defaultList.id ? defaultList : props.listId === loveList.id ? loveList : userLists.find(item => item.id === props.listId))
    const playlistTitle = computed(() => {
      const entry = currentPlaylist.value
      if (!entry) return t('my_list')
      return entry.id === defaultList.id || entry.id === loveList.id ? t(entry.name) : entry.name
    })
    const playlistSource = computed(() => {
      const source = currentPlaylist.value?.source
      return source ? sourceNames.value[source] ?? source : ''
    })

    let scrollIndex = null
    let isAnimation = false
    const handleRestoreScroll = (_scrollIndex, _isAnimation) => {
      scrollIndex = _scrollIndex
      isAnimation = _isAnimation
      if (isAnimation) void restoreScroll(scrollIndex, isAnimation)
      // console.log('handleRestoreScroll', scrollIndex, isAnimation)
    }
    const onLoadedList = () => {
      // console.log('restoreScroll', scrollIndex, isAnimation)
      void restoreScroll(scrollIndex, isAnimation)
    }

    const {
      rightClickSelectedIndex,
      selectedIndex,
      dom_listContent,
      listRef,
      list,
      playerInfo,
      setSelectedIndex,
      isShowSource,
      excludeListIds,
    } = useListInfo({ props, onLoadedList })
    // Luminous Harmonic: isPlay/togglePlay 用文件顶部的模块级导入 (store 全局播放状态)。
    // 之前误从 useListInfo 解构 — 但 useListInfo 并不返回这两个值, 解构结果恒为 undefined:
    // 模板 v-if="isPlay" 恒 false → 播放中也只显示播放三角, @click="togglePlay()" 报错无响应。

    // Luminous Harmonic: 歌单内搜索 (客户端过滤) + 索引映射 —
    // displayList 为过滤后的展示列表; 所有交互索引通过 getIndex 映射回原始列表
    // eslint-disable-next-line @typescript-eslint/no-redeclare -- 模板使用, vue+ts-eslint 组合误报
    const filterKey = ref('')
    // eslint-disable-next-line @typescript-eslint/no-redeclare -- 模板使用, vue+ts-eslint 组合误报
    const displayList = computed(() => {
      const key = filterKey.value.toLowerCase()
      if (!key) return list.value
      return list.value.filter(item =>
        item.name.toLowerCase().includes(key) ||
        item.singer.toLowerCase().includes(key) ||
        (item.meta.albumName || '').toLowerCase().includes(key),
      )
    })
    const indexMap = computed(() => {
      const map = new Map()
      list.value.forEach((item, i) => map.set(item, i))
      return map
    })
    // eslint-disable-next-line @typescript-eslint/no-redeclare, @typescript-eslint/no-unused-vars -- 模板使用, 误报
    const getIndex = item => indexMap.value.get(item) ?? -1
    // eslint-disable-next-line @typescript-eslint/no-redeclare, @typescript-eslint/no-unused-vars -- 模板使用, 误报
    const locatePlaying = () => {
      if (!playerInfo.value.isPlayList) return
      const displayIdx = displayList.value.indexOf(list.value[playerInfo.value.playIndex])
      if (displayIdx < 0) return
      listRef.value?.scrollToIndex(displayIdx, -Math.round(listItemHeight.value * 1.5), true, status => {
        if (status === true) listRef.value?.flashIndex(displayIdx)
      })
    }


    const {
      selectedList,
      listItemHeight,
      handleSelectData,
      removeAllSelect,
    } = useList({ listRef, list })

    const {
      handlePlayMusic,
      handlePlayMusicLater,
      doubleClickPlay,
    } = usePlay({ props, selectedList, list, removeAllSelect })

    const {
      isShowListAdd,
      isMove,
      isShowListAddMultiple,
      isMoveMultiple,
      selectedAddMusicInfo,
      handleShowMusicAddModal,
      handleShowMusicMoveModal,
    } = useMusicAdd({ selectedList, list })

    const {
      isShowDownload,
      isShowDownloadMultiple,
      selectedDownloadMusicInfo,
      handleShowDownloadModal,
    } = useMusicDownload({ selectedList, list })

    // Luminous Harmonic: 批量操作条 — 统一入口
    const handleBatchCollect = async() => {
      if (!selectedList.value.length) return
      const num = selectedList.value.length
      await addListMusics(loveList.id, [...selectedList.value])
      removeAllSelect()
      void dialog(window.i18n.t('batch__collect_done', { num }))
    }
    const handleBatchAction = (id) => {
      if (!selectedList.value.length) return
      switch (id) {
        case 'play-later': handlePlayMusicLater(0, false); break
        case 'add-to': isShowListAddMultiple.value = true; break
        case 'collect': void handleBatchCollect(); break
        case 'download': isShowDownloadMultiple.value = true; break
      }
    }

    const {
      isShowMusicSortModal,
      selectedNum,
      selectedSortMusicInfo,
      handleShowSortModal,
      sortMusic,
    } = useSort({ props, list, selectedList, removeAllSelect })

    const {
      handleShowMusicToggleModal,
      isShowMusicToggleModal,
      selectedToggleMusicInfo,
      toggleSource,
    } = useMusicToggle(props, list)

    const {
      handleSearch,
      handleOpenMusicDetail,
      handleCopyName,
      handleDislikeMusic,
      handleRemoveMusic,
    } = useMusicActions({ props, list, removeAllSelect, selectedList })

    const {
      menus,
      menuLocation,
      isShowItemMenu,
      showMenu,
      menuClick,
    } = useMenu({
      assertApiSupport,
      emit,

      handleShowDownloadModal,
      handlePlayMusic,
      handlePlayMusicLater,
      handleShowMusicToggleModal,
      handleSearch,
      handleShowMusicAddModal,
      handleShowMusicMoveModal,
      handleShowSortModal,
      handleOpenMusicDetail,
      handleCopyName,
      handleDislikeMusic,
      handleRemoveMusic,
    })

    const {
      isShowSearchBar,
      searchList,
      handleMusicSearchAction,
    } = useSearch({
      setSelectedIndex,
      handlePlayMusic,
      listRef,
    })

    const { saveListPosition, restoreScroll } = useListScroll({ props, listRef, list, handleRestoreScroll })


    const handleListItemClick = (event, index) => {
      if (rightClickSelectedIndex.value > -1) return
      handleSelectData(index)
      doubleClickPlay(index)
    }
    const handleListItemRightClick = (event, index) => {
      rightClickSelectedIndex.value = index
      showMenu(event, list.value[index], index)
    }
    const handleMenuClick = (action) => {
      let index = rightClickSelectedIndex.value
      rightClickSelectedIndex.value = -1
      menuClick(action, index)
    }
    const handleListRightClick = (event) => {
      if (!event.target.classList.contains('select')) return
      event.stopImmediatePropagation()
      let classList = dom_listContent.value.classList
      classList.add('copying')
      window.requestAnimationFrame(() => {
        let str = window.getSelection().toString()
        classList.remove('copying')
        str = str.split(/\n\n/).map(s => s.replace(/\n/g, '  ')).join('\n').trim()
        if (!str.length) return
        clipboardWriteText(str)
      })
    }
    const handleListBtnClick = ({ action, index }) => {
      switch (action) {
        case 'download':
          handleShowDownloadModal(index, true)
          break
        case 'play':
          handlePlayMusic(index, true)
          break
        case 'search':
          handleSearch(index)
          break
        case 'listAdd':
          handleShowMusicAddModal(index, true)
          break
      }
    }
    // Luminous Harmonic: 回到顶部 — 统一走虚拟列表暴露的 scrollTo, 不直接操作 DOM scrollTop
    const scrollToTop = () => {
      listRef.value?.scrollTo(0, true)
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- pug 模板使用
    return {
      // Luminous Harmonic: 模块级导入的 store 全局播放状态 (修复恒 undefined 导致的三角恒显/点击无效)
      isPlay,
      togglePlay,

      listItemHeight,
      handleListItemClick,
      selectedList,
      handleListItemRightClick,
      removeAllSelect,
      handleListBtnClick,
      rightClickSelectedIndex,
      selectedIndex,
      dom_listContent,
      listRef,
      excludeListIds,

      menus,
      isShowItemMenu,
      menuLocation,
      handleMenuClick,

      handleListRightClick,
      assertApiSupport,

      isShowListAdd,
      isMove,
      isShowListAddMultiple,
      isMoveMultiple,
      selectedAddMusicInfo,

      // Luminous Harmonic: 批量操作条
      handlePlayMusicLater,
      handleBatchAction,

      isShowMusicSortModal,
      selectedNum,
      selectedSortMusicInfo,
      sortMusic,

      isShowDownload,
      isShowDownloadMultiple,
      selectedDownloadMusicInfo,

      scrollToTop,

      isShowSearchBar,
      searchList,
      handleMusicSearchAction,

      list,
      displayList,
      filterKey,
      getIndex,
      locatePlaying,
      playerInfo,

      saveListPosition,
      isShowSource,
      handleRestoreScroll,

      actionButtonsVisible,
      playlistTitle,
      heroCollapsed,
      handleListViewportScroll,
      playlistSource,

      isShowMusicToggleModal,
      selectedToggleMusicInfo,
      toggleSource,
    }
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.list {
  overflow: hidden;
  height: 100%;
  min-width: 0;
  box-sizing: border-box;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--lx-radius, 12px) * 1.6667);
  background: var(--ui-panel, var(--color-content-background));
  padding: 20px 16px 12px;
  flex: 1 1 0;
  display: flex;
  flex-flow: column nowrap;

  // Luminous Harmonic: Pure-music 风格卡片行 — 覆盖全局玻璃行样式 (行透明, 高亮为胶囊)
  :global(.list-item) {
    background: transparent;
    box-shadow: none;
    border-radius: var(--lx-radius, 12px);
    display: flex;
    flex-flow: row nowrap;
    align-items: center;
    gap: 12px;
    padding: 0 8px;
    height: 100%;
    transition: background-color 280ms cubic-bezier(0.4, 0, 0.2, 1), border-color 280ms cubic-bezier(0.4, 0, 0.2, 1), color 280ms cubic-bezier(0.4, 0, 0.2, 1), transform 280ms cubic-bezier(0.4, 0, 0.2, 1);
    border: 1px solid transparent;

    &:global(.selected) { background: var(--ui-selected); border-color: color-mix(in srgb, var(--color-primary) 22%, transparent); }
    &:hover:not(:global(.active)) {
      background: color-mix(in srgb, var(--color-font) 4%, transparent);
      transform: none;
    }
    // 当前播放行: 主色 8% 胶囊 + 主色 35% 描边 + 歌名主色 (Pure-music AudioTile)
    &:global(.active) {
      background: color-mix(in srgb, var(--color-primary) 8%, transparent);
      border-color: color-mix(in srgb, var(--color-primary) 35%, transparent);
      color: var(--color-primary);

      .label-source { color: var(--color-primary); opacity: .78; }
    }
  }
  :global {
    .label-source {
      color: var(--color-primary);
      padding: 0 0 0 6px;
      font-size: .8em;
      line-height: 1.2;
      opacity: .75;
      display: inline-block;
    }
  }
}

// Luminous Harmonic: 封面缩略图 (44x44 圆角, 含占位/加载失败回退/播放徽章)
.cover {
  position: relative;
  flex: none;
  width: calc(var(--ui-row-height, 56px) - 12px);
  height: calc(var(--ui-row-height, 56px) - 12px);
  border-radius: calc(var(--lx-radius, 12px) * .75);
  overflow: hidden;
  background: color-mix(in srgb, var(--color-font) 8%, transparent);
}
.coverFallback {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-font-label);
  opacity: .65;

  svg { fill: currentColor; }
}
.coverImg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
// Luminous Harmonic: 播放中封面叠加层 — 播放中显示动态律动条, 暂停显示播放三角
.playingBadge {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--color-primary) 45%, transparent);
  color: #fff;
  cursor: pointer;
}
.playingBadgePaused {
  background: color-mix(in srgb, rgba(0, 0, 0, 0.45) 60%, transparent);
}

// 动态律动条 (4 根跳动柱)
.equalizer {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 40%;

  i {
    width: 3px;
    border-radius: 1px;
    background: currentColor;
    animation: eq-bar 0.8s ease-in-out infinite;

    &:nth-child(1) { animation-delay: 0s; height: 50%; }
    &:nth-child(2) { animation-delay: 0.2s; height: 100%; }
    &:nth-child(3) { animation-delay: 0.4s; height: 65%; }
    &:nth-child(4) { animation-delay: 0.1s; height: 80%; }
  }
}

@keyframes eq-bar {
  0%, 100% { transform: scaleY(0.4); }
  50% { transform: scaleY(1); }
}
.info {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
  gap: 4px;
}
.name {
  display: flex;
  align-items: baseline;
  min-width: 0;
  font-size: 15px;
  font-weight: 500;
  line-height: 1.25;
  overflow: hidden;
  white-space: nowrap;

  span:first-child { overflow: hidden; text-overflow: ellipsis; }
}
.sub {
  min-width: 0;
  font-size: 12px;
  line-height: 1.3;
  color: var(--color-font-label);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.interval {
  flex: none;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--color-font-label);
}
.buttons {
  opacity: .28;
  transition: opacity .16s;
  flex: none;
  display: flex;
  align-items: center;
}
.playlistHeader { max-height: 140px; opacity: 1; overflow: hidden; transform: translateY(0); transition: max-height .2s ease, padding .2s ease, opacity .16s ease, transform .2s ease; display: flex; align-items: center; gap: 16px; padding: 0 4px 22px; flex: none; min-width: 0; }
.heroCollapsed .playlistHeader { max-height: 0; padding-bottom: 0; opacity: 0; transform: translateY(-16px); pointer-events: none; }
.playlistMark { flex: none; display: grid; place-items: center; width: 64px; height: 64px; border-radius: calc(var(--lx-radius, 12px) * 1.3333); background: linear-gradient(140deg, var(--ui-selected), var(--ui-hover)); color: var(--color-primary); svg { width: 33px; height: 33px; fill: none; stroke: currentColor; stroke-width: 1.25; } }
.playlistHeading { flex: 1; min-width: 0; p { font-size: 11px; color: var(--ui-muted, var(--color-font-label)); line-height: 1.5; } h2 { font-size: 24px; font-weight: 700; line-height: 1.4; margin: 2px 0 4px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; letter-spacing: -.025em; } }
.playlistCount { font-size: 11px; color: var(--ui-muted, var(--color-font-label)); font-variant-numeric: tabular-nums; }
.playPlaylist { display: inline-flex; align-items: center; gap: 7px; padding: 10px 15px; flex: none; border: 0; border-radius: var(--lx-radius, 12px); color: var(--color-primary-font, #fff); background: var(--color-primary); cursor: pointer; font-size: 12px; svg { width: 16px; height: 16px; fill: currentColor; } &:disabled { opacity: .45; cursor: default; } &:hover:not(:disabled) { filter: brightness(1.08); } }
.list :global(.list-item):hover .buttons, .list :global(.list-item):focus-within .buttons { opacity: 1; }
@media (max-width: 650px) { .list { padding: 16px 8px 8px; } .playlistHeader { gap: 10px; padding-bottom: 16px; } .playlistMark { width: 48px; height: 48px; } .playlistHeading h2 { font-size: 20px; } .playPlaylist { width: 36px; height: 36px; padding: 10px; span { display: none; } } .interval { font-size: 11px; } }
@media (hover: none) { .buttons { opacity: 1; } }
.toolbar {
  position: sticky; top: 0; z-index: 3;
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 4px 10px;
}
.searchBox {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  height: 32px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-content-background) 60%, transparent);
  border: 1px solid color-mix(in srgb, var(--color-font) 12%, transparent);
  transition: border-color 200ms cubic-bezier(0.4, 0, 0.2, 1);

  &:focus-within { border-color: color-mix(in srgb, var(--color-primary) 45%, transparent); }

  svg { flex: none; width: 14px; height: 14px; fill: var(--color-font-label); }

  input {
    flex: 1 1 auto;
    min-width: 0;
    border: none;
    outline: none;
    background: none;
    font-size: 13px;
    color: var(--color-font);

    &::placeholder { color: var(--color-font-label); }
  }
}
.clearBtn {
  flex: none;
  width: 16px;
  height: 16px;
  padding: 2px;
  border: none;
  background: none;
  cursor: pointer;
  color: var(--color-font-label);
  svg { width: 100%; height: 100%; fill: currentColor; }
  &:hover { color: var(--color-primary); }
}
.locateBtn {
  flex: none;
  width: 32px;
  height: 32px;
  border: 1px solid color-mix(in srgb, var(--color-font) 12%, transparent);
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-content-background) 60%, transparent);
  color: var(--color-primary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 200ms cubic-bezier(0.4, 0, 0.2, 1), background-color 200ms cubic-bezier(0.4, 0, 0.2, 1);

  svg { width: 16px; height: 16px; fill: currentColor; }
  &:hover:not(:disabled) { background: color-mix(in srgb, var(--color-primary) 12%, transparent); }
  &:disabled { opacity: .4; cursor: default; }
}
// Luminous Harmonic: 切换歌单快速淡入 (120ms, 不抢眼)
.contentFade {
  animation: content-fade-in 120ms ease-out;
}
@keyframes content-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
.content {
  min-height: 0;
  font-size: 14px;
  display: flex;
  flex-flow: column nowrap;
  flex: auto;
}

.noItem {
  position: relative;
  height: 100%;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
  align-items: center;

  p {
    font-size: 24px;
    color: var(--color-font-label);
  }
}

@media (prefers-reduced-motion: reduce) { .playlistHeader { transition: none; } }
</style>
