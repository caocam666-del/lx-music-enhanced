<template>
  <div :class="$style.leaderboard">
    <header class="ui-page-heading"><h1>{{ $t('leaderboard') }}</h1></header>
    <div :class="$style.body">
    <div :class="$style.lists">
      <div :class="$style.listsSelect">
        <base-selection :model-value="source" :class="$style.select" :list="sourceList" item-key="id" item-name="name" @update:model-value="handleToggleSource" />
      </div>
      <BoardList ref="boardListRef" :board-id="boardId" :source="source" @show-menu="$refs.musicListRef?.hideMenu()" />
    </div>
    <div :class="$style.list">
      <MusicList ref="musicListRef" :source="source" :board-id="boardId" @show-menu="$refs.boardListRef?.hideMenu()" />
    </div>
    </div>
  </div>
</template>

<script>
import { computed, ref } from '@common/utils/vueTools'
import { getLeaderboardSetting, setLeaderboardSetting } from '@renderer/utils/data'
import BoardList from './BoardList/index.vue'
import MusicList from './MusicList/index.vue'
import { sources } from '@renderer/store/leaderboard/state'
import { sourceNames } from '@renderer/store'
import { useRoute, useRouter } from '@common/utils/vueRouter'


// Luminous Harmonic: source/boardId 由路由 query 派生 (computed, 只读) —
// 组件内时序无关, 彻底避免首次挂载空值 / 异步赋值竞态
let route
const source = computed(() => route?.query?.source || '')
const boardId = computed(() => route?.query?.boardId || '')

const verifyQueryParams = async function(to, from, next) {
  let _source = to.query.source
  let _boardId = to.query.boardId

  if (_source == null) {
    const setting = await getLeaderboardSetting()
    if (_source == null) {
      // Luminous Harmonic: 设置缺失时兜底默认 kw 飙升榜 (避免空 source/boardId
      // 导致页面挂载后两个列表永远空白)
      _source = setting.source || 'kw'
      _boardId = setting.boardId || 'kw__93'
    }
    next({
      path: to.path,
      query: { ...to.query, source: _source, boardId: _boardId },
    })
    return
  }
  next()
  void setLeaderboardSetting({ source: _source, boardId: _boardId })
}


export default {
  name: 'Leaderboard',
  components: {
    BoardList,
    MusicList,
  },
  beforeRouteEnter: verifyQueryParams,
  beforeRouteUpdate: verifyQueryParams,
  setup() {
    const musicListRef = ref(null)
    const boardListRef = ref(null)
    const sourceList = computed(() => {
      return sources.map(s => ({ id: s, name: sourceNames.value[s] }))
    })
    const router = useRouter()
    route = useRoute()
    // Luminous Harmonic: 兜底 — 路由 query 变化直接同步 ref (不依赖组件内守卫的触发时序),
    // 修复点击榜单后歌曲列表不切换的问题
    // source/boardId 是 computed (派生自 route), 无需 watch 同步

    const handleToggleSource = (id) => {
      void router.replace({
        path: route.path,
        query: {
          source: id,
        },
      })
    }

    return {
      source,
      boardId,
      sourceList,
      handleToggleSource,
      musicListRef,
      boardListRef,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.leaderboard {
  height: 100%;
  // Luminous Harmonic: 统一页面内边距 — 玻璃卡与窗口边缘脱开
  padding: var(--ui-space);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  position: relative;
}
.header {
  flex: none;
  width: 100%;
  display: flex;
  flex-flow: row nowrap;

}
.tab {
  flex: auto;
}
.select {
  flex: none;
  width: 80px;
}
.content {
  flex: auto;
  display: flex;
  overflow: hidden;
  flex-flow: column nowrap;
}

.lists {
  flex: none;
  width: clamp(128px, 18%, 200px);
  display: flex;
  flex-flow: column nowrap;
  // Luminous Harmonic: 统一透明度公式 (乘全局 --glass-alpha, 与我的列表侧栏一致)
  background-color: color-mix(in srgb, var(--glass-card, transparent) calc(var(--glass-alpha, .8) * 100%), transparent);
  border-right: 1px solid var(--glass-stroke, transparent);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}
.listsHeader {
  position: relative;
}

.listsSelect {
  font-size: 12px;

  &:hover {
    :global(.icon) {
      opacity: 1;
    }
  }

  >:global(.content) {
    display: block;
    width: 100%;
  }
  :global(.label-content) {
    background-color: transparent !important;
    line-height: 38px;
    height: 38px;
    border-radius: 0;
    &:hover {
      background: none !important;
    }
  }
  :global(.label) {
    color: var(--color-font) !important;
  }
  :global(.icon) {
    opacity: .6;
    transition: opacity .3s ease;
  }

  :global(.selection-list) {
    max-height: 500px;
    box-shadow: 0 1px 8px 0 rgba(0,0,0,.2);
    li {
      // background-color: var(--color-main-background);
      line-height: 38px;
      font-size: 13px;
      &:hover {
        background-color: var(--color-button-background-hover);
      }
      &:active {
        background-color: var(--color-button-background-active);
      }
    }
  }
  // line-height: 38px;
  // padding: 0 10px;
  border-bottom: var(--color-list-header-border-bottom);
  flex: none;
}

.list {
  position: relative;
  overflow: hidden;
  height: 100%;
  flex: auto;
  display: flex;
  flex-flow: column nowrap;
  // .noItem {

  // }
}

.body { display: flex; flex: 1; min-height: 0; min-width: 0; gap: 16px; }
</style>
