/**
 * 详情页「常规 ↔ 两栏」布局切换动画 —— View Transitions 方案。
 *
 * 为什么不再用 FLIP：
 *  FLIP（无论 scale 还是 translate）本质都是「先把元素瞬移回旧位置，再滑行到新位置」。
 *  即便缓动再柔和，切换瞬间也存在一次视觉位置的突变/拉回，用户感知为「撞过去 / 弹跳」。
 *  三版迭代（translateX 淡入 → FLIP scale → FLIP translate）均未消除该观感，说明思路本身不对。
 *
 * 为什么用 View Transitions API：
 *  浏览器在 DOM 变更前后各拍一张快照，用纯 opacity 交叉溶解（crossfade）完成过渡。
 *  没有任何元素位置的 transform/scale —— 没有位移、没有弹跳、没有撞墙，
 *  观感就是「像水一样渐渐流动过去」。
 *  Chromium 111+ 支持；Electron 40 基于 Chromium 133，完全支持。
 *
 * 时机配合（本项目关键点）：
 *  布局值由详情页按钮 updateSetting 经 IPC 回推，watch(flush:'pre') 在 DOM 更新前触发。
 *  此时调用 startViewTransition：浏览器先拍「旧布局」快照 → 执行 update callback →
 *  callback 内 await nextTick() 等 Vue 把新布局写进 DOM → 拍「新布局」快照 → 交叉溶解。
 *
 * 降级：不支持 startViewTransition 或 reduced-motion 时，直接切换（无动画，绝不跳动）。
 */

/** 对称 easeInOutSine：起止斜率均为 0，配合 crossfade 极其柔和。 */
export const DETAIL_LAYOUT_EASE = 'cubic-bezier(.37,0,.63,1)'
/** 过渡时长：480ms —— 足够"渐渐流动"，又不拖沓。 */
export const DETAIL_LAYOUT_DURATION = 480
/** 唯一 view-transition-name，避免与页面其它过渡冲突。 */
export const DETAIL_LAYOUT_VIEW_NAME = 'detail-layout'

const STYLE_ID = 'detail-layout-view-transition'

/**
 * 幂等注入 View Transition 伪元素样式。
 * 用动态 style 而非改 index.vue 的样式块，避免与并行改动冲突。
 * 只用 opacity 交叉溶解，绝不使用 transform/scale —— 这是"无跳动"的根本保证。
 */
export const ensureViewTransitionStyles = (doc = document) => {
  if (typeof doc === 'undefined' || !doc.head) return
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
    /* 仅详情页内容区参与过渡；root 默认过渡被禁用，侧栏/播放栏不受影响 */
    [data-player-detail] { view-transition-name: ${DETAIL_LAYOUT_VIEW_NAME}; }
    /* 禁用整页默认过渡，避免侧栏/播放栏被卷入闪烁 */
    ::view-transition-old(root),
    ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
    ::view-transition-group(${DETAIL_LAYOUT_VIEW_NAME}) { animation-duration: ${DETAIL_LAYOUT_DURATION}ms; }
    ::view-transition-image-pair(${DETAIL_LAYOUT_VIEW_NAME}) { isolation: auto; }
    /* 纯 opacity 交叉溶解，无位移无缩放：水般交融，零跳动 */
    ::view-transition-old(${DETAIL_LAYOUT_VIEW_NAME}) {
      animation: ${DETAIL_LAYOUT_DURATION}ms ${DETAIL_LAYOUT_EASE} both detail-layout-vt-out;
    }
    ::view-transition-new(${DETAIL_LAYOUT_VIEW_NAME}) {
      animation: ${DETAIL_LAYOUT_DURATION}ms ${DETAIL_LAYOUT_EASE} both detail-layout-vt-in;
    }
    @keyframes detail-layout-vt-out { from { opacity: 1; } to { opacity: 0; } }
    @keyframes detail-layout-vt-in { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) {
      ::view-transition-group(${DETAIL_LAYOUT_VIEW_NAME}),
      ::view-transition-old(${DETAIL_LAYOUT_VIEW_NAME}),
      ::view-transition-new(${DETAIL_LAYOUT_VIEW_NAME}) { animation: none !important; }
    }
  `
  doc.head.appendChild(style)
}

/** 环境是否支持 View Transitions。 */
export const supportsViewTransition = (doc = document) =>
  typeof doc !== 'undefined' && typeof doc.startViewTransition === 'function'

/**
 * 创建布局过渡控制器。
 * play(update) 启动一次过渡；update 必须是一个在内部完成 DOM 更新的 async 函数。
 * skip() 取消进行中的过渡（快速连续切换 / 入场离场冲突时使用）。
 * dispose() 移除注入的样式。
 */
export const createLayoutTransition = (doc = document) => {
  let current = null

  const skip = () => {
    if (current && typeof current.skipTransition === 'function') {
      try { current.skipTransition() } catch { /* 已结束 */ }
    }
    current = null
  }

  const play = async(update) => {
    if (!supportsViewTransition(doc)) {
      // 降级：不支持则只执行更新（直接切换，无动画、无跳动）
      await update()
      return false
    }
    ensureViewTransitionStyles(doc)
    skip() // 快速连续切换：先结束上一批
    try {
      const transition = doc.startViewTransition(async() => {
        await update()
      })
      current = transition
      const done = () => { if (current === transition) current = null }
      if (transition.finished && typeof transition.finished.then === 'function') {
        transition.finished.then(done, done)
      }
      return true
    } catch {
      // 极端情况下 API 抛错：退回直接更新，保证布局一定切换成功
      current = null
      await update()
      return false
    }
  }

  const dispose = () => {
    skip()
    if (typeof doc !== 'undefined' && doc.head) {
      const style = doc.getElementById?.(STYLE_ID)
      if (style) style.remove()
    }
  }

  return { play, skip, dispose, get active() { return !!current } }
}
