import { ref, onMounted, onBeforeUnmount, watch, nextTick } from '@common/utils/vueTools'
import { throttle, formatPlayTime2 } from '@common/utils/common'
import { play } from '@renderer/core/player/action'
import { appSetting, updateSetting as saveSetting } from '@renderer/store/setting'
// import { player as eventPlayerNames } from '@renderer/event/names'

export default ({ isPlay, lyric, playProgress, isShowLyricProgressSetting, offset, getScrollAnchorRatio = () => 0.38, centerActiveLine = () => false, onScrollStart = () => {} }) => {
  const dom_lyric = ref(null)
  const dom_lyric_text = ref(null)
  const dom_skip_line = ref(null)
  const isMsDown = ref(false)
  const isStopScroll = ref(false)
  const timeStr = ref('--/--')

  let msDownY = 0
  let msDownScrollY = 0
  let suppressLyricClick = false
  let timeout = null
  let cancelScrollFn
  let dom_lines
  let pendingLines = null
  let isSetedLines = false
  let point = {
    x: null,
    y: null,
  }
  let time = -1
  let dom_pre_line = null
  let isSkipMouseEnter = false

  const handleSkipPlay = () => {
    if (time == -1) return
    handleSkipMouseLeave()
    isStopScroll.value = false
    window.app_event.setProgress(time)
    if (!isPlay.value) play()
  }

  const handleLyricClick = event => {
    if (isMsDown.value || suppressLyricClick || !event.target.closest) return
    const line = event.target.closest('.line-content')
    if (!line || line.time == null) return
    const nextTime = Math.max(line.time - lyric.offset - lyric.tempOffset, 0) / 1000
    time = Math.min(nextTime, playProgress.maxPlayTime)
    isStopScroll.value = false
    window.app_event.setProgress(time)
    if (!isPlay.value) play()
  }
  const handleSkipMouseEnter = () => {
    isSkipMouseEnter = true
    clearLyricScrollTimeout()
  }
  const handleSkipMouseLeave = () => {
    isSkipMouseEnter = false
    startLyricScrollTimeout()
  }

  const handleReturnCurrentLyric = () => {
    isStopScroll.value = false
    clearLyricScrollTimeout()
    if (cancelScrollFn) {
      cancelScrollFn()
      cancelScrollFn = null
    }
    handleScrollLrc(260)
  }

  const throttleSetTime = throttle(() => {
    if (!dom_skip_line.value) return
    const rect = dom_skip_line.value.getBoundingClientRect()
    point.x = rect.x
    point.y = rect.y
    let dom = document.elementFromPoint(point.x, point.y)
    if (!dom || dom_pre_line === dom) return
    const row = dom.closest?.('.line-content')
    if (row) dom = row
    if (dom.tagName == 'SPAN') {
      dom = dom.parentNode.parentNode
    } else if (dom.classList.contains('line')) {
      dom = dom.parentNode
    }
    if (dom.time == null) {
      if (lyric.lines.length) {
        time = dom.classList.contains('pre') ? 0 : lyric.lines[lyric.lines.length - 1].time ?? 0
        time = Math.max(time - lyric.offset - lyric.tempOffset, 0)
        time /= 1000
        if (time > playProgress.maxPlayTime) time = playProgress.maxPlayTime
        timeStr.value = formatPlayTime2(time)
      } else {
        time = -1
        timeStr.value = '--:--'
      }
    } else {
      time = dom.time
      time = Math.max(time - lyric.offset - lyric.tempOffset, 0)
      time /= 1000
      if (time > playProgress.maxPlayTime) time = playProgress.maxPlayTime
      timeStr.value = formatPlayTime2(time)
    }
    dom_pre_line = dom
  })
  const setTime = () => {
    if (isShowLyricProgressSetting.value) throttleSetTime()
  }

  const handleScrollLrc = (duration = 560) => {
    // 高亮与滚动必须同帧：line 变化触发滚动时，在动画起步前同步刷新每行
    // opacity/transform，避免"滚到位了高亮才晚一拍跳变"的割裂感。
    onScrollStart()
    const container = dom_lyric.value
    if (!dom_lines?.length || !container || isSkipMouseEnter || isStopScroll.value) return
    cancelScrollFn?.()
    cancelScrollFn = null
    const line = dom_lines[lyric.line]
    const target = line ? line.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop + (centerActiveLine() ? line.clientHeight / 2 : 0) - container.clientHeight * getScrollAnchorRatio() : 0
    const to = Math.max(0, Math.min(container.scrollHeight - container.clientHeight, target))
    const from = container.scrollTop
    if (document.documentElement.classList.contains('disableAnimation') || window.matchMedia('(prefers-reduced-motion: reduce)').matches || duration <= 0) {
      container.scrollTop = to
      return
    }
    let frame = 0
    const started = performance.now()
    // easeInOutSine：起步与收尾最缓、中段匀速圆润，比 cubic 中段更平缓，上移最自然
    const easeInOut = p => -(Math.cos(Math.PI * p) - 1) / 2
    const tick = (now) => {
      const progress = Math.min(1, (now - started) / duration)
      const ease = easeInOut(progress)
      container.scrollTop = from + (to - from) * ease
      if (progress < 1) frame = window.requestAnimationFrame(tick)
      else cancelScrollFn = null
    }
    frame = window.requestAnimationFrame(tick)
    cancelScrollFn = () => { window.cancelAnimationFrame(frame) }
  }
  const clearLyricScrollTimeout = () => {
    if (!timeout) return
    clearTimeout(timeout)
    timeout = null
  }
  const startLyricScrollTimeout = () => {
    clearLyricScrollTimeout()
    if (isSkipMouseEnter) return
    timeout = setTimeout(() => {
      timeout = null
      isStopScroll.value = false
      if (!isPlay.value) return
      handleScrollLrc()
    }, 3000)
  }
  const handleLyricDown = (y) => {
    // console.log(event)
    if (delayScrollTimeout) {
      clearTimeout(delayScrollTimeout)
      delayScrollTimeout = null
    }
    isMsDown.value = true
    suppressLyricClick = false
    msDownY = y
    msDownScrollY = dom_lyric.value.scrollTop
  }
  const handleLyricMouseDown = event => {
    handleLyricDown(event.clientY)
  }
  const handleLyricTouchStart = event => {
    if (event.changedTouches.length) {
      const touch = event.changedTouches[0]
      handleLyricDown(touch.clientY)
    }
  }
  const handleMouseMsUp = event => {
    isMsDown.value = false
    if (suppressLyricClick) setTimeout(() => { suppressLyricClick = false }, 0)
  }
  const handleMove = (y) => {
    if (isMsDown.value) {
      if (Math.abs(msDownY - y) > 4) suppressLyricClick = true
      isStopScroll.value ||= true
      if (cancelScrollFn) {
        cancelScrollFn()
        cancelScrollFn = null
      }
      dom_lyric.value.scrollTop = msDownScrollY + msDownY - y
      startLyricScrollTimeout()
      setTime()
    }
  }
  const handleMouseMsMove = event => {
    handleMove(event.clientY)
  }
  const handleTouchMove = (e) => {
    if (e.changedTouches.length) {
      const touch = e.changedTouches[0]
      handleMove(touch.clientY)
    }
  }

  // Luminous Harmonic: Ctrl+滚轮 调整详情页歌词字号 (5% 步进, 范围 80~300),
  // 直接写入设置 (与设置页同一数据源); 非 Ctrl 滚轮保持原有滚动行为
  const handleWheelFontSize = (event) => {
    if (!event.ctrlKey) return false
    event.preventDefault()
    event.stopPropagation()
    const current = appSetting['playDetail.style.fontSize']
    const next = Math.min(300, Math.max(80, current + (event.deltaY < 0 ? 5 : -5)))
    // Luminous Harmonic: 立即本地回写 (响应式生效) + 异步持久化 —
    // 若只调 updateSetting (IPC 往返), appSetting 要等主进程回推才更新, 缩放会有明显延迟感
    appSetting['playDetail.style.fontSize'] = next
    saveSetting({ 'playDetail.style.fontSize': next })
    return true
  }

  const handleWheel = (event) => {
    if (handleWheelFontSize(event)) return
    isStopScroll.value ||= true
    if (cancelScrollFn) {
      cancelScrollFn()
      cancelScrollFn = null
    }
    dom_lyric.value.scrollTop = dom_lyric.value.scrollTop + event.deltaY
    startLyricScrollTimeout()
    setTime()
  }

  const setLyric = (lines) => {
    // The out-in transition can temporarily delay the lyric node mount. Keep
    // the latest lines and flush them from the transition completion hook;
    // repeatedly queueing nextTick here can starve the renderer.
    if (!dom_lyric.value || !dom_lyric_text.value) {
      pendingLines = lines.length ? lines : null
      dom_lines = null
      return
    }
    pendingLines = null
    const dom_line_content = document.createDocumentFragment()
    for (const line of lines) {
      dom_line_content.appendChild(line.dom_line)
    }
    dom_lyric_text.value.textContent = ''
    dom_lyric_text.value.appendChild(dom_line_content)
    nextTick(() => {
      dom_lines = dom_lyric.value.querySelectorAll('.line-content')
      handleScrollLrc(0)
    })
  }
  const handleLyricTransitionEnter = () => {
    if (pendingLines && lyric.lines === pendingLines) setLyric(pendingLines)
  }

  const initLrc = (lines) => {
    isSetedLines = true
    cancelScrollFn?.()
    clearTimeout(delayScrollTimeout)
    clearLyricScrollTimeout()
    isStopScroll.value = false
    if (!lines.length) {
      pendingLines = null
      dom_lines = null
      if (dom_lyric_text.value) dom_lyric_text.value.textContent = ''
      return
    }
    setLyric(lines)
  }

  let delayScrollTimeout
  const scrollLine = (line, oldLine) => {
    if (line < 0) return
    if (line == 0 && isSetedLines) return isSetedLines = false
    isSetedLines &&= false
    clearTimeout(delayScrollTimeout)
    if (oldLine == null || line - oldLine != 1) return handleScrollLrc(360)

    // Luminous Harmonic: 默认下一句开始唱的同时立即平滑滚动（滚动动画本身 700ms 缓动形成平滑上移）；
    // "延迟歌词滚动"设置开启时恢复 600ms 延迟（当前句唱完片刻再上移）
    if (appSetting['playDetail.isDelayScroll']) {
      if (delayScrollTimeout) clearTimeout(delayScrollTimeout)
      delayScrollTimeout = setTimeout(() => {
        delayScrollTimeout = null
        handleScrollLrc()
      }, 600)
      return
    }
    handleScrollLrc()
  }

  // The lyric node is toggled by hasLyric during a song switch. Run this
  // watcher after Vue has mounted that node so new lyrics are not lost.
  watch(() => lyric.lines, initLrc, { flush: 'post' })
  watch(() => lyric.line, scrollLine)

  let layoutObserver = null
  watch(dom_lyric, (node) => {
    layoutObserver?.disconnect()
    if (!node) return
    layoutObserver = new window.ResizeObserver(() => { handleScrollLrc(80) })
    layoutObserver.observe(node)
    if (dom_lyric_text.value) layoutObserver.observe(dom_lyric_text.value)
  }, { flush: 'post' })
  watch(() => playProgress.nowPlayTime, (value, previous) => {
    if (previous != null && (value < previous - 0.25 || value - previous > 1.5)) {
      clearTimeout(delayScrollTimeout)
      isStopScroll.value = false
      handleScrollLrc(0)
    }
  }, { flush: 'post' })

  onMounted(() => {
    document.addEventListener('mousemove', handleMouseMsMove)
    document.addEventListener('mouseup', handleMouseMsUp)
    document.addEventListener('touchmove', handleTouchMove)
    document.addEventListener('touchend', handleMouseMsUp)

    initLrc(lyric.lines)
  })

  onBeforeUnmount(() => {
    cancelScrollFn?.()
    clearLyricScrollTimeout()
    clearTimeout(delayScrollTimeout)
    layoutObserver?.disconnect()
    document.removeEventListener('mousemove', handleMouseMsMove)
    document.removeEventListener('mouseup', handleMouseMsUp)
    document.removeEventListener('touchmove', handleTouchMove)
    document.removeEventListener('touchend', handleMouseMsUp)
  })

  return {
    dom_lyric,
    dom_lyric_text,
    dom_skip_line,
    isStopScroll,
    isMsDown,
    timeStr,
    handleLyricMouseDown,
    handleLyricTouchStart,
    handleWheel,
    handleSkipPlay,
    handleLyricClick,
    handleSkipMouseEnter,
    handleSkipMouseLeave,
    handleReturnCurrentLyric,
    handleScrollLrc,
    handleLyricTransitionEnter,
  }
}
