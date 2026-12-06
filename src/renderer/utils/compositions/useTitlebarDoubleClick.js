import { isFullscreen } from '@renderer/store'
import { setFullScreen } from '@renderer/utils/ipc'
import { useWindowMaximize } from './useWindowMaximize'

// Drag regions are handled by the OS and cannot reliably deliver DOM events.
// Each titlebar supplies an explicit no-drag blank region for this handler.
const DOUBLE_CLICK_MS = 400
const DOUBLE_CLICK_SLOP = 8
let lastMouseDown = null
let ignoreDblclickUntil = 0

export const isTitlebarInteractiveTarget = target => !!target?.closest?.(
  'button, a, input, textarea, select, label, [contenteditable="true"], [role="button"], [role="tab"], [data-search-glass], [data-search-shell], [data-player-tools]',
)

export const useTitlebarDoubleClick = () => {
  const { toggleMaximize } = useWindowMaximize()
  const toggle = () => {
    if (isFullscreen.value) {
      setFullScreen(false).then(value => { isFullscreen.value = value }).catch(error => {
        console.warn('[window] exit fullscreen failed', error)
      })
    } else toggleMaximize()
  }
  const handleTitlebarDoubleClick = event => {
    if (event.defaultPrevented || event.button !== 0 || isTitlebarInteractiveTarget(event.target)) return
    if (performance.now() < ignoreDblclickUntil) return
    event.preventDefault()
    event.stopPropagation()
    toggle()
  }
  /**
   * 顶栏空白区是原生拖拽区，长按用于移动窗口；它在 Windows 上不会派发
   * click/dblclick。用两次 mousedown 的时间与屏幕坐标差识别双击，且不调用
   * preventDefault，因此不影响长按拖动。
   * 若系统已原生处理了双击（窗口尺寸变化），则跳过，避免一次双击切换两次。
   */
  const handleTitlebarMouseDown = event => {
    if (event.button !== 0 || isTitlebarInteractiveTarget(event.target)) {
      lastMouseDown = null
      return
    }
    const now = performance.now()
    const previous = lastMouseDown
    lastMouseDown = {
      time: now,
      x: event.screenX,
      y: event.screenY,
      width: window.outerWidth,
      height: window.outerHeight,
    }
    if (!previous || now - previous.time > DOUBLE_CLICK_MS) return
    if (Math.abs(event.screenX - previous.x) > DOUBLE_CLICK_SLOP ||
        Math.abs(event.screenY - previous.y) > DOUBLE_CLICK_SLOP) return
    lastMouseDown = null
    const startWidth = previous.width
    const startHeight = previous.height
    setTimeout(() => {
      const nativeHandled = Math.abs(window.outerWidth - startWidth) > 2 ||
        Math.abs(window.outerHeight - startHeight) > 2
      if (nativeHandled) return
      ignoreDblclickUntil = performance.now() + 500
      toggle()
    }, 90)
  }
  const cancelTitlebarDoubleClick = () => { lastMouseDown = null }
  return { handleTitlebarDoubleClick, handleTitlebarMouseDown, cancelTitlebarDoubleClick }
}
