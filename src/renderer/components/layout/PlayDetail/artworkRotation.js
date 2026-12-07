/**
 * 详情页封面旋转控制。
 *
 * 背景：封面 img 用 CSS 动画持续旋转（圆形黑胶）。切到方形时若用
 * `animation-play-state: paused` 冻结，封面会停在任意倾斜角度，被
 * `.artwork { overflow: hidden }` 裁掉四角（用户反馈"方形封面被裁切"）。
 *
 * 正确做法：切到方形时把当前旋转角度读出来，用 WAAPI 平滑转回 0° 正立，
 * 动画结束后写 inline transform 锁定 0；切回圆形时清除 inline transform
 * 并恢复 CSS 旋转动画。尊重 reduced-motion，直接归零并清理。
 */

const getSpinAngle = (el) => {
  try {
    const transform = window.getComputedStyle(el).transform
    if (!transform || transform === 'none') return 0
    // matrix(a, b, c, d, e, f) → 旋转角 = atan2(b, a)
    const values = transform.match(/matrix\(([^)]+)\)/)
    if (!values) return 0
    const [a, b] = values[1].split(',').map(Number)
    return Math.atan2(b, a) * 180 / Math.PI
  } catch {
    return 0
  }
}

const ease = 'cubic-bezier(.22,.78,.25,1)'

export const createArtworkRotation = () => {
  let animation = null

  const stop = () => {
    if (animation) {
      try { animation.cancel() } catch {}
      animation = null
    }
  }

  /**
   * @param img 封面 img 元素
   * @param square 是否切到方形
   * @param reduced 是否减少动效
   * @param playing 是否正在播放（圆形模式控制黑胶旋转启停）
   */
  const sync = (img, square, reduced = false, playing = true) => {
    if (!img) return
    stop()
    if (square) {
      // 读取当前角度；冻结 CSS 动画避免继续转，再用 WAAPI 转正
      const angle = getSpinAngle(img)
      img.style.animationPlayState = 'paused'
      if (reduced) {
        img.style.transform = 'rotate(0deg)'
        img.style.animation = 'none'
        return
      }
      const target = 'rotate(0deg)'
      animation = img.animate(
        [{ transform: `rotate(${angle}deg)` }, { transform: target }],
        { duration: 360, easing: ease, fill: 'both' },
      )
      animation.onfinish = () => {
        // 锁定正立，随后移除 animation 对象，避免残留 fill 覆盖后续圆形动画
        try { img.style.transform = target } catch {}
        try { img.style.animation = 'none' } catch {}
        stop()
      }
      animation.oncancel = () => { animation = null }
    } else {
      // 圆形：清除方形时的 inline 锁定，恢复 CSS 旋转动画
      try { img.style.transform = '' } catch {}
      try { img.style.animation = '' } catch {}
      try { img.style.animationPlayState = playing ? '' : 'paused' } catch {}
    }
  }

  const dispose = () => { stop() }

  return { sync, stop, dispose }
}
