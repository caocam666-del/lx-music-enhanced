import { ref } from '@common/utils/vueTools'
import { rendererInvoke } from '@common/rendererIpc'
import { WIN_MAIN_RENDERER_EVENT_NAME } from '@common/ipcNames'

// Luminous Harmonic: 原生最大化/还原 —
// 窗口已开启 resizable/maximizable (此前 false 导致只能 setWindowBounds 伪最大化,
// 最大化后四周因 body padding 留白), 现走系统原生 maximize/unmaximize:
// 完全覆盖工作区无留白, 且拖动区双击最大化(系统行为)与本状态保持一致。
// isMaximized 由窗口尺寸变化维护, 供最大化按钮 icon 与 maximized 布局样式共用。
const isMaximized = ref(false)

const applyMaximizedClass = (v) => {
  document.documentElement.classList.toggle('lx-maximized', v)
}

const refreshMaximized = () => {
  // 原生最大化时窗口宽度 == 工作区宽度 (frameless 无边框无标题栏占位)
  const maximized = window.innerWidth >= window.screen.availWidth - 2 && window.innerHeight >= window.screen.availHeight - 2
  if (isMaximized.value != maximized) {
    isMaximized.value = maximized
    applyMaximizedClass(maximized)
  }
}

let inited = false
const initMaximizeWatcher = () => {
  if (inited) return
  inited = true
  window.addEventListener('resize', refreshMaximized)
  refreshMaximized()
}

let toggling = false

export const useWindowMaximize = () => {
  initMaximizeWatcher()
  const toggleMaximize = () => {
    if (toggling) return
    toggling = true
    // Use the same native toggle in both directions. Restoring to a preset
    // loses the user's actual pre-maximize window dimensions.
    rendererInvoke(WIN_MAIN_RENDERER_EVENT_NAME.max_toggle).catch(error => {
      console.warn('[window] maximize toggle failed', error)
    }).finally(() => { toggling = false; refreshMaximized() })
  }

  return { isMaximized, toggleMaximize }
}
