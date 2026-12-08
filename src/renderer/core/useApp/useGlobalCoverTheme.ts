import { onMounted, onBeforeUnmount, watch } from '@common/utils/vueTools'
import { appSetting } from '@renderer/store/setting'
import { themeId, themeShouldUseDarkColors } from '@renderer/store'
import { coverAccent, coverPalette, musicInfo } from '@renderer/store/player/state'
import { createCoverThemeController, parseThemeRgb, type CoverColorMode } from '@renderer/utils/globalCoverTheme'
import { pickFlowAccent } from '@renderer/utils/detailAccent'

export default () => {
  let controllers: Array<ReturnType<typeof createCoverThemeController>> = []
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const update = () => {
    // No artwork means no cover-derived recoloring; retain the selected theme.
    const mode: CoverColorMode = musicInfo.pic ? (appSetting['common.globalCoverColor'] ?? 'off') : 'off'
    // 优先用详情页「流光背景」同一套调色板里最鲜艳的一色，
    // 这样主界面强调色与详情页流光背景观感一致（用户反馈此前两者无关）。
    const flow = pickFlowAccent(coverPalette.value)
    const coverValue = flow ? `rgb(${flow.join(', ')})` : coverAccent.value
    for (const controller of controllers) controller.update(mode, coverValue)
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
    // 流光调色板变化（换歌/重新取色）时同步刷新主界面强调色
    coverPalette,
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
