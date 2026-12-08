/**
 * 详情页「常规 ↔ 两栏」布局切换 —— FLIP 形变过渡。
 *
 * 之前几版的失败根因（务必避免重蹈）：
 *  1. View Transitions 的 opacity 快照会让半透明详情页在过渡期露出下层主界面
 *     —— 用户反馈"背景会透明，看到主界面"，且用户明确要"形变和放缩"，crossfade 不满足。
 *  2. FLIP 时把 .container 连同子元素一起做变换，出现双重 transform 叠加 → 视觉错乱。
 *  3. measure 在 flush:'pre'、animate 却在 nextTick + rAF 之后，中间裸露一帧"新布局无变换"
 *     → 用户感知为"撞一下 / 弹跳"。必须在同一帧内 measure Last 并 animate。
 *  4. easeOutQuint 前段极快 → 弹跳感；要用对称的 easeInOutSine，起止斜率为 0。
 *
 * 本实现：
 *  - 只测互不嵌套的顶层块（左栏、歌词栏、底栏、封面），避免叠加
 *  - 同帧 measure + animate（play 在 nextTick 回调内直接调用，不再包一层 rAF）
 *  - 保留形变与放缩（scale），但文本容器用受控权重避免文字被拉伸
 *  - fill:'both' + onfinish 才移除，终点与自然态一致，无结束跳动
 */

/** 对称 easeInOutSine：起止斜率 0，柔和无过冲。 */
export const DETAIL_LAYOUT_EASE = 'cubic-bezier(.37,0,.63,1)'
export const DETAIL_LAYOUT_DURATION = 560

/**
 * 互不嵌套的顶层块。
 * 不选 .container（父，会与所有子元素叠加）、不同时选 .artworkStage 与 .artwork
 * （嵌套）、不选 .meta（在 .left 内）。只取布局真正重排的四个顶层区域。
 */
export const LAYOUT_FLIP_SELECTORS = [
  '.main > .left',
  '[data-detail-pane]',
  '.detailFooter',
  '.artwork',
]

const toRect = rect => ({
  left: rect.left,
  top: rect.top,
  width: rect.width,
  height: rect.height,
})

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

/** 反算 FLIP 位移与缩放；几乎无变化时返回 null（避免无谓动画）。 */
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
 * 形变权重：封面完整缩放（形状变化是用户要的"形变放缩"）；
 * 文本/控制容器弱化缩放（只保留位置变化为主），避免文字在 560ms 内被拉伸得难看。
 */
export const flipScaleWeight = element => {
  const className = typeof element?.className === 'string' ? element.className : ''
  return /artwork/i.test(className) ? 1 : 0.35
}

export const buildFlipKeyframes = (flip, { scaleWeight = 1 } = {}) => {
  const sx = 1 + (flip.sx - 1) * scaleWeight
  const sy = 1 + (flip.sy - 1) * scaleWeight
  return [
    {
      transformOrigin: 'top left',
      transform: `translate(${flip.dx}px, ${flip.dy}px) scale(${sx}, ${sy})`,
    },
    { transformOrigin: 'top left', transform: 'translate(0px, 0px) scale(1, 1)' },
  ]
}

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
      }),
      options: {
        duration: options.duration ?? DETAIL_LAYOUT_DURATION,
        easing: options.easing ?? DETAIL_LAYOUT_EASE,
        fill: 'both',
      },
    })
  }
  return plans
}

/** 动画登记 / 统一取消器。 */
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
        }
        animation.onfinish = release
        animation.oncancel = release
      }
      return animations.length
    },
  }
}
