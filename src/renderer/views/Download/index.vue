<template>
  <div :class="[$style.download, { [$style.compact]: appSetting['common.uiDensity'] === 'compact' }]" :style="layoutStyles">
    <header :class="$style.pageHeader">
      <div>
        <h1>{{ $t('download') }}</h1>
        <p>{{ $t('download__all') }} <span :class="$style.totalCount">{{ listAll.length }}</span></p>
      </div>
      <div v-if="selectedList.length" :class="$style.selectionSummary" role="status">{{ $t('batch__selected', { num: selectedList.length }) }}</div>
    </header>
    <nav :class="$style.filters" :aria-label="$t('download__status')">
      <button
        v-for="tab in tabs" :key="tab.id" type="button"
        :class="[$style.filter, { [$style.filterActive]: activeTab === tab.id }]"
        :aria-pressed="activeTab === tab.id" @click="activeTab = tab.id"
      >
        <span>{{ tab.label }}</span><span :class="$style.filterCount">{{ tab.count }}</span>
      </button>
    </nav>
    <div v-if="selectedList.length" :class="$style.batchToolbar" role="toolbar" :aria-label="$t('batch__toolbar')">
      <button type="button" :disabled="!canStartSelection" @click="startSelection">{{ $t('list__start') }}</button>
      <button type="button" :disabled="!canPauseSelection" @click="pauseSelection">{{ $t('list__pause') }}</button>
      <button type="button" @click="removeSelection">{{ $t('list__remove') }}</button>
      <button type="button" :class="$style.clearSelection" @click="removeAllSelect">{{ $t('batch__clear') }}</button>
    </div>
    <div :class="$style.content">
      <div v-if="list.length" ref="dom_listContent" :class="$style.content">
        <base-virtualized-list
          ref="listRef" v-slot="{ item, index, visible }" :list="list" key-name="id" :item-height="listItemHeight"
          container-class="scroll" :content-class="$style.taskList"
        >
          <div :class="$style.rowSlot">
            <article
              :class="[$style.taskCard, { [$style.playing]: playTaskId === item.id, [$style.selected]: selectedList.includes(item), [$style.contextSelected]: rightClickSelectedIndex === index, [$style.failed]: item.status === downloadStatus.ERROR }]"
              :aria-label="getName(item)" :data-selected="selectedList.includes(item)"
              @click="handleListItemClick($event, index)" @contextmenu.prevent="handleListItemRightClick($event, index)"
            >
              <div :class="$style.cover">
                <div :class="$style.coverFallback"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3Zm12-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z" /></svg></div>
                <img
                  v-if="item.metadata.musicInfo.meta.picUrl" :key="item.metadata.musicInfo.meta.picUrl" :src="item.metadata.musicInfo.meta.picUrl"
                  :loading="visible ? 'eager' : 'lazy'" decoding="async" :class="$style.coverImg" alt=""
                  @error="$event.target.style.visibility = 'hidden'"
                >
                <button
                  type="button" :class="[$style.selectTask, { [$style.selectTaskActive]: selectedList.includes(item) }]"
                  :aria-label="$t('batch__selected', { num: selectedList.includes(item) ? 1 : 0 }) + ' · ' + getName(item)"
                  :aria-pressed="selectedList.includes(item)" @click.stop="handleToggleSelectData(index)"
                ><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></button>
              </div>
              <div :class="$style.info">
                <div :class="$style.nameRow">
                  <strong :class="$style.name" :title="getName(item)">{{ item.metadata.musicInfo.name || getName(item) }}</strong>
                  <span v-if="getTypeName(item.metadata.quality)" :class="$style.qualityTag">{{ getTypeName(item.metadata.quality) }}</span>
                </div>
                <div :class="$style.metaRow">
                  <span :class="$style.artist" :title="item.metadata.musicInfo.singer">{{ item.metadata.musicInfo.singer || '—' }}</span>
                  <span :class="$style.statusBadge" :title="item.statusText"><i aria-hidden="true"></i>{{ getStatusLabel(item) }}</span>
                </div>
                <div v-if="item.status === downloadStatus.ERROR" :class="$style.errorLine" :title="item.statusText">{{ item.statusText || $t('download___status_error') }}</div>
                <div v-else-if="!item.isComplate && item.status !== downloadStatus.COMPLETED" :class="$style.progressLine">
                  <div :class="$style.progressTrack" role="progressbar" :aria-label="$t('download__progress')" :aria-valuenow="getProgress(item)" aria-valuemin="0" aria-valuemax="100">
                    <div :class="$style.progressFill" :style="{ width: getProgress(item) + '%' }" />
                  </div>
                  <span :class="$style.progressText">{{ getProgress(item) }}%<span v-if="item.status === downloadStatus.RUN && item.speed"> · {{ item.speed }}/s</span></span>
                </div>
              </div>
              <div :class="$style.actions">
                <button
                  type="button" :class="$style.primaryAction" :title="$t(getPrimaryLabel(item))" :aria-label="$t(getPrimaryLabel(item))"
                  @click.stop="handlePrimaryAction(index)"
                >
                  <svg v-if="item.isComplate || item.status === downloadStatus.COMPLETED" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 11 7-11 7Z" /></svg>
                  <svg v-else-if="item.status === downloadStatus.RUN || item.status === downloadStatus.WAITING" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7Zm6 0h4v14h-4Z" /></svg>
                  <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 11 7-11 7Z" /></svg>
                  <span>{{ $t(getPrimaryLabel(item)) }}</span>
                </button>
                <button
                  type="button" :class="$style.moreAction" :title="$t('ui_more_actions')" :aria-label="$t('ui_more_actions') + ' · ' + getName(item)"
                  :aria-expanded="isShowItemMenu && rightClickSelectedIndex === index" aria-haspopup="menu"
                  @click.stop="handleListItemRightClick($event, index)"
                ><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg></button>
              </div>
            </article>
          </div>
        </base-virtualized-list>
      </div>
      <div v-else :class="$style.noItem" role="status">
        <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 7v23m-9-9 9 9 9-9M10 32v8h28v-8" /></svg>
        <h2>{{ tabs.find(tab => tab.id === activeTab)?.label }}</h2>
        <p>{{ $t('no_item') }}</p>
      </div>
      <base-menu v-model="isShowItemMenu" :menus="menus" :xy="menuLocation" item-name="name" @menu-click="handleMenuClick" />
    </div>
    <common-list-add-modal v-model:show="isShowListAdd" :music-info="selectedAddMusicInfo" teleport="#view" />
    <common-list-add-multiple-modal v-model:show="isShowListAddMultiple" :music-list="selectedList" teleport="#view" @confirm="removeAllSelect" />
  </div>
</template>

<script>
import { ref, computed, watch } from '@common/utils/vueTools'
import useListInfo from './useListInfo'
import useList from './useList'
import useTab from './useTab'
import useMenu from './useMenu'
import usePlay from './usePlay'
import useTaskActions from './useTaskActions'
import useMusicAdd from './useMusicAdd'
import { downloadStatus } from '@renderer/store/download/state'
import { appSetting } from '@renderer/store/setting'
import { formatMusicName } from '@renderer/utils'

export default {
  name: 'Download',
  setup() {
    const listRef = ref()
    const activeTab = ref('all')
    const { rightClickSelectedIndex, dom_listContent, listAll, list, playTaskId } = useListInfo(activeTab)
    const { tabs } = useTab(listAll, activeTab)
    const { selectedList, listItemHeight, rowScale, removeAllSelect, handleSelectData, handleToggleSelectData } = useList({ listRef, list, listAll })
    const { handlePlayMusic, handlePlayMusicLater } = usePlay({ selectedList, list, listAll, removeAllSelect })
    const { handleSearch, handleOpenMusicDetail, handleStartTask, handlePauseTask, handleRemoveTask, handleOpenFile } = useTaskActions({ list, removeAllSelect, selectedList })
    const { isShowListAdd, isShowListAddMultiple, selectedAddMusicInfo, handleShowMusicAddModal } = useMusicAdd({ selectedList, list })
    const { menus, menuLocation, isShowItemMenu, showMenu, menuClick } = useMenu({
      handleStartTask,
      handlePauseTask,
      handleRemoveTask,
      handleOpenFile,
      handlePlayMusic,
      handlePlayMusicLater,
      handleShowMusicAddModal,
      handleSearch,
      handleOpenMusicDetail,
    })

    const layoutStyles = computed(() => ({
      '--download-scale': String(rowScale.value),
      '--download-cover': `${48 * rowScale.value}px`,
      '--download-row-gap': `${8 * rowScale.value}px`,
    }))
    const canStartSelection = computed(() => selectedList.value.some(item => !item.isComplate && item.status !== downloadStatus.COMPLETED && item.status !== downloadStatus.RUN && item.status !== downloadStatus.WAITING))
    const canPauseSelection = computed(() => selectedList.value.some(item => item.status === downloadStatus.RUN || item.status === downloadStatus.WAITING))
    const firstSelectedIndex = () => list.value.indexOf(selectedList.value[0])
    const startSelection = () => { const index = firstSelectedIndex(); if (index >= 0) void handleStartTask(index) }
    const pauseSelection = () => { const index = firstSelectedIndex(); if (index >= 0) void handlePauseTask(index) }
    const removeSelection = () => { const index = firstSelectedIndex(); if (index >= 0) void handleRemoveTask(index) }

    let clickTime = 0
    let clickIndex = -1
    const handlePrimaryAction = index => {
      const task = list.value[index]
      if (!task) return
      if (task.isComplate || task.status === downloadStatus.COMPLETED) handlePlayMusic(index, true)
      else if (task.status === downloadStatus.RUN || task.status === downloadStatus.WAITING) void handlePauseTask(index, true)
      else void handleStartTask(index, true)
    }
    const doubleClickPlay = index => {
      const now = window.performance.now()
      if (now - clickTime > 400 || clickIndex !== index) {
        clickTime = now
        clickIndex = index
        return
      }
      handlePrimaryAction(index)
      clickTime = 0
      clickIndex = -1
    }
    const handleListItemClick = (event, index) => {
      if (rightClickSelectedIndex.value > -1) return
      handleSelectData(index)
      // Shift/Ctrl clicks are selection gestures, never a double-click action.
      if (!event.shiftKey && !event.ctrlKey && !event.metaKey) doubleClickPlay(index)
      else { clickTime = 0; clickIndex = -1 }
    }
    const handleListItemRightClick = (event, index) => {
      const task = list.value[index]
      if (!task) return
      rightClickSelectedIndex.value = index
      const rect = event.currentTarget?.getBoundingClientRect()
      const location = event.pageX === 0 && event.pageY === 0 && rect
        ? { pageX: rect.right + window.scrollX, pageY: rect.bottom + window.scrollY }
        : event
      showMenu(location, task, index)
    }
    const handleMenuClick = action => {
      const index = rightClickSelectedIndex.value
      rightClickSelectedIndex.value = -1
      if (index < 0 || !list.value[index]) return
      menuClick(action, index)
    }
    watch(activeTab, () => {
      isShowItemMenu.value = false
      rightClickSelectedIndex.value = -1
      removeAllSelect()
      clickTime = 0
      clickIndex = -1
    })

    const getName = downloadInfo => formatMusicName(appSetting['download.fileName'], downloadInfo.metadata.musicInfo.name, downloadInfo.metadata.musicInfo.singer)
    const getTypeName = quality => quality === 'flac24bit' ? 'FLAC Hires' : quality?.toUpperCase()
    const getProgress = item => Math.min(100, Math.max(0, parseFloat(item.progress) || 0))
    const getStatusLabel = item => {
      const keys = {
        [downloadStatus.RUN]: 'download___status_running',
        [downloadStatus.WAITING]: 'download___status_waiting',
        [downloadStatus.PAUSE]: 'download___status_paused',
        [downloadStatus.ERROR]: 'download___status_error',
        [downloadStatus.COMPLETED]: 'download___status_completed',
      }
      return window.i18n.t(keys[item.status] || 'download___status_waiting')
    }
    const getPrimaryLabel = item => item.isComplate || item.status === downloadStatus.COMPLETED
      ? 'list__play'
      : item.status === downloadStatus.RUN || item.status === downloadStatus.WAITING ? 'list__pause' : 'list__start'

    return {
      appSetting,
      listRef,
      list,
      listAll,
      downloadStatus,
      rightClickSelectedIndex,
      dom_listContent,
      tabs,
      activeTab,
      selectedList,
      listItemHeight,
      layoutStyles,
      canStartSelection,
      canPauseSelection,
      startSelection,
      pauseSelection,
      removeSelection,
      playTaskId,
      isShowListAdd,
      isShowListAddMultiple,
      selectedAddMusicInfo,
      removeAllSelect,
      menus,
      menuLocation,
      isShowItemMenu,
      handleListItemClick,
      handleListItemRightClick,
      handleToggleSelectData,
      handleMenuClick,
      handlePrimaryAction,
      getName,
      getTypeName,
      getProgress,
      getStatusLabel,
      getPrimaryLabel,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.download {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: var(--ui-space, 24px);
  overflow: hidden;
  box-sizing: border-box;
  color: var(--ui-text, var(--color-font));
}
.pageHeader {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
  gap: 16px;
  margin-bottom: 20px;
  h1 { font-size: 26px; font-weight: 700; line-height: 1.3; letter-spacing: -.025em; }
  p { margin-top: 6px; color: var(--ui-muted, var(--color-font-label)); font-size: 12px; }
}
.totalCount { margin-left: 6px; font-variant-numeric: tabular-nums; }
.selectionSummary { color: var(--color-primary); font-size: 12px; }
.filters {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  padding: 5px;
  margin-bottom: 18px;
  overflow-x: auto;
  border: 1px solid var(--ui-border, var(--glass-stroke));
  border-radius: 16px;
  background: var(--ui-panel, var(--glass-card));
}
.filter {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 11px;
  background: transparent;
  color: var(--ui-muted, var(--color-font-label));
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color .16s ease, color .16s ease;
  &:hover { color: var(--color-primary); background: var(--ui-hover); }
}
.filterActive { color: var(--color-primary); background: var(--ui-selected, var(--color-primary-background-active)); font-weight: 600; }
.filterCount { min-width: 18px; padding: 1px 4px; border-radius: 6px; background: var(--ui-hover); font-size: 10px; font-variant-numeric: tabular-nums; }
.batchToolbar {
  display: flex;
  flex: none;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 10px;
  margin-bottom: 12px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 24%, transparent);
  border-radius: 14px;
  background: var(--ui-selected);
  button { min-height: 30px; padding: 0 10px; border: 0; border-radius: 8px; background: transparent; color: var(--color-primary); font: inherit; font-size: 12px; cursor: pointer; }
  button:hover:not(:disabled) { background: var(--ui-hover); }
  button:disabled { opacity: .4; cursor: default; }
  .clearSelection { margin-left: auto; color: var(--ui-muted); }
}
.content { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; min-width: 0; }
.taskList { width: 100%; }
// VirtualizedList owns the full 84/68-scaled slot; padding is included, not added
// outside that height. This keeps every offset and scrollToIndex exact.
// Capital-Px lengths below bypass pxtorem: rowScale already applies the actual
// root/fullscreen font size, so converting them to rem would scale them twice.
.rowSlot { height: 100%; padding: 0 2px var(--download-row-gap); box-sizing: border-box; }
.taskCard {
  display: grid;
  grid-template-columns: var(--download-cover) minmax(0, 1fr) auto;
  align-items: center;
  gap: calc(14Px * var(--download-scale));
  height: 100%;
  padding: calc(10Px * var(--download-scale)) calc(14Px * var(--download-scale));
  box-sizing: border-box;
  border: 1px solid var(--ui-border, var(--glass-stroke));
  border-radius: 16px;
  background: var(--ui-panel, var(--glass-card));
  transition: border-color .18s ease, background-color .18s ease;
  &:hover { border-color: color-mix(in srgb, var(--color-primary) 30%, var(--ui-border)); background: color-mix(in srgb, var(--ui-surface, var(--color-content-background)) 92%, var(--color-primary) 8%); }
}
.selected, .contextSelected { border-color: color-mix(in srgb, var(--color-primary) 60%, transparent); background: var(--ui-selected); }
.playing { box-shadow: inset 3px 0 0 var(--color-primary); }
.cover { position: relative; width: var(--download-cover); height: var(--download-cover); overflow: hidden; border-radius: 11px; background: var(--ui-hover); }
.coverFallback { position: absolute; inset: 0; display: grid; place-items: center; color: var(--ui-muted); svg { width: 48%; height: 48%; fill: none; stroke: currentColor; stroke-width: 1.6; } }
.coverImg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.selectTask {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  padding: 12%;
  border: 0;
  background: rgb(0 0 0 / .38);
  color: #fff;
  cursor: pointer;
  opacity: 0;
  transition: opacity .16s ease;
  svg { width: 65%; height: 65%; fill: none; stroke: currentColor; stroke-width: 2.4; }
  .taskCard:hover &, &:focus-visible { opacity: 1; }
}
.selectTaskActive { opacity: 1; background: color-mix(in srgb, var(--color-primary) 86%, black); }
.info { min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: calc(3Px * var(--download-scale)); }
.nameRow { display: flex; align-items: center; gap: 8px; min-width: 0; }
.name { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: calc(14Px * var(--download-scale)); font-weight: 600; line-height: 1.25; }
.qualityTag { flex: none; padding: 1px 5px; border: 1px solid var(--ui-border); border-radius: 5px; color: var(--ui-muted); font-size: calc(9Px * var(--download-scale)); line-height: 1.2; }
.metaRow { display: flex; align-items: center; gap: 12px; min-width: 0; font-size: calc(11Px * var(--download-scale)); line-height: 1.2; color: var(--ui-muted); }
.artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.statusBadge { display: inline-flex; align-items: center; flex: none; gap: 5px; i { width: 4px; height: 4px; border-radius: 50%; background: currentColor; } }
.failed .statusBadge, .errorLine { color: var(--color-error, #c05e58); }
.progressLine { display: flex; align-items: center; gap: 10px; min-width: 0; }
.progressTrack { flex: 1; min-width: 40px; max-width: 360px; height: calc(3Px * var(--download-scale)); overflow: hidden; border-radius: 20px; background: var(--ui-hover); }
.progressFill { height: 100%; border-radius: inherit; background: var(--color-primary); transition: width .3s ease; }
.progressText { flex: none; color: var(--ui-muted); font-size: calc(10Px * var(--download-scale)); line-height: 1.2; font-variant-numeric: tabular-nums; white-space: nowrap; }
.errorLine { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: calc(10Px * var(--download-scale)); line-height: 1.2; }
.actions { display: flex; align-items: center; gap: 6px; }
.primaryAction, .moreAction {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  gap: 7px;
  height: calc(32Px * var(--download-scale));
  padding: 0 calc(11Px * var(--download-scale));
  border: 0;
  border-radius: 10px;
  background: var(--ui-selected);
  color: var(--color-primary);
  font: inherit;
  font-size: calc(11Px * var(--download-scale));
  cursor: pointer;
  transition: transform .16s ease, background-color .16s ease;
  svg { width: calc(14Px * var(--download-scale)); height: calc(14Px * var(--download-scale)); fill: currentColor; }
  &:hover { transform: scale(1.06); background: color-mix(in srgb, var(--color-primary) 18%, var(--ui-surface)); }
  &:active { transform: scale(.96); }
}
.moreAction { width: calc(30Px * var(--download-scale)); padding: 0; color: var(--ui-muted); background: transparent; }
.compact {
  .taskCard { padding-top: calc(5Px * var(--download-scale)); padding-bottom: calc(5Px * var(--download-scale)); border-radius: 14px; }
  .info { gap: calc(2Px * var(--download-scale)); }
  .name { font-size: calc(13Px * var(--download-scale)); }
  .metaRow { font-size: calc(10Px * var(--download-scale)); }
  .errorLine, .progressText { font-size: calc(9Px * var(--download-scale)); }
}
.noItem {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 0;
  gap: 10px;
  color: var(--ui-muted, var(--color-font-label));
  svg { width: 48px; height: 48px; margin-bottom: 4px; stroke: currentColor; fill: none; stroke-width: 1.6; opacity: .5; }
  h2 { font-size: 16px; font-weight: 600; }
  p { font-size: 12px; opacity: .8; }
}
@media (max-width: 900px) {
  .taskCard { gap: calc(10Px * var(--download-scale)); padding-right: calc(8Px * var(--download-scale)); }
  .primaryAction { width: calc(32Px * var(--download-scale)); padding: 0; span { display: none; } }
  .statusBadge { max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}
@media (prefers-reduced-motion: reduce) {
  .taskCard, .progressFill, .primaryAction, .moreAction, .filter, .selectTask { transition: none; }
}
</style>
