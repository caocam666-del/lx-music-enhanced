// Transparent frameless Windows windows do not consistently restore via
// unmaximize(). Keep the normal bounds explicitly and restore them after the
// native state has been cleared. All rectangles are Electron DIP coordinates.
export const createWindowMaximizer = () => {
  let normal: Electron.Rectangle | null = null
  const fillsWorkArea = (bounds: Electron.Rectangle, area: Electron.Rectangle) =>
    bounds.width >= area.width - 2 && bounds.height >= area.height - 2
  return (window: Electron.BrowserWindow, area: Electron.Rectangle): boolean => {
    const bounds = window.getBounds()
    if (window.isFullScreen()) return true
    const maximized = window.isMaximized() || fillsWorkArea(bounds, area)
    if (maximized) {
      const nativeNormal = window.getNormalBounds()
      const saved = normal ?? (!fillsWorkArea(nativeNormal, area) ? nativeNormal : null)
      const width = Math.min(area.width, Math.max(480, saved?.width ?? Math.round(area.width * 0.8)))
      const height = Math.min(area.height, Math.max(360, saved?.height ?? Math.round(area.height * 0.8)))
      const target = {
        x: Math.max(area.x, Math.min(area.x + area.width - width, saved?.x ?? area.x + Math.round((area.width - width) / 2))),
        y: Math.max(area.y, Math.min(area.y + area.height - height, saved?.y ?? area.y + Math.round((area.height - height) / 2))),
        width,
        height,
      }
      window.unmaximize()
      window.setBounds(target, false)
      normal = null
      return false
    }
    normal = { ...bounds }
    // Use the actual current display work area, not the primary screen. Explicit
    // bounds also work when native maximize() is a no-op on transparent windows.
    window.setBounds(area, false)
    return true
  }
}
