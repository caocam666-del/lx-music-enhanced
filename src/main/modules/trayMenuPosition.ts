export interface TrayMenuRect {
  x: number
  y: number
  width: number
  height: number
}

export interface TrayMenuDisplay {
  workArea: TrayMenuRect
  bounds: TrayMenuRect
}

/**
 * 计算托盘菜单的弹出位置。
 *
 * 规则：水平以托盘图标为中心（不超出工作区）；垂直以托盘图标为锚点 ——
 * 任务栏在屏幕下半部时菜单从图标「向上」展开（菜单底边贴近图标上缘），
 * 任务栏在顶部时向下展开。托盘图标没有有效矩形（位于隐藏图标溢出区）时
 * 退回工作区右下角。
 */
export const getTrayMenuPosition = (
  anchor: TrayMenuRect | null | undefined,
  display: TrayMenuDisplay,
  width: number,
  height: number,
  gap = 8,
): { x: number, y: number } => {
  const { workArea: work, bounds: displayBounds } = display
  const validAnchor = anchor && anchor.width > 0 && anchor.height > 0 ? anchor : null
  const centerX = validAnchor
    ? validAnchor.x + validAnchor.width / 2 - width / 2
    : work.x + work.width - width - 24
  const x = Math.min(Math.max(work.x + gap, centerX), work.x + work.width - width - gap)
  let y: number
  if (validAnchor) {
    const trayCenterY = validAnchor.y + validAnchor.height / 2
    const isTopHalf = trayCenterY < displayBounds.y + displayBounds.height / 2
    y = isTopHalf
      ? validAnchor.y + validAnchor.height + gap
      : validAnchor.y - height - gap
  } else {
    y = work.y + work.height - height - gap
  }
  y = Math.min(Math.max(work.y + gap, y), work.y + work.height - height - gap)
  return { x: Math.round(x), y: Math.round(y) }
}
