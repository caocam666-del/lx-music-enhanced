/**
 * 详情页布局切换的 FLIP 计算工具（纯函数，便于单测）。
 *
 * 采用 translate-only FLIP：
 *  1. 布局改变前测量元素位置（First）
 *  2. 布局改变后测量（Last）
 *  3. 反算位移（Invert），让元素视觉上仍停留在 First
 *  4. 用 WAAPI 平滑滑行回自然位置（Play）
 *
 * 尺寸变化直接由 CSS grid 完成，不参与 FLIP —— 这是为了彻底消除
 * "弹跳"观感：旧实现用 scale 把封面从旧尺寸缩放到新尺寸再回弹，
 * 配合前段极快的 easeOutQuint，看起来就像弹了一下。现在只做位移，
 * 元素"滑"到新位置，尺寸切换在滑行中被自然吸收。
 */

/** easeInOutSine：对称 S 曲线，起点/终点斜率均为 0，起步收尾都缓、无过冲。 */
export const DETAIL_LAYOUT_EASE = 'cubic-bezier(.37,0,.63,1)'

/** 参与布局滑行的区域。顺序稳定，便于测试与复现。 */
export const LAYOUT_FLIP_SELECTORS = [
  '.artworkStage',
  '.artwork',
  '.main > .left',
  '[data-detail-pane]',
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
 * 反算 FLIP 位移。
 * 返回 null 表示位置几乎未变化，无需动画。
 * sx/sy 仅为诊断/测试保留，不用于关键帧（translate-only）。
 */
export const computeFlip = (first, last, epsilon = 0.5) => {
  if (!first || !last) return null
  const dx = first.left - last.left
  const dy = first.top - last.top
  const sx = last.width ? first.width / last.width : 1
  const sy = last.height ? first.height / last.height : 1
  // translate-only：是否动画只看位移；尺寸变化由 CSS 直接切换，不在这里表现。
  if (Math.abs(dx) < epsilon && Math.abs(dy) < epsilon) return null
  return { dx, dy, sx, sy }
}

/**
 * 构造 translate-only 关键帧：从旧位置平滑滑到自然位置，绝不 scale。
 * 终点 transform 为 'none'，与自然态完全一致，配合 fill:'none' 结束时不会闪。
 */
export const buildFlipKeyframes = (flip, { opacity = false } = {}) => {
  const from = {
    transformOrigin: 'top left',
    transform: `translate(${flip.dx}px, ${flip.dy}px)`,
  }
  const to = { transformOrigin: 'top left', transform: 'none' }
  if (opacity) {
    // 极轻的浮现，避免大范围淡入淡出造成"闪一下"
    from.opacity = 0.94
    to.opacity = 1
  }
  return [from, to]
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
      keyframes: buildFlipKeyframes(flip, { opacity: options.opacity === true }),
      options: {
        duration: options.duration ?? 460,
        easing: options.easing ?? DETAIL_LAYOUT_EASE,
        // fill:'none'：终点 transform:none 与自然态一致，动画结束后无需保持任何值，
        // 也不会残留 transform 干扰入场/离场动画；结束瞬间无跳变。
        fill: 'none',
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
          // fill:'none' 下不 cancel：取消会把元素瞬间拉回，虽然终点已是自然态，
          // 但保持不 cancel 可避免任何结束帧的抖动；动画对象结束后由 GC 回收。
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
