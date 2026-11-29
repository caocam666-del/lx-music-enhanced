<template>
  <!-- Luminous Harmonic: #player 宿主节点 — App.vue 的 CSS (#player{height;flex}) 依赖这个 id。
       必须放在真实 DOM 上: transition 不透传 attrs, 之前直接包 transition 导致 id 丢失,
       #player 高度约束失效, 播放栏悬在窗口中部 (下方大片空白)。
       注意: 模式切换曾包 <transition mode="out-in"> — CSS 过渡在部分状态下会卡死
       (transitionend 不触发且无超时兜底), 导致切换模式后 DOM 停留在旧组件, 故移除。 -->
  <div id="player" :style="accentStyles">
    <FullWidthProgress v-if="appSetting['common.playBarProgressStyle'] == 'full'" />
    <MiddleWidthProgress v-else-if="appSetting['common.playBarProgressStyle'] == 'middle'" />
    <MiniWidthProgress v-else />
  </div>
</template>

<script setup>
import { appSetting } from '@renderer/store/setting'
import { computed } from '@common/utils/vueTools'
import { coverAccent } from '@renderer/store/player/state'
import { computeDetailAccent } from '@renderer/utils/detailAccent'
import MiniWidthProgress from './MiniWidthProgress.vue'
import FullWidthProgress from './FullWidthProgress.vue'
import MiddleWidthProgress from './MiddleWidthProgress.vue'

// Compute from the same settings as the detail controls, even while the detail
// overlay is closed. Local aliases prevent stale root variables after closing it.
const accentStyles = computed(() => {
  const followCover = appSetting['common.playBarColorSource'] === 'cover'
  const accent = computeDetailAccent({
    coverAccent: coverAccent.value,
    backgroundMode: followCover ? appSetting['playDetail.backgroundMode'] : 'theme',
    uiAccent: followCover ? appSetting['playDetail.uiAccent'] : 'cover',
  })
  const color = followCover ? accent.accentBright : 'var(--color-primary)'
  return {
    '--player-accent': color,
    '--player-accent-soft': color,
    '--detail-accent-color': color,
    '--detail-accent-bright': color,
    '--detail-on-accent': followCover ? accent.onAccent : 'var(--color-on-primary, var(--color-primary-font))',
    '--wave-progress-color': color,
    '--wave-progress-glow': `color-mix(in srgb, ${color} 45%, transparent)`,
  }
})

</script>

<style lang="less">
// Only the playback surface opts into this accent. Dialogs and other app
// content retain their own text colors and keyboard focus styling.
#player {
  [data-player-tools] button,
  [class*='__likeBtn'],
  [class*='__iconBtn'],
  [class*='__timeLabel'],
  [class*='MiniCapsuleProgress__currentTime'],
  [class*='MiniCapsuleProgress__totalTime'] {
    color: var(--player-accent, var(--color-primary));
  }
}
</style>
