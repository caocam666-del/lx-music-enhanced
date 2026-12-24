<template>
  <div
    data-detail-window-controls
    :data-window-controls-mode="autoHide ? 'auto' : 'always'"
    :class="[$style.header, { [$style.left]: side === 'left', [$style.auto]: autoHide, [$style.revealed]: hovered, [$style.theme]: themeBackground }]"
    role="toolbar" :aria-label="$t('setting__play_detail_window_controls')"
    @mouseenter="hovered = true" @mouseleave="onLeave" @dblclick="handleTitlebarDoubleClick" @mousedown="handleTitlebarMouseDown"
  >
    <!-- Keep a no-drag edge for reliable pointer reveal above the native drag area. -->
    <div :class="$style.revealEdge" aria-hidden="true" @mouseenter="hovered = true" />
    <div data-titlebar-blank :class="$style.blankSpace" aria-hidden="true" />
    <div :class="$style.dragSpace" aria-hidden="true" />
    <div :class="$style.controls" :style="controlsStyle" :data-window-controls-tinted="controlsStyle ? 'true' : 'false'">
      <button type="button" data-detail-window-action="hide" :title="$t('player__hide_detail_tip')" :aria-label="$t('player__hide_detail_tip')" @click="hide(); blurAfterMouseClick($event)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7" /></svg>
      </button>
      <button v-if="isFullscreen" type="button" data-detail-window-action="fullscreen" :title="$t('fullscreen_exit')" :aria-label="$t('fullscreen_exit')" @click="fullscreenExit(); blurAfterMouseClick($event)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6" /></svg>
      </button>
      <button type="button" data-detail-window-action="minimize" :title="$t('min')" :aria-label="$t('min')" @click="minimize(); blurAfterMouseClick($event)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
      </button>
      <button type="button" data-detail-window-action="close" :class="$style.close" :title="$t('close')" :aria-label="$t('close')" @click="close(); blurAfterMouseClick($event)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from '@common/utils/vueTools'
import { isFullscreen } from '@renderer/store'
import { appSetting } from '@renderer/store/setting'
import { setShowPlayerDetail } from '@renderer/store/player/action'
import { coverAccent, coverPalette } from '@renderer/store/player/state'
import { closeWindow, minWindow, setFullScreen } from '@renderer/utils/ipc'
import { parseThemeRgb, windowControlSurfaceNearBackground } from '@renderer/utils/globalCoverTheme'
import { backgroundBaseColor } from './flowField'
import { useTitlebarDoubleClick } from '@renderer/utils/compositions/useTitlebarDoubleClick'

defineProps({ side: { type: String, default: 'right' } })
const hovered = ref(false)
const autoHide = computed(() => appSetting['playDetail.windowControls'] === 'auto')
const themeBackground = computed(() => appSetting['playDetail.backgroundMode'] === 'theme')
// 封面取色模式下让三键无限趋近详情页实际背景；主题模式仍用 .theme 的中性样式。
// 背景色由流光调色板基底算出，保证与画面融为一体的同时保留可辨识色差与图标对比度。
const controlsStyle = computed(() => {
  if (themeBackground.value) return null
  const paletteRgb = coverPalette.value.map(parseThemeRgb).filter(Boolean)
  const background = backgroundBaseColor(paletteRgb)
  const surface = windowControlSurfaceNearBackground(parseThemeRgb(coverAccent.value), background)
  return {
    '--window-control-surface': surface.surface,
    '--window-control-stroke': surface.stroke,
    '--window-control-ink': surface.ink,
  }
})
const { handleTitlebarDoubleClick, handleTitlebarMouseDown, cancelTitlebarDoubleClick } = useTitlebarDoubleClick()
// 鼠标点击后主动失焦，避免按钮获得持续焦点让移入显示的控制条滞留；键盘触发（detail === 0）保留焦点
const blurAfterMouseClick = (event) => {
  if (event.detail > 0) event.currentTarget.blur()
}
const onLeave = () => { hovered.value = false; cancelTitlebarDoubleClick() }
const hide = () => { setShowPlayerDetail(false) }
const minimize = () => { minWindow() }
const close = () => { closeWindow() }
const fullscreenExit = () => {
  void setFullScreen(false).then(fullscreen => { isFullscreen.value = fullscreen }).catch(error => {
    console.warn('[detail] exit fullscreen failed', error)
  })
}
</script>

<style lang="less" module>
.header {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 52px;
  z-index: 30;
  -webkit-app-region: no-drag;
  --window-control-ink: #fff;
  --window-control-surface: rgb(255 255 255 / .10);
  --window-control-stroke: rgb(255 255 255 / .10);
}
.theme {
  --window-control-ink: var(--color-font);
  --window-control-surface: color-mix(in srgb, var(--color-content-background) 34%, transparent);
  --window-control-stroke: color-mix(in srgb, var(--color-font) 12%, transparent);
}
.revealEdge { position: absolute; inset: 0 0 auto; height: 12px; -webkit-app-region: no-drag; }
.blankSpace { position: absolute; top: 8px; bottom: 0; left: 180px; right: 180px; -webkit-app-region: drag; }
.dragSpace { position: absolute; top: 0; height: 8px; left: 180px; right: 180px; -webkit-app-region: drag; }
.controls {
  position: absolute;
  top: 8px;
  right: 14px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  border: 1px solid var(--window-control-stroke);
  border-radius: 12px;
  background: var(--window-control-surface);
  backdrop-filter: blur(20px) saturate(1.2);
  -webkit-backdrop-filter: blur(20px) saturate(1.2);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / .06);
  opacity: 1;
  transform: none;
  transition: opacity .16s ease, transform .16s ease;
  -webkit-app-region: no-drag;
  button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 30px;
    padding: 6px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--window-control-ink);
    opacity: 1;
    cursor: pointer;
    transition: background-color .14s ease, transform .14s ease;
    -webkit-app-region: no-drag;
    &:hover { background: color-mix(in srgb, var(--window-control-ink) 16%, transparent); }
    &:active { transform: scale(.94); }
    &:focus-visible { outline: 2px solid var(--window-control-ink); outline-offset: 1px; }
    svg { display: block; width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  }
  button.close:hover, button.close:focus-visible { background: #c83243; color: #fff; }
}
.left .controls { left: 14px; right: auto; flex-direction: row-reverse; }
// Opacity-only hiding keeps the buttons in the keyboard tab order. Focus and
// hover reveal the whole group, and focus-within prevents collapse on mouseleave.
.auto .controls { opacity: 0; transform: translateY(-5px); pointer-events: none; }
.auto.revealed .controls,
.auto:hover .controls,
.auto:has(.controls button:focus-visible) .controls { opacity: 1; transform: none; pointer-events: auto; }
@media (prefers-reduced-motion: reduce) { .controls, .controls button { transition: none; } }
:global(.disableAnimation) .controls, :global(.disableAnimation) .controls button { transition: none; }
</style>
