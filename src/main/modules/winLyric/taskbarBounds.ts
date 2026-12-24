export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface TaskbarRect extends Rect {
  visible?: boolean
}

export interface DisplayLike {
  bounds: Rect
  workArea: Rect
}

/** 正常任务栏厚度（DIP）上限；超过说明有 AppBar（如 MiniDock）额外占用了 workArea */
const NORMAL_TASKBAR_MAX = 96
/** 无法读取真实任务栏矩形时的兜底厚度（Windows 默认任务栏高度） */
const FALLBACK_TASKBAR_THICKNESS = 48

/** 从已查询的任务栏窗口矩形中挑出当前显示器上贴着屏幕边缘的那一条 */
export const pickTaskbarRect = (display: DisplayLike, rects: TaskbarRect[] | null): TaskbarRect | null => {
  if (!rects?.length) return null
  const { bounds } = display
  const inDisplay = rects.filter(rect => {
    if (rect.visible === false) return false
    const cx = rect.x + rect.width / 2
    const cy = rect.y + rect.height / 2
    return cx >= bounds.x && cx <= bounds.x + bounds.width && cy >= bounds.y && cy <= bounds.y + bounds.height
  })
  if (!inDisplay.length) return null
  const onEdge = inDisplay.filter(rect => {
    return Math.abs(rect.y + rect.height - (bounds.y + bounds.height)) <= 2 ||
      Math.abs(rect.y - bounds.y) <= 2 ||
      Math.abs(rect.x - bounds.x) <= 2 ||
      Math.abs(rect.x + rect.width - (bounds.x + bounds.width)) <= 2
  })
  return onEdge[0] ?? inDisplay[0]
}

/** 按真实任务栏矩形定位歌词条窗口 */
export const layoutTaskbarRect = (display: DisplayLike, rect: TaskbarRect, requestedWidth: number): Rect => {
  const { workArea } = display
  if (rect.width >= rect.height) {
    return {
      x: workArea.x,
      y: rect.y,
      width: Math.max(240, Math.min(requestedWidth, workArea.width)),
      height: rect.height,
    }
  }
  return {
    x: rect.x,
    y: workArea.y,
    width: rect.width,
    height: Math.max(240, Math.min(requestedWidth, workArea.height)),
  }
}

/**
 * 计算任务栏歌词窗口的位置与尺寸。
 *
 * 关键：不能按 workArea 的缺口高度来定位 —— MiniDock 等 AppBar 工具会通过
 * SHAppBarMessage 占用一条屏幕空间使 workArea 收缩，按缺口撑满会让歌词条被顶到
 * AppBar 上方。任务栏始终贴在屏幕边缘，优先用真实任务栏窗口矩形定位；
 * 拿不到时，若缺口异常大（>96 DIP）先按 48 DIP 贴屏幕边缘兜底。
 *
 * needsQuery=true 表示调用方应（重新）异步查询真实任务栏矩形。
 */
export const getTaskbarBoundsForDisplay = (
  display: DisplayLike,
  requestedWidth: number,
  rects: TaskbarRect[] | null,
): { bounds: Rect, needsQuery: boolean } => {
  const taskbarRect = pickTaskbarRect(display, rects)
  if (taskbarRect) {
    return { bounds: layoutTaskbarRect(display, taskbarRect, requestedWidth), needsQuery: false }
  }
  const { bounds, workArea } = display
  const gaps = {
    left: workArea.x - bounds.x,
    top: workArea.y - bounds.y,
    right: bounds.x + bounds.width - workArea.x - workArea.width,
    bottom: bounds.y + bounds.height - workArea.y - workArea.height,
  }
  const taskbarSide = Object.entries(gaps).sort((a, b) => b[1] - a[1])[0][0]
  const maxGap = Math.max(gaps.left, gaps.top, gaps.right, gaps.bottom)
  if (maxGap > NORMAL_TASKBAR_MAX) {
    const thickness = FALLBACK_TASKBAR_THICKNESS
    if (taskbarSide == 'left' || taskbarSide == 'right') {
      return {
        needsQuery: true,
        bounds: {
          x: taskbarSide == 'left' ? bounds.x : bounds.x + bounds.width - thickness,
          y: workArea.y,
          width: thickness,
          height: Math.max(240, Math.min(requestedWidth, workArea.height)),
        },
      }
    }
    return {
      needsQuery: true,
      bounds: {
        x: workArea.x,
        y: taskbarSide == 'top' ? bounds.y : bounds.y + bounds.height - thickness,
        width: Math.max(240, Math.min(requestedWidth, workArea.width)),
        height: thickness,
      },
    }
  }
  if (taskbarSide == 'left' || taskbarSide == 'right') {
    const width = Math.max(40, Math.max(gaps.left, gaps.right))
    return {
      needsQuery: true,
      bounds: {
        x: taskbarSide == 'left' ? bounds.x : workArea.x + workArea.width,
        // 任务栏歌词要「顶到最左」：横向任务栏从 workArea 左缘起，纵向任务栏从顶端起
        y: workArea.y,
        width,
        height: Math.max(240, Math.min(requestedWidth, workArea.height)),
      },
    }
  }
  const taskbarHeight = Math.max(40, Math.max(gaps.top, gaps.bottom))
  return {
    needsQuery: true,
    bounds: {
      // 原先 +60 的缩进导致没有顶到最左（用户反馈），改为紧贴 workArea 左缘
      x: workArea.x,
      y: taskbarSide == 'top' ? bounds.y : workArea.y + workArea.height,
      width: Math.max(240, Math.min(requestedWidth, workArea.width)),
      height: taskbarHeight,
    },
  }
}
