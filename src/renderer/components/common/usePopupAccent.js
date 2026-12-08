/**
 * 音量 / 播放速率弹出层的强调色同步。
 *
 * 根因：base-popup 通过 Teleport 挂到 #root，脱离了 #player 的 DOM 子树，
 * 拿不到 #player 上的 --player-accent / --detail-on-accent 等变量，
 * 于是气泡里的滑块、复选、按钮、文字仍用主题变量（--color-button-font 等），
 * 与播放栏其它控件（封面取色后的强调色）不同源。
 *
 * 做法：从 #player 读取当前强调色，写到气泡内容节点的 inline style，
 * 再由组件样式把这些值覆盖到内部控件使用的变量上。
 */
import { ref, watch, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { coverAccent, musicInfo } from '@renderer/store/player/state'
import { appSetting } from '@renderer/store/setting'

export default () => {
  const popupAccentStyle = ref({})

  const sync = () => {
    const el = typeof document !== 'undefined' ? document.getElementById('player') : null
    if (!el || typeof window === 'undefined') return
    const cs = window.getComputedStyle(el)
    const accent = cs.getPropertyValue('--player-accent').trim()
    if (!accent) return
    const on = cs.getPropertyValue('--detail-on-accent').trim()
    popupAccentStyle.value = {
      '--popup-accent': accent,
      '--popup-on-accent': on || '#fff',
    }
  }

  onMounted(() => {
    sync()
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(sync)
    if (typeof window !== 'undefined') window.addEventListener('lx-theme-applied', sync)
  })
  onBeforeUnmount(() => {
    if (typeof window !== 'undefined') window.removeEventListener('lx-theme-applied', sync)
  })

  // 主题 / 封面 / 取色模式变化时重读（用 rAF 保证 #player 的 inline style 已更新）
  watch([
    coverAccent,
    () => musicInfo.pic,
    () => appSetting['common.playBarColorSource'],
    () => appSetting['common.globalCoverColor'],
    () => appSetting['playDetail.backgroundMode'],
    () => appSetting['playDetail.uiAccent'],
  ], () => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(sync)
  })

  return popupAccentStyle
}
