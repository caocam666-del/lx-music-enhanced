<template>
  <div ref="dom_bar" tabindex="0" role="application" :aria-label="musicInfo.name || 'Desktop lyrics'" :class="$style.bar" :style="barStyles" @mousedown="handleMouseDown" @contextmenu.prevent="handleContextMenu" @keydown="handleKeydown">
    <!-- 左：封面 -->
    <div :class="$style.coverWrap">
      <img v-if="coverSrc" :src="coverSrc" :class="$style.cover" alt="" draggable="false" @error="handleCoverError" />
      <div v-else :class="[$style.cover, $style.coverPlaceholder]">
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" fill="currentColor" />
        </svg>
      </div>
    </div>

    <!-- 中：歌名 · 歌手（单行） -->
    <div :class="[$style.info, 'nobreak']">
      <span :class="$style.songName">{{ musicInfo.name }}</span>
      <span :class="$style.singer"> · {{ musicInfo.singer }}</span>
    </div>

    <!-- 右：当前行 / 下一行（整列上移一行：旧句滑出、下一句顶上成为当前行） -->
    <div :class="$style.lyricArea">
      <div v-if="barRows.length" :class="$style.lrcViewport">
        <div :class="$style.lrcTrack" :style="trackStyle" @transitionend="handleBarTransitionEnd">
          <div
            v-for="row in barRows"
            :key="row.key"
            :class="[row.role === 'cur' ? $style.curLine : $style.nextLine, 'nobreak']"
          >
            <template v-if="row.segs.length">
              <span
                v-for="(segment, index) in row.segs"
                :key="index"
                :class="$style.word"
                :style="{ '--word-progress': segment.progress * 100 + '%' }"
              >{{ segment.text }}</span>
            </template>
            <template v-else>{{ row.text }}</template>
          </div>
        </div>
      </div>
      <div v-if="!curText && !nextText" :class="$style.emptyLine">{{ musicInfo.id ? '暂无歌词' : '暂无歌曲' }}</div>
    </div>

    <!-- 右键小菜单 -->
    <div v-if="isShowCtx" ref="dom_ctx" :class="$style.ctx" :style="ctxStyles" @mouseleave="handleContextMenuLeave" @mousedown.stop>
      <button type="button" @click="toggleLock">{{ setting['desktopLyric.isLock'] ? '解锁拖动' : '锁定位置' }}</button>
      <button type="button" @click="toggleAlwaysOnTop">{{ setting['desktopLyric.isAlwaysOnTop'] ? '取消置顶' : '置顶显示' }}</button>
      <button type="button" @click="closeLyric">关闭歌词条</button>
    </div>
  </div>
</template>

<script>
import { computed, ref, watch, nextTick, onBeforeUnmount } from '@common/utils/vueTools'
import { setting, musicInfo } from '@lyric/store/state'
import { lyric } from '@lyric/store/lyric'
import { updateSetting, setTaskbarMenuVisible, setWindowBounds } from '@lyric/utils/ipc'
import { sendPlayerAction } from '@lyric/core/mainWindowChannel'

export default {
  name: 'LyricBar',
  setup() {
    const isShowCtx = ref(false)
    const dom_bar = ref(null)
    const dom_ctx = ref(null)
    const ctxPosition = ref({ x: 0, y: 0 })
    const ctxEdge = ref('bottom')
    const coverFailed = ref(false)
    const coverSrc = computed(() => coverFailed.value ? null : musicInfo.pic ?? null)
    watch(() => musicInfo.pic, () => {
      coverFailed.value = false
    })
    const handleCoverError = () => {
      coverFailed.value = true
    }

    const curText = computed(() => {
      const line = lyric.line
      const l = lyric.lines[line]
      return l?.text ?? lyric.text ?? ''
    })
    const curSegments = computed(() => {
      const rawText = lyric.lines[lyric.line]?.rawText ?? ''
      const matches = [...rawText.matchAll(/<(\d+),(\d+)>((?:(?!<\d+,\d+>)[\s\S])*)/g)]
      return matches
        .map((match, index) => ({
          text: match[3],
          progress: lyric.wordProgresses[index] ?? 0,
        }))
        .filter(segment => segment.text)
    })
    const nextText = computed(() => {
      const line = lyric.line
      return lyric.lines[line + 1]?.text ?? ''
    })

    /**
     * 整列上移一行。
     *
     * 行使用稳定的 key（'l' + 行号）：换行时「下一行」的 DOM 节点直接被复用为
     * 「当前行」，只做字号/颜色过渡，不再整行销毁重建 —— 之前重建会让下一行
     * 在动画开始的一瞬间突然变大变亮，再整列上移，观感上就是闪烁/弹跳。
     * 只有逐行前进才做上移动画；跳转、回退、多行变化直接切换，避免叠加动画。
     */
    const MARQUEE_MS = 320
    const MARQUEE_EASE = 'cubic-bezier(.4, 0, .2, 1)'
    const barRows = ref([])
    const barShift = ref(0)
    const barAnimate = ref(false)
    let barTimer = 0
    /** 过渡代次：残留的 rAF/定时器回调看到代次对不上就放弃，避免把旧状态写回去 */
    let barGen = 0
    /** 稳定停在视口顶部的行号 */
    let displayLine = -1
    /** 正在进行的上移动画目标行号 */
    let animTargetLine = -1

    const lineText = (index) => {
      const line = lyric.lines[index]
      if (line) return line.text
      return index === lyric.line ? (lyric.text ?? '') : ''
    }

    /**
     * live = 这一行是否"实时渲染逐字进度"。
     * 逐字进度每帧变化，行结构只在换行时重建；给当前行打 live 标记，
     * 由下面的 watcher 把最新 segments 就地写进去。滑出去的那一行不再 live。
     */
    const makeRow = (lineIndex, role, live, segs) => ({
      key: 'l' + lineIndex,
      role,
      live,
      text: lineText(lineIndex),
      segs: live ? (segs ?? curSegments.value) : [],
    })

    const rowsForLine = (lineIndex) => {
      const rows = [makeRow(lineIndex, 'cur', true)]
      const next = lineText(lineIndex + 1)
      if (next) rows.push({ key: 'l' + (lineIndex + 1), role: 'next', live: false, text: next, segs: [] })
      return rows
    }

    /** 过渡结束后原子提交新窗口，先关 transition 再复位 transform，避免回弹 */
    const commitBarRows = (gen, targetLine) => {
      if (gen !== barGen) return
      clearTimeout(barTimer)
      barTimer = 0
      barAnimate.value = false
      barRows.value = rowsForLine(targetLine)
      barShift.value = 0
      displayLine = targetLine
      animTargetLine = -1
    }
    const handleBarTransitionEnd = (event) => {
      if (event?.propertyName !== 'transform' || !barShift.value) return
      commitBarRows(barGen, animTargetLine >= 0 ? animTargetLine : lyric.line)
    }

    watch(() => lyric.line, () => {
      clearTimeout(barTimer)
      const gen = ++barGen
      const line = lyric.line
      if (!lyric.lines.length) {
        barRows.value = []
        barShift.value = 0
        barAnimate.value = false
        displayLine = line
        animTargetLine = -1
        return
      }
      // 上一段动画未结束又换行：先瞬间落到它的目标状态，避免两段动画叠加造成跳动
      if (barAnimate.value || barShift.value) {
        const snapLine = animTargetLine >= 0 ? animTargetLine : displayLine
        barAnimate.value = false
        barRows.value = rowsForLine(snapLine)
        barShift.value = 0
        displayLine = snapLine
        animTargetLine = -1
      }
      if (displayLine < 0) {
        displayLine = line
        barRows.value = rowsForLine(line)
        return
      }
      if (line === displayLine) {
        barRows.value = rowsForLine(line)
        return
      }
      if (line === displayLine + 1) {
        animTargetLine = line
        // 旧当前行保留已有逐字片段（不再更新）+ 新当前行复用原 next 行的 DOM + 新下一行
        const prevRows = barRows.value
        let leavingRow
        for (const row of prevRows) {
          if (row.key === 'l' + displayLine) {
            leavingRow = row
            break
          }
        }
        const rows = [
          leavingRow ? { ...leavingRow, role: 'cur', live: false } : makeRow(displayLine, 'cur', false, []),
          makeRow(line, 'cur', true),
        ]
        const nextText = lineText(line + 1)
        if (nextText) rows.push({ key: 'l' + (line + 1), role: 'next', live: false, text: nextText, segs: [] })
        barRows.value = rows
        barShift.value = 0
        barAnimate.value = false
        // 下一帧同时开启过渡与位移：从稳态的 translateY(0) 平滑过渡到 -1 行
        requestAnimationFrame(() => {
          if (gen !== barGen) return
          if (!barRows.value.length) return
          barAnimate.value = true
          barShift.value = 1
          // 兜底延时略长于动画，确保 transition 完全结束后再复位
          barTimer = setTimeout(() => { commitBarRows(gen, line) }, MARQUEE_MS + 140)
        })
        return
      }
      // 跳转 / 回退 / 多行变化：直接切换，不做上移动画
      displayLine = line
      animTargetLine = -1
      barRows.value = rowsForLine(line)
      barShift.value = 0
      barAnimate.value = false
    }, { immediate: true })

    // 逐字进度：实时写进 live 那一行（不重建行结构，所以不影响上移动画）
    watch(curSegments, (segs) => {
      const rows = barRows.value
      if (!rows.length) return
      const idx = rows.findIndex(r => r.live)
      if (idx < 0) return
      if (rows[idx].segs === segs) return
      const next = rows.slice()
      next[idx] = { ...next[idx], segs }
      barRows.value = next
    })

    // 文本变化（同一行内/歌词替换）：仅在稳定态且行号没变时同步。
    // 换行时 lyric.line 已变、但 displayLine 还停在旧行（动画进行中），
    // 这里若跟着重建会把三行滚动窗口重置回两行，整列上移后又复位 → 弹跳。
    watch([curText, nextText], () => {
      if (barAnimate.value || barShift.value) return
      if (lyric.line !== displayLine) return
      barRows.value = rowsForLine(lyric.line)
    })

    onBeforeUnmount(() => {
      barGen++
      clearTimeout(barTimer)
    })

    const trackStyle = computed(() => ({
      transform: barShift.value
        ? `translateY(calc(-${barShift.value} * var(--bar-row-h, 19px)))`
        : 'none',
      transition: barAnimate.value
        ? `transform ${MARQUEE_MS}ms ${MARQUEE_EASE}`
        : 'none',
    }))

    const barStyles = computed(() => ({
      opacity: setting['desktopLyric.style.opacity'] / 100,
      fontFamily: setting['desktopLyric.style.font'] ?? undefined,
      // 歌词行统一槽位高度（当前行 13px / 下一行 11px 共用同一行高）。
      // 位移必须精确等于一行，否则两种字号会让"顶上来的位置"错开半行。
      '--bar-row-h': '19px',
    }))
    const ctxStyles = computed(() => ({
      left: setting['desktopLyric.mode'] == 'bar' && ctxEdge.value == 'right' ? 'auto' : setting['desktopLyric.mode'] == 'bar' ? '4px' : `${ctxPosition.value.x}px`,
      right: setting['desktopLyric.mode'] == 'bar' && ctxEdge.value == 'right' ? '4px' : 'auto',
      top: setting['desktopLyric.mode'] == 'bar' && ctxEdge.value != 'bottom' ? '4px' : setting['desktopLyric.mode'] == 'bar' ? 'auto' : `${ctxPosition.value.y}px`,
      bottom: setting['desktopLyric.mode'] == 'bar' && ctxEdge.value == 'bottom' ? '4px' : 'auto',
      transform: setting['desktopLyric.mode'] == 'bar' ? 'none' : undefined,
    }))
    const getTaskbarEdge = () => {
      const screenInfo = window.screen
      const right = screenInfo.availLeft + screenInfo.availWidth
      const bottom = screenInfo.availTop + screenInfo.availHeight
      if (window.screenY <= screenInfo.availTop + 4) return 'top'
      if (window.screenX <= screenInfo.availLeft + 4 && window.innerWidth < screenInfo.availWidth / 2) return 'left'
      if (window.screenX + window.innerWidth >= right - 4 && window.innerWidth < screenInfo.availWidth / 2) return 'right'
      if (window.screenY + window.innerHeight >= bottom - 4) return 'bottom'
      return 'bottom'
    }
    const focusFirstContextAction = () => {
      void nextTick(() => dom_ctx.value?.querySelector('button')?.focus())
    }
    const showContextMenu = (x, y) => {
      const menuWidth = 220
      const menuHeight = 180
      ctxEdge.value = getTaskbarEdge()
      ctxPosition.value = {
        x: Math.min(Math.max(x, 4), Math.max(4, window.innerWidth - menuWidth - 4)),
        y: Math.min(Math.max(y, 4), Math.max(4, window.innerHeight - menuHeight - 4)),
      }
      if (setting['desktopLyric.mode'] == 'bar') setTaskbarMenuVisible(true)
      isShowCtx.value = true
      focusFirstContextAction()
    }
    const handleContextMenu = (e) => {
      showContextMenu(e.clientX, e.clientY)
    }
    const hideContextMenu = () => {
      if (!isShowCtx.value) return
      isShowCtx.value = false
      if (setting['desktopLyric.mode'] == 'bar') setTaskbarMenuVisible(false)
      void nextTick(() => dom_bar.value?.focus())
    }
    const handleContextMenuLeave = () => {
      hideContextMenu()
    }
    const handleKeydown = (e) => {
      const isMenuKey = e.key == 'ContextMenu' || (e.key == 'F10' && e.shiftKey)
      if (!isShowCtx.value && isMenuKey) {
        e.preventDefault()
        const rect = dom_bar.value?.getBoundingClientRect()
        showContextMenu(rect?.left ?? 4, rect?.bottom ?? 4)
        return
      }
      if (e.key == 'Escape') {
        e.preventDefault()
        hideContextMenu()
        return
      }
      if (e.key == ' ' || e.key == 'Spacebar') {
        e.preventDefault()
        sendPlayerAction('toggle')
        return
      }
      if (e.key == 'ArrowLeft' || e.key == 'ArrowRight') {
        e.preventDefault()
        sendPlayerAction(e.key == 'ArrowLeft' ? 'prev' : 'next')
        return
      }
      if (!isShowCtx.value) return
      if (e.key != 'ArrowDown' && e.key != 'ArrowUp') return
      const buttons = [...(dom_ctx.value?.querySelectorAll('button') ?? [])]
      if (!buttons.length) return
      e.preventDefault()
      const current = buttons.indexOf(document.activeElement)
      const offset = e.key == 'ArrowDown' ? 1 : -1
      buttons[(current + offset + buttons.length) % buttons.length].focus()
    }

    // 拖动（仅未锁定时）, 复用主窗口标准 setWindowBounds 方案
    let isMsDown = false
    let msDownX = 0
    let msDownY = 0
    let windowW = 0
    let windowH = 0
    const handleMouseDown = (e) => {
      if (setting['desktopLyric.isLock']) return
      isMsDown = true
      msDownX = e.clientX
      msDownY = e.clientY
      windowW = window.innerWidth
      windowH = window.innerHeight
      hideContextMenu()
      window.addEventListener('mousemove', handleMove)
      window.addEventListener('mouseup', handleUp)
    }
    const handleMove = (e) => {
      if (!isMsDown) return
      setWindowBounds({
        x: e.clientX - msDownX,
        y: e.clientY - msDownY,
        w: windowW,
        h: windowH,
      })
    }
    const handleUp = () => {
      isMsDown = false
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('mouseup', handleUp)
    }

    const toggleLock = () => {
      void updateSetting({ 'desktopLyric.isLock': !setting['desktopLyric.isLock'] })
      hideContextMenu()
    }
    const toggleAlwaysOnTop = () => {
      void updateSetting({ 'desktopLyric.isAlwaysOnTop': !setting['desktopLyric.isAlwaysOnTop'] })
      hideContextMenu()
    }
    const closeLyric = () => {
      void updateSetting({ 'desktopLyric.enable': false })
      hideContextMenu()
    }

    return {
      setting,
      musicInfo,
      // 模板里用 lyric.line 做换行动画的 key，必须暴露，否则整个歌词条渲染失败
      lyric,
      coverSrc,
      handleCoverError,
      curText,
      curSegments,
      nextText,
      barRows,
      trackStyle,
      handleBarTransitionEnd,
      barStyles,
      ctxStyles,
      handleContextMenu,
      handleContextMenuLeave,
      isShowCtx,
      handleMouseDown,
      toggleLock,
      toggleAlwaysOnTop,
      closeLyric,
      dom_bar,
      dom_ctx,
      handleKeydown,
    }
  },
}
</script>

<style lang="less" module>
.bar {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  height: 100%;
  box-sizing: border-box;
  padding: 0 12px 0 6px;
  // 扁平融入任务栏: 无圆角、无边框、无阴影, 半透明背景
  background-color: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  border: none;
  box-shadow: none;
  gap: 10px;
  cursor: grab;
  user-select: none;
  overflow: hidden;

  &:focus-visible {
    outline: 2px solid var(--lyric-primary);
    outline-offset: -2px;
  }

  &:active { cursor: grabbing; }
}

.coverWrap {
  flex: none;
  width: 28px;
  height: 28px;
}
.cover {
  width: 100%;
  height: 100%;
  border-radius: 5px;
  object-fit: cover;
}
.coverPlaceholder {
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--lyric-primary) 12%, transparent);
  color: var(--lyric-text-muted);
}

.info {
  // 可收缩：宽度紧张时优先让给歌词（歌词是主体，歌名截断比歌词截断可接受）
  flex: 0 1 auto;
  max-width: 160px;
  min-width: 0;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.songName {
  color: var(--lyric-text);
  font-weight: 600;
}
.singer {
  color: var(--lyric-text-muted);
}

.lyricArea {
  flex: auto;
  min-width: 0;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
  line-height: 1.2;
}

// ---------------- 整列上移（复刻 TaskbarLyrics 的上划观感）----------------
// 视口固定两行高并裁切；内部的 .lrcTrack 由 JS 用 transform 上移一行。
// 换行时旧句完整地从顶部滑出、下一句顶上来成为当前行、再下一句补在底部。
// 行高统一用 --bar-row-h：当前行与下一行同高，位移才能精确等于一行，
// 否则两种字号会让"顶上来的位置"错开半行。
.lrcViewport {
  position: relative;
  width: 100%;
  overflow: hidden;
  min-width: 0;
  height: calc(var(--bar-row-h, 19px) * 2);
  contain: paint;
  // 不加 mask-image：见 LyricIsland 里同段说明（遮罩会让滚动中的半行彻底看不见，
  // 视觉上像"少了一行"）。overflow:hidden 已经足够裁切。
}
.lrcTrack {
  display: flex;
  flex-flow: column nowrap;
  min-width: 0;
  will-change: transform;
}
.curLine {
  font-size: 13px;
  font-weight: 600;
  // 当前行取 --color-lyric-played：该变量由 useTheme 统一解析 ——
  // 默认跟随详情页强调色，用户在设置页手动改色后改用自己的颜色。
  color: var(--color-lyric-played, var(--detail-accent-bright, #fff));
  height: var(--bar-row-h, 19px);
  line-height: var(--bar-row-h, 19px);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  // 顶上来时字号会从"下一行"变成"当前行"，与整列上移使用同一时长/缓动，避免两种节奏
  transition: font-size .32s cubic-bezier(.4, 0, .2, 1), color .32s cubic-bezier(.4, 0, .2, 1);
}
.word {
  color: var(--color-lyric-unplay, var(--detail-font-bright, rgba(255, 255, 255, 0.9)));
  // 已唱部分取详情页强调色（对齐详情页 .font-mode 的逐字渐变），未唱部分保持常规文字色
  background-image: linear-gradient(to right, var(--color-lyric-played, var(--detail-accent-bright, #07c556)) 0 var(--word-progress), var(--color-lyric-unplay, var(--detail-font-bright, rgba(255, 255, 255, 0.9))) var(--word-progress) 100%);
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}
.nextLine {
  font-size: 11px;
  color: var(--lyric-text-muted);
  height: var(--bar-row-h, 19px);
  line-height: var(--bar-row-h, 19px);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  transition: font-size .32s cubic-bezier(.4, 0, .2, 1);
}
.emptyLine {
  color: var(--lyric-text-muted);
  font-size: 11px;
  white-space: nowrap;
}

.ctx {
  position: fixed;
  transform: translateY(-100%);
  z-index: 10;
  display: flex;
  flex-flow: column nowrap;
  min-width: 204px;
  max-width: min(280px, calc(100vw - 8px));
  max-height: min(260px, calc(100vh - 8px));
  overflow-y: auto;
  padding: 4px;
  border-radius: 8px;
  background-color: var(--lyric-surface);
  border: 1px solid var(--lyric-border);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--lyric-primary) 18%, transparent);
  button {
    border: none;
    background: none;
    color: var(--lyric-text);
    font-size: 12px;
    padding: 6px 14px;
    text-align: left;
    border-radius: 6px;
    cursor: pointer;
    &:hover { background-color: color-mix(in srgb, var(--lyric-primary) 14%, transparent); }
  }
}
</style>
