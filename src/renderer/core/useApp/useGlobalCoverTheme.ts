import { onMounted, onBeforeUnmount, watch } from '@common/utils/vueTools'
import { appSetting } from '@renderer/store/setting'
import { themeId, themeShouldUseDarkColors } from '@renderer/store'
import { coverAccent, musicInfo } from '@renderer/store/player/state'
import { createCoverThemeController, parseThemeRgb, type CoverColorMode } from '@renderer/utils/globalCoverTheme'

export default () => {
  let controllers: Array<ReturnType<typeof createCoverThemeController>> = []
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const update = () => {
    // No artwork means no cover-derived recoloring; retain the selected theme.
    const mode: CoverColorMode = musicInfo.pic ? (appSetting['common.globalCoverColor'] ?? 'off') : 'off'
    for (const controller of controllers) controller.update(mode, coverAccent.value)
  }
  onMounted(() => {
    // Cover tint applies to both the main pane and the playback bar (#player is a
    // sibling, not a child of #main). This keeps every accent — including the
    // progress-bar time bubble — following the cover color.
    const targets = [document.getElementById('main'), document.getElementById('player')].filter(Boolean) as HTMLElement[]
    for (const target of targets) {
      controllers.push(createCoverThemeController({
        target,
        readBase: () => {
          // The accent layer is element-scoped, while setTheme writes :root. Reading
          // root is always the actual base theme, never our previous cover blend.
          const root = getComputedStyle(document.documentElement)
          const surfaceValue = root.getPropertyValue('--color-content-background')
          const background = parseThemeRgb(surfaceValue)
          return {
            primary: root.getPropertyValue('--color-primary'),
            // 卡片底色以主题内容背景为基准做色相微调，亮度保持原值
            surface: surfaceValue,
            dark: background ? (background[0] * 0.299 + background[1] * 0.587 + background[2] * 0.114) < 128 : themeShouldUseDarkColors.value,
          }
        },
        requestFrame: callback => requestAnimationFrame(callback),
        cancelFrame: id => { cancelAnimationFrame(id) },
        now: () => performance.now(),
        reducedMotion: () => motion.matches || !appSetting['common.isShowAnimation'],
      }))
    }
    // setTheme dispatches this after replacing its stylesheet. No observer and
    // no style-attribute feedback loop; a theme switch always gets a fresh base.
    window.addEventListener('lx-theme-applied', update)
    motion.addEventListener('change', update)
    update()
  })
  watch([
    () => appSetting['common.globalCoverColor'],
    () => appSetting['common.isShowAnimation'],
    () => musicInfo.pic,
    coverAccent,
    themeId,
    themeShouldUseDarkColors,
  ], update, { flush: 'post' })
  onBeforeUnmount(() => {
    window.removeEventListener('lx-theme-applied', update)
    motion.removeEventListener('change', update)
    for (const controller of controllers) controller.dispose()
    controllers = []
  })
}
