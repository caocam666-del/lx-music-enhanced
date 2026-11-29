import { isFullscreen } from '@renderer/store'
import { setFullScreen } from '@renderer/utils/ipc'
import { useWindowMaximize } from './useWindowMaximize'

// Electron handles double-clicks in native drag regions on Windows. This is
// the DOM fallback for platforms/non-drag blank areas that deliver dblclick.
// Keep all input and button areas out so a search double-click selects text.
export const isTitlebarInteractiveTarget = target => !!target?.closest?.(
  'button, a, input, textarea, select, label, [contenteditable="true"], [role="button"], [role="tab"], [data-search-glass], [data-search-shell]',
)

export const useTitlebarDoubleClick = () => {
  const { toggleMaximize } = useWindowMaximize()
  const handleTitlebarDoubleClick = event => {
    if (event.defaultPrevented || event.button !== 0 || isTitlebarInteractiveTarget(event.target)) return
    event.preventDefault()
    event.stopPropagation()
    if (isFullscreen.value) {
      setFullScreen(false).then(value => { isFullscreen.value = value }).catch(error => { console.warn('[window] exit fullscreen failed', error) })
    } else toggleMaximize()
  }
  return { handleTitlebarDoubleClick }
}
