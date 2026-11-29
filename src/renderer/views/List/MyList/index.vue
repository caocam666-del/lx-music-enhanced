<template>
  <div ref="dom_lists" :class="$style.lists">
    <div :class="$style.listHeader">
      <h2 :class="$style.listsTitle">{{ $t('my_list') }}</h2>
      <div :class="$style.headerBtns" data-playlist-header-actions>
        <button :class="$style.listsAdd" :aria-label="$t('lists__new_list_btn')" @click="isShowNewList = true">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="70%" viewBox="0 0 24 24" space="preserve">
            <use xlink:href="#icon-list-add" />
          </svg>
        </button>

        <button :class="$style.listsAdd" :aria-label="$t('list_update_modal__title')" @click="isShowListUpdateModal = true">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" style="transform: rotate(45deg);" height="70%" viewBox="0 0 24 24" space="preserve">
            <use xlink:href="#icon-refresh" />
          </svg>
        </button>
      </div>
    </div>
    <!-- Luminous Harmonic: 平台歌单导入按钮行 — 网易云 / 汽水 / 酷狗 / QQ -->
    <details :class="$style.importGroup"><summary>{{ $t('lists__import') }}<span aria-hidden="true">＋</span></summary><div :class="$style.platformRow">
      <button :class="$style.platformBtn" :aria-label="$t('netease__import')" :title="$t('netease__import')" @click="isShowNeteaseImportModal = true">
        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" height="70%" width="24" viewBox="0 0 24 24" space="preserve">
          <path fill="currentColor" d="M7.3 19.5a5.3 5.3 0 0 1-.2-10.6A6.3 6.3 0 0 1 19 10.7a4.5 4.5 0 0 1-.5 8.8H7.3Zm0-8.6a3.3 3.3 0 1 0 0 6.6h11.2a2.5 2.5 0 1 0-.3-5 1 1 0 0 1-1-.9 4.3 4.3 0 0 0-8.3-1.1 1 1 0 0 1-1 .6h-.6Z" />
        </svg>
        <span>{{ sourceLabels.wy }}</span>
      </button>
      <button :class="$style.platformBtn" :aria-label="$t('qishui__import')" :title="$t('qishui__import')" @click="isShowQishuiImportModal = true">
        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" height="70%" width="24" viewBox="0 0 24 24" space="preserve">
          <path fill="currentColor" d="M9 3v11.1a3.5 3.5 0 1 0 2 3.15V7.2l8-1.7v5.9a3.5 3.5 0 1 0 2 3.15V2L9 4.1V3Zm2 4.1 8-1.7v2.05l-8 1.7V7.1ZM5.5 3.5 7 3.2v2.05L5.5 5.5a1.75 1.75 0 1 0 0 3.5H7v2H5.5a3.75 3.75 0 1 1 0-7.5Z" />
        </svg>
        <span>{{ sourceLabels.qishui }}</span>
      </button>
      <button :class="[$style.platformBtn, $style.kugouAdd]" :aria-label="$t('kugou__import')" :title="$t('kugou__import')" @click="isShowKugouImportModal = true">
        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" height="70%" width="24" viewBox="0 0 24 24" space="preserve">
          <path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2.4a7.6 7.6 0 1 1 0 15.2 7.6 7.6 0 0 1 0-15.2Zm-1.6 3.1v8.2l6.3-4.1-6.3-4.1Z" />
        </svg>
        <span>{{ sourceLabels.kg }}</span>
      </button>
      <button :class="[$style.platformBtn, $style.qqAdd]" :aria-label="$t('qq__import')" :title="$t('qq__import')" @click="isShowQQImportModal = true">
        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" height="70%" width="24" viewBox="0 0 24 24" space="preserve">
          <path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 2.4 1.2 4.5 3 5.8-.4 1.1-1.1 2.6-2.2 3.6-.3.3-.1.8.3.8 1.5-.1 3-.7 4-1.5.6.1 1.2.2 1.9.2a7 7 0 0 0 0-14Zm-2.5 6.2a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Zm5 0a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z" />
        </svg>
        <span>{{ sourceLabels.tx }}</span>
      </button>
    </div></details>
    <ul ref="dom_lists_list" class="scroll" role="listbox" :class="[$style.listsContent, { [$style.sortable]: isModDown }]" :aria-label="$t('my_list')" @keydown="handleListKeydown">
      <li class="default-list" :class="$style.sectionHeading" role="presentation">{{ $t('ui_system_playlists') }}</li>
    <li
      class="default-list" :data-list-id="defaultList.id" role="option" tabindex="0" :class="[$style.listsItem, {[$style.active]: defaultList.id == listId}, {[$style.clicked]: rightClickItemIndex == -2}, {[$style.fetching]: fetchingListStatus[defaultList.id]}]"
        :aria-label="$t(defaultList.name)" :aria-selected="defaultList.id == listId"
        @contextmenu="handleListsItemRigthClick($event, -2)" @click="handleListToggle(defaultList.id)"
      >
        <!-- <div v-if="defaultList.id == listId" :class="$style.activeIcon">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="40%" viewBox="0 0 451.846 451.847" space="preserve">
            <use xlink:href="#icon-right" />
          </svg>
        </div> -->
        <span :class="$style.listsLabel">
          <svg-icon name="music" :class="$style.activeIcon" />
          {{ $t(defaultList.name) }}
        </span>
      </li>
      <li
        class="default-list" :data-list-id="loveList.id" role="option" tabindex="0" :class="[$style.listsItem, {[$style.active]: loveList.id == listId}, {[$style.clicked]: rightClickItemIndex == -1}, {[$style.fetching]: fetchingListStatus[loveList.id]}]"
        :aria-label="$t(loveList.name)" :aria-selected="loveList.id == listId"
        @contextmenu="handleListsItemRigthClick($event, -1)" @click="handleListToggle(loveList.id)"
      >
        <span :class="$style.listsLabel">
          <svg viewBox="0 0 24 24" :class="$style.activeIcon" aria-hidden="true"><path d="M12 20 3.9 12a5.1 5.1 0 0 1 7.2-7.2l.9.9.9-.9a5.1 5.1 0 0 1 7.2 7.2Z" /></svg>
          {{ $t(loveList.name) }}
        </span>
      </li>
      <li class="default-list" :class="$style.sectionHeading" role="presentation">{{ $t('ui_user_playlists') }}</li>
      <li
        v-for="entry in userListEntries" :key="entry.item.id" class="user-list" role="option" tabindex="0"
        :class="[$style.listsItem, {[$style.active]: entry.item.id == listId}, {[$style.clicked]: rightClickItemIndex == entry.index}, {[$style.fetching]: fetchingListStatus[entry.item.id]}]"
        :data-index="entry.index" :data-list-id="entry.item.id" :aria-label="entry.item.name" :aria-selected="entry.item.id == listId" @contextmenu="handleListsItemRigthClick($event, entry.index)"
      >
        <span :class="$style.listsLabel" @click="handleListToggle(entry.item.id)">
          <svg viewBox="0 0 24 24" :class="$style.activeIcon" aria-hidden="true"><path d="M4 4h16v16H4Zm2 2v12h12V6Zm6 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z" /></svg>
          <span :class="$style.listName">{{ entry.item.name }}</span>
          <span v-if="sourceLabels[entry.item.source]" :class="$style.sourceLabel">{{ sourceLabels[entry.item.source] }}</span>
        </span>
        <base-input
          :class="$style.listsInput" type="text" :value="entry.item.name"
          :placeholder="entry.item.name" @keyup.enter="handleSaveListName(entry.index, $event)" @blur="handleSaveListName(entry.index, $event)"
        />
      </li>
      <transition enter-active-class="animated-fast slideInLeft" leave-active-class="animated-fast fadeOut" @after-leave="isNewListLeave = false" @after-enter="$refs.dom_listsNewInput.focus()">
        <li v-if="isShowNewList" :class="[$style.listsItem, $style.listsNew, {[$style.newLeave]: isNewListLeave}]">
          <base-input
            ref="dom_listsNewInput" :class="$style.listsInput" type="text" :placeholder="$t('lists__new_list_input')"
            @keyup.enter="handleCreateList" @blur="handleCreateList"
          />
        </li>
      </transition>
    </ul>
    <base-menu v-model="isShowMenu" :menus="menus" :xy="menuLocation" item-name="name" @menu-click="handleMenuClick" />
    <DuplicateMusicModal v-model:visible="isShowDuplicateMusicModal" :list-info="duplicateListInfo" />
    <ListSortModal v-model:visible="isShowListSortModal" :list-info="sortListInfo" />
    <ListUpdateModal v-model:visible="isShowListUpdateModal" />
    <NetEaseImportModal v-model="isShowNeteaseImportModal" />
    <QishuiImportModal v-model="isShowQishuiImportModal" />
    <KugouImportModal v-model="isShowKugouImportModal" />
    <QQImportModal v-model="isShowQQImportModal" />
  </div>
</template>

<script>
import { openUrl } from '@common/utils/electron'

import musicSdk from '@renderer/utils/musicSdk'
import DuplicateMusicModal from './components/DuplicateMusicModal.vue'
import ListSortModal from './components/ListSortModal.vue'
import ListUpdateModal from './components/ListUpdateModal.vue'
import NetEaseImportModal from './components/NetEaseImportModal.vue'
import QishuiImportModal from './components/QishuiImportModal.vue'
import KugouImportModal from './components/KugouImportModal.vue'
import QQImportModal from './components/QQImportModal.vue'

import { defaultList, loveList, userLists, fetchingListStatus } from '@renderer/store/list/state'
import { removeUserList } from '@renderer/store/list/action'

import { ref, watch, computed } from '@common/utils/vueTools'
import { useRouter } from '@common/utils/vueRouter'
import { LIST_IDS } from '@common/constants'


import { dialog } from '@renderer/plugins/Dialog'

import { saveListPrevSelectId } from '@renderer/utils/data'

import { useI18n } from '@renderer/plugins/i18n'


import useShare from './useShare'
import useMenu from './useMenu'
import useListUpdate from './useListUpdate'
import useSort from './useSort'
import useDarg from './useDarg'
import useEditList from './useEditList'
import useListScroll from './useListScroll'
import useDuplicate from './useDuplicate'

export default {
  name: 'MyLists',
  components: {
    DuplicateMusicModal,
    ListSortModal,
    ListUpdateModal,
    NetEaseImportModal,
    QishuiImportModal,
    KugouImportModal,
    QQImportModal,
  },
  props: {
    listId: {
      type: String,
      required: true,
    },
  },
  emits: ['show-menu', 'select-list'],
  setup(props, { emit }) {
    const router = useRouter()
    const t = useI18n()

    const dom_lists_list = ref(null)
    const rightClickItemIndex = ref(-10)
    const userListEntries = computed(() => userLists.map((item, index) => ({ item, index })))

    const { handleImportList, handleExportList } = useShare()
    const { isShowListUpdateModal, handleUpdateSourceList } = useListUpdate()
    const { isShowListSortModal, sortListInfo, handleSortList } = useSort()
    const { isShowDuplicateMusicModal, duplicateListInfo, handleDuplicateList } = useDuplicate()
    const isShowNeteaseImportModal = ref(false)
    const isShowQishuiImportModal = ref(false)
    const isShowKugouImportModal = ref(false)
    const isShowQQImportModal = ref(false)
    const { handleRename, handleSaveListName, isShowNewList, isNewListLeave, handleCreateList, editIndex } = useEditList({ dom_lists_list })
    useListScroll({ dom_lists_list })

    const handleOpenSourceDetailPage = async(listInfo) => {
      const { source, sourceListId } = listInfo
      if (!sourceListId) return
      let url
      if (/board__/.test(sourceListId)) {
        const id = sourceListId.replace(/board__/, '')
        url = musicSdk[source].leaderboard.getDetailPageUrl(id)
      } else if (musicSdk[source]?.songList?.getDetailPageUrl) {
        url = await musicSdk[source].songList.getDetailPageUrl(sourceListId)
      }
      if (!url) return
      void openUrl(url)
    }

    const handleRemove = (listInfo) => {
      void dialog.confirm({
        message: t('lists__remove_tip', { name: listInfo.name }),
        confirmButtonText: t('lists__remove_tip_button'),
      }).then(isRemove => {
        if (!isRemove) return
        void removeUserList([listInfo.id])
        if (props.listId == listInfo.id) {
          handleListToggle(LIST_IDS.DEFAULT)
        }
      })
    }

    const {
      menus,
      menuLocation,
      isShowMenu,
      showMenu,
      menuClick,
    } = useMenu({
      emit,

      handleImportList,
      handleExportList,
      handleUpdateSourceList,
      handleOpenSourceDetailPage,
      handleSortList,
      handleDuplicateList,
      handleRename,
      handleRemove,
    })

    const handleListsItemRigthClick = (event, index) => {
      rightClickItemIndex.value = index
      showMenu(event, index)
    }

    const handleListToggle = (id) => {
      emit('select-list')
      if (id == props.listId) return
      router.replace({
        path: '/list',
        query: { id },
      }).catch(_ => _)
    }

    const handleListKeydown = (event) => {
      const target = event.target
      const tag = (target?.tagName || '').toLowerCase()
      if (['input', 'textarea', 'select'].includes(tag) || target?.isContentEditable) return
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key)) return
      const options = [...(dom_lists_list.value?.querySelectorAll('[role="option"][data-list-id]') ?? [])]
      if (!options.length) return
      const current = options.indexOf(event.target.closest('[role="option"]'))
      if (event.key === 'Enter' || event.key === ' ') {
        if (current < 0) return
        event.preventDefault()
        handleListToggle(options[current].dataset.listId)
        return
      }
      event.preventDefault()
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
        : event.key === 'ArrowDown' ? Math.min(options.length - 1, current + 1)
          : Math.max(0, current - 1)
      options[next]?.focus()
    }

    const handleMenuClick = (action) => {
      if (rightClickItemIndex.value < -2) return
      let index = rightClickItemIndex.value
      rightClickItemIndex.value = -10
      menuClick(action, index)
    }

    const { isModDown } = useDarg({ dom_lists_list, handleMenuClick, handleSaveListName, canDrag: () => !isShowNewList.value && editIndex.value < 0 })


    watch(() => props.listId, (listId) => {
      saveListPrevSelectId(listId)
    })

    watch(() => userLists, (lists) => {
      if ([defaultList.id, loveList.id].includes(props.listId) || lists.some(l => l.id == props.listId)) return
      void router.replace({
        path: '/list',
        query: {
          id: defaultList.id,
        },
      })
    })

    // Luminous Harmonic: 平台标识文案 (与列表内音源徽标一致)
    const sourceLabels = {
      wy: t('list__source_wy'),
      kg: t('list__source_kg'),
      tx: t('list__source_tx'),
      qishui: t('list__source_qishui'),
    }

    return {
      sourceLabels,
      userListEntries,
      handleListKeydown,
      rightClickItemIndex,
      defaultList,
      loveList,
      userLists,
      fetchingListStatus,
      dom_lists_list,
      isShowListUpdateModal,
      isShowListSortModal,
      sortListInfo,
      isShowDuplicateMusicModal,
      duplicateListInfo,
      isShowNeteaseImportModal,
      isShowQishuiImportModal,
      isShowKugouImportModal,
      isShowQQImportModal,
      handleSaveListName,
      isShowNewList,
      isNewListLeave,
      handleCreateList,
      handleListsItemRigthClick,
      isShowMenu,
      handleMenuClick,
      menus,
      menuLocation,
      handleListToggle,
      isModDown,
      hideMenu: handleMenuClick,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
@lists-item-height: 44px;
.lists {
  --library-panel-radius: calc(var(--lx-radius, 12px) * 1.6667);
  flex: 1; width: 100%; min-width: 0; min-height: 0; display: flex; flex-direction: column;
  padding: 18px 12px 12px; box-sizing: border-box; overflow: hidden;
  border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: var(--library-panel-radius);
  background: var(--ui-elevated, var(--color-content-background)); box-shadow: 0 8px 28px rgb(0 0 0 / .035);
}
.listHeader { display: flex; align-items: center; gap: 8px; padding: 0 6px 14px; flex: none; }
.listsTitle { flex: 1; min-width: 0; font-size: 15px; font-weight: 650; line-height: 32px; }
.headerBtns { display: flex; gap: 4px; }
.listsAdd { display: grid; place-items: center; width: 30px; height: 30px; padding: 6px; border: 0; border-radius: var(--lx-radius-sm, 9px); background: var(--ui-hover); color: var(--ui-text, var(--color-font)); cursor: pointer; transition: background .16s, transform .16s; svg { width: 18px; height: 18px; fill: currentColor; } &:hover { color: var(--color-primary); background: var(--ui-selected); transform: scale(1.06); } &:active { transform: scale(.96); } }
.importGroup { flex: none; border-top: 1px solid var(--ui-border); border-bottom: 1px solid var(--ui-border); margin: 0 5px 10px; summary { display: flex; align-items: center; justify-content: space-between; padding: 10px 1px; color: var(--ui-muted, var(--color-font-label)); font-size: 12px; cursor: pointer; list-style: none; &::-webkit-details-marker { display: none; } span { font-size: 16px; } } &[open] summary span { transform: rotate(45deg); } }
.platformRow { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; padding-bottom: 10px; }
.platformBtn { display: flex; align-items: center; gap: 7px; min-width: 0; min-height: 32px; padding: 5px 8px; border: 1px solid var(--ui-border); border-radius: var(--lx-radius-sm, 9px); background: transparent; color: var(--ui-text, var(--color-font)); cursor: pointer; font-size: 11px; svg { width: 17px; height: 17px; flex: none; } span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } &:hover { background: var(--ui-selected); color: var(--color-primary); } }
.listsContent { flex: 1; min-height: 0; min-width: 0; overflow-y: auto; padding: 0 3px 8px; }
.sectionHeading { padding: 13px 10px 7px; color: var(--ui-muted, var(--color-font-label)); font-size: 10px; line-height: 1.4; font-weight: 600; letter-spacing: .06em; pointer-events: none; }
.listsItem { position: relative; min-width: 0; margin: 3px 0; border: 1px solid transparent; border-radius: var(--lx-radius, 12px); color: var(--ui-text, var(--color-font)); background: transparent; cursor: pointer; transition: background .16s, border-color .16s, color .16s; &:hover { background: var(--ui-hover); } &.active { background: var(--ui-selected); color: var(--color-primary); border-color: color-mix(in srgb, var(--color-primary) 16%, transparent); font-weight: 600; } &.clicked { background: var(--ui-hover); } &.fetching { opacity: .6; } &:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; } &.editing { padding: 0 10px; background: var(--ui-selected); .listsLabel { display: none; } .listsInput { display: block; } } }
.listsLabel { display: flex; align-items: center; gap: 10px; min-width: 0; height: @lists-item-height; padding: 0 10px; font-size: 13px; line-height: 1.35; }
.activeIcon { flex: none; width: 17px; height: 17px; opacity: .8; fill: currentColor; }
.listName { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sourceLabel { flex: none; margin-left: auto; padding: 2px 6px; border-radius: 6px; color: var(--ui-muted, var(--color-font-label)); background: var(--ui-hover); font-size: 9px; font-weight: 500; line-height: 1.4; }
.listsInput { display: none; width: 100%; height: @lists-item-height; padding: 0; background: transparent; font-size: 13px; border-radius: var(--lx-radius-sm, 8px); }
.listsNew { padding: 0 10px; background: var(--ui-selected); .listsInput { display: block; } }
.newLeave { opacity: 0; }
.sortable { :global(.user-list) { cursor: grab; } .dragingItem { opacity: .5; border: 1px dashed var(--color-primary); background: var(--ui-selected); } }
@media (prefers-reduced-motion: reduce) { .listsItem, .listsAdd { transition: none; } }
</style>
