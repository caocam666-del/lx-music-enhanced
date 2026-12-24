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
import { coverAccent, coverPalette, musicInfo } from '@renderer/store/player/state'
import { computeDetailAccentStable } from '@renderer/utils/detailAccent'
import MiniWidthProgress from './MiniWidthProgress.vue'
import FullWidthProgress from './FullWidthProgress.vue'
import MiddleWidthProgress from './MiddleWidthProgress.vue'

// Luminous Harmonic: 播放栏取色归入「全局封面取色」（common.globalCoverColor），
// 与详情页背景配色/功能组件颜色设置彻底解绑；只输出 --player-* 变量，不污染详情页
const accentStyles = computed(() => {
  const followCover = appSetting['common.globalCoverColor'] !== 'off' && !!musicInfo.pic
  const accent = computeDetailAccentStable({
    coverAccent: coverAccent.value,
    palette: coverPalette.value,
    backgroundMode: 'cover',
    uiAccent: 'cover',
    hasCover: !!musicInfo.pic,
  })
  const color = followCover ? accent.accentBright : 'var(--color-primary)'
  return {
    '--player-accent': color,
    '--player-accent-bright': color,
    '--player-accent-soft': color,
    '--player-on-accent': followCover ? accent.onAccent : 'var(--color-on-primary, var(--color-primary-font))',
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
  [data-player-accent] {
    color: var(--player-accent, var(--color-primary));
  }
}
</style>
