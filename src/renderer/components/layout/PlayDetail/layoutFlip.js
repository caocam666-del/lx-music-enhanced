/**
 * 详情页布局切换的 FLIP 计算工具（纯函数，便于单测）。
 *
 * FLIP = First, Last, Invert, Play：
 *  1. 布局改变前测量元素位置尺寸（First）
 *  2. 布局改变后测量（Last）
 *  3. 反算位移与缩放（Invert），让元素视觉上仍停留在 First
 *  4. 用 WAAPI 过渡回自然位置（Play）
 */

export const DETAIL_LAYOUT_EASE = 'cubic-bezier(.22,.78,.25,1)'

/** 参与布局形变的区域。顺序稳定，便于测试与复现。 */
export const LAYOUT_FLIP_SELECTORS = [
  '.container',
  '.artworkStage',
  '.artwork',
  '.main > .left',
  '[data-detail-pane]',
  '.main > .right',
  '.detailFooter',
  '.meta',
]

const toRect = rect => ({
  left: rect.left,
  top: rect.top,
  width: rect.width,
  height: rect.height,
})

/**
 * 测量所有受影响元素的 First/Last 矩形。
 * 返回一个 Map<Element, rect>，相同元素只记录一次。
 */
export const measureLayoutRects = (root, selectors = LAYOUT_FLIP_SELECTORS) => {
  const rects = new Map()
  if (!root || typeof root.querySelector !== 'function') return rects
  for (const selector of selectors) {
    let element = null
    try {
      element = typeof root.matches === 'function' && root.matches(selector)
        ? root
        : root.querySelector(selector)
    } catch {
      continue
    }
    if (!element || rects.has(element)) continue
    if (typeof element.getBoundingClientRect !== 'function') continue
    const rect = element.getBoundingClientRect()
    if (!rect || (!rect.width && !rect.height)) continue
    rects.set(element, toRect(rect))
  }
  return rects
}

/**
 * 反算 FLIP 位移与缩放。
 * 返回 null 表示位置尺寸几乎未变化，无需动画。
 */
export const computeFlip = (first, last, epsilon = 0.5) => {
  if (!first || !last || !last.width || !last.height) return null
  const dx = first.left - last.left
  const dy = first.top - last.top
  const sx = first.width / last.width
  const sy = first.height / last.height
  if (Math.abs(dx) < epsilon && Math.abs(dy) < epsilon &&
      Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return null
  return { dx, dy, sx, sy }
}

/**
 * 构造 WAAPI 关键帧。
 *
 * 取舍：
 *  - 封面/舞台（图片容器）用完整 scale（scaleWeight=1），缩放自然且无重排；
 *  - 文本容器（左栏、底栏、歌词栏、歌名）用受控缩放（默认 0.4），
 *    位置 FLIP 完整保留以体现「换位」，但削弱文字被拉伸的观感，
 *    避免 400ms 内文字明显变形。
 */
export const buildFlipKeyframes = (flip, { scaleWeight = 1, opacity = true } = {}) => {
  const sx = 1 + (flip.sx - 1) * scaleWeight
  const sy = 1 + (flip.sy - 1) * scaleWeight
  const from = {
    transformOrigin: 'top left',
    transform: `translate(${flip.dx}px, ${flip.dy}px) scale(${sx}, ${sy})`,
  }
  const to = { transformOrigin: 'top left', transform: 'none' }
  if (opacity) {
    from.opacity = 0.86
    to.opacity = 1
  }
  return [from, to]
}

/** 文本容器只保留 40% 的形变强度；封面类保持完整。 */
export const flipScaleWeight = element => {
  const className = typeof element?.className === 'string' ? element.className : ''
  return /artwork/i.test(className) ? 1 : 0.4
}

/**
 * 从 First/Last 两个 Map 生成可播放的动画描述。
 * 纯函数，便于 mock 测试。
 */
export const planLayoutFlip = (firstRects, lastRects, options = {}) => {
  const plans = []
  if (!firstRects || !lastRects) return plans
  for (const [element, first] of firstRects) {
    const last = lastRects.get(element)
    const flip = computeFlip(first, last)
    if (!flip) continue
    plans.push({
      element,
      flip,
      keyframes: buildFlipKeyframes(flip, {
        scaleWeight: options.scaleWeight
          ? options.scaleWeight(element, flip)
          : flipScaleWeight(element),
        opacity: options.opacity !== false,
      }),
      options: {
        duration: options.duration ?? 420,
        easing: options.easing ?? DETAIL_LAYOUT_EASE,
        fill: 'both',
      },
    })
  }
  return plans
}

/** 统一的动画登记/取消器。 */
export const createFlipRunner = () => {
  let animations = []
  return {
    get size() { return animations.length },
    cancel() {
      for (const animation of animations) {
        try { animation.cancel() } catch { /* 已结束 */ }
      }
      animations = []
    },
    play(plans) {
      for (const plan of plans) {
        if (typeof plan.element?.animate !== 'function') continue
        const animation = plan.element.animate(plan.keyframes, plan.options)
        animations.push(animation)
        const release = () => {
          const index = animations.indexOf(animation)
          if (index > -1) animations.splice(index, 1)
          try { animation.cancel() } catch { /* noop */ }
        }
        animation.onfinish = release
        animation.oncancel = () => {
          const index = animations.indexOf(animation)
          if (index > -1) animations.splice(index, 1)
        }
      }
      return animations.length
    },
  }
}
