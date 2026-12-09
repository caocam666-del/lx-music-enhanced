<template>
  <div data-detail-pane :class="['right', $style.right]" :style="paneStyle" @mouseenter="lyricsHovered = true" @mouseleave="lyricsHovered = false">
    <transition mode="out-in" enter-active-class="animated fadeIn" leave-active-class="animated fadeOut" @after-enter="handleLyricTransitionEnter">
      <div
        v-if="hasLyric"
        v-show="!isShowLrcSelectContent"
        key="lyric"
        ref="dom_lyric"
        :class="['lyric', $style.lyric, { [$style.draging]: isMsDown }, { [$style.lrcActiveZoom]: isZoomActiveLrc }, { [$style.lyricSharp]: !isLyricBlur }]" :style="lrcStyles"
        @wheel="handleWheel" @mousedown="handleLyricMouseDown" @touchstart="handleLyricTouchStart" @click="handleLyricClick"
        @contextmenu.stop="handleShowLyricMenu"
      >
        <div :class="['pre', $style.lyricSpace]" />
        <div ref="dom_lyric_text" />
        <div :class="$style.lyricSpace" />
      </div>
      <div v-else-if="isLyricLoading" key="loading" :class="$style.lyricEmpty" role="status" aria-live="polite">
        {{ $t('lyric__loading') }}
      </div>
      <div v-else key="empty" :class="$style.lyricEmpty" role="status">
        {{ playMusicInfo.musicInfo ? $t('lyric__empty') : $t('player__no_music') }}
      </div>
    </transition>
    <transition enter-active-class="animated fadeIn" leave-active-class="animated fadeOut">
      <div v-if="isShowLyricProgressSetting" v-show="isStopScroll && !isShowLrcSelectContent" :class="$style.skip">
        <div ref="dom_skip_line" :class="$style.line" />
        <span :class="$style.label">{{ timeStr }}</span>
        <base-btn :class="$style.skipBtn" @mouseenter="handleSkipMouseEnter" @mouseleave="handleSkipMouseLeave" @click="handleSkipPlay">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="50%" viewBox="0 0 1024 1024" space="preserve">
            <use xlink:href="#icon-play" />
          </svg>
        </base-btn>
      </div>
    </transition>
    <transition enter-active-class="animated fadeIn" leave-active-class="animated fadeOut">
      <div v-if="isShowLrcSelectContent" ref="dom_lrc_select_content" tabindex="-1" :class="[$style.lyricSelectContent, 'select', 'scroll', 'lyricSelectContent']" @contextmenu="handleCopySelectText">
        <div v-for="(info, index) in lyric.lines" :key="index" :class="[$style.lyricSelectline, { [$style.lrcActive]: lyric.line == index }]">
          <span>{{ info.text }}</span>
          <template v-for="(lrc, i) in info.extendedLyrics" :key="i">
            <br>
            <span :class="$style.lyricSelectlineExtended">{{ lrc }}</span>
          </template>
        </div>
      </div>
    </transition>
    <LyricMenu v-model="lyricMenuVisible" :xy="lyricMenuXY" :lyric-info="lyricInfo" @update-lyric="handleUpdateLyric" />
    <base-btn v-if="isStopScroll && !isShowLrcSelectContent" :class="$style.followBtn" aria-label="回到当前歌词" title="回到当前歌词" @click="handleReturnCurrentLyric">
      <svg viewBox="0 0 451.847 451.847" aria-hidden="true"><use xlink:href="#icon-down" /></svg>
    </base-btn>
    <LyricSettingsFab :lyrics-hovered="lyricsHovered && !isShowLrcSelectContent" :accent="fabAccent" @open-offset="openOffsetMenu" />
  </div>
</template>

<script>
import { clipboardWriteText } from '@common/utils/electron'
import { lyric } from '@renderer/store/player/lyric'
import { playProgress } from '@renderer/store/player/playProgress'
import { isFullscreen } from '@renderer/store'
import {
  isPlay,
  isShowLrcSelectContent,
  isShowPlayComment,
  musicInfo as playerMusicInfo,
  playMusicInfo,
} from '@renderer/store/player/state'
import {
  setMusicInfo,
} from '@renderer/store/player/action'
import { onMounted, onBeforeUnmount, computed, reactive, ref, nextTick, watch } from '@common/utils/vueTools'
import useLyric from '@renderer/utils/compositions/useLyric'
import LyricMenu from './components/LyricMenu.vue'
import LyricSettingsFab from './components/LyricSettingsFab.vue'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { setLyricOffset } from '@renderer/core/lyric'
import useSelectAllLrc from './useSelectAllLrc'

export default {
  components: {
    LyricMenu,
    LyricSettingsFab,
  },
  setup() {
    const isSplitLayout = computed(() => appSetting['playDetail.layout'] === 'split')
    const isZoomActiveLrc = computed(() => appSetting['playDetail.isZoomActiveLrc'])
    const isLyricBlur = computed(() => appSetting['playDetail.isLyricBlur'])
    const isShowLyricProgressSetting = computed(() => appSetting['playDetail.isShowLyricProgressSetting'])

    // Luminous Harmonic: 把「字体」设置同步为 CSS 变量 --app-font。
    // reset.less / luminous.less 之前把字体写死（含中文 :lang 规则），导致
    // 设置页更换字体对歌词无效。现在这些样式改读 var(--app-font)，这里负责写入，
    // 保证主歌词/翻译/罗马音与全应用一起跟随设置。
    watch(() => appSetting['common.font'], (font) => {
      if (font) document.documentElement.style.setProperty('--app-font', font)
      else document.documentElement.style.removeProperty('--app-font')
    }, { immediate: true })

    const hasLyric = computed(() => lyric.lines.length > 0 || Boolean(lyric.text))
    const isLyricLoading = computed(() => Boolean(playMusicInfo.musicInfo && playerMusicInfo.lrc == null))

    // 高亮刷新函数在下方定义；用延迟引用传给 useLyric，避免声明前访问。
    // 行号变化只走这条同步回调（handleScrollLrc 起步即调用），不再走 watch+nextTick。
    let applyLyricDepthRef = () => {}
    const {
      dom_lyric,
      dom_lyric_text,
      dom_skip_line,
      isMsDown,
      isStopScroll,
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
    } = useLyric({ isPlay, lyric, playProgress, isShowLyricProgressSetting, getScrollAnchorRatio: () => isSplitLayout.value ? 0.5 : 0.38, centerActiveLine: () => isSplitLayout.value, onScrollStart: () => { applyLyricDepthRef() } })

    // Keep layout metrics identical for all rows. Depth uses compositor effects,
    // and the active row never inherits a delayed blur from an earlier row.
    const applyLyricDepth = () => {
      const container = dom_lyric.value
      if (!container) return
      const browsing = isStopScroll.value
      container.querySelectorAll('.line-content').forEach((el, i) => {
        const distance = Math.abs(i - lyric.line)
        const active = distance === 0
        el.style.opacity = String(active || browsing ? 1 : Math.max(0.38, 0.72 - distance * 0.075))
        el.style.transform = active && isZoomActiveLrc.value ? 'scale(1.035)' : 'scale(1)'
        el.style.transformOrigin = appSetting['playDetail.style.align'] || 'center'
        el.style.filter = !browsing && isLyricBlur.value && distance > 1
          ? 'blur(' + Math.min(1.2, (distance - 1) * 0.3) + 'px)' : 'none'
        el.style.transitionDelay = '0ms'
      })
    }
    applyLyricDepthRef = applyLyricDepth
    // 行号变化 → onScrollStart 同步刷新；这里只处理其它依赖，避免同一帧重复 apply。
    watch([() => lyric.lines, isLyricBlur, isZoomActiveLrc, isStopScroll,
      () => appSetting['playDetail.style.align']], () => { void nextTick(applyLyricDepth) }, { immediate: true, flush: 'post' })
    const dom_lrc_select_content = useSelectAllLrc()
    // dom_lyric / dom_lyric_text 的尺寸观察由 useLyric 内部唯一的 layoutObserver 负责，
    // 这里不再重复注册，避免一次 resize 触发两次滚动导致抖动。
    watch(isSplitLayout, () => { void nextTick(() => { handleScrollLrc(80) }) })

    watch([isFullscreen, isShowPlayComment], () => {
      setTimeout(handleScrollLrc, 400)
    })

    const lyricMenuVisible = ref(false)
    const lyricMenuXY = reactive({
      x: 0,
      y: 0,
    })
    const lyricInfo = reactive({
      lyric: '',
      tlyric: '',
      rlyric: '',
      lxlyric: '',
      rawlyric: '',
      musicInfo: null,
    })
    const updateMusicInfo = () => {
      lyricInfo.lyric = playerMusicInfo.lrc
      lyricInfo.tlyric = playerMusicInfo.tlrc
      lyricInfo.rlyric = playerMusicInfo.rlrc
      lyricInfo.lxlyric = playerMusicInfo.lxlrc
      lyricInfo.rawlyric = playerMusicInfo.rawlrc
      lyricInfo.musicInfo = playMusicInfo.musicInfo
    }
    const handleShowLyricMenu = event => {
      updateMusicInfo()
      lyricMenuXY.x = event.pageX
      lyricMenuXY.y = event.pageY
      if (lyricMenuVisible.value) return
      void nextTick(() => {
        lyricMenuVisible.value = true
      })
    }
    const handleUpdateLyric = ({ lyric, tlyric, rlyric, lxlyric, offset }) => {
      setMusicInfo({
        lrc: lyric,
        tlrc: tlyric,
        rlrc: rlyric,
        lxlrc: lxlyric,
      })
      console.log(offset)
      setLyricOffset(offset)
    }

    // Luminous Harmonic: 歌词设置浮层 — 鼠标移入歌词区显示，移开收起
    const lyricsHovered = ref(false)
    const fabAccent = computed(() => {
      const detail = document.querySelector('[data-player-detail]')
      return detail ? getComputedStyle(detail).getPropertyValue('--detail-accent-bright').trim() : ''
    })
    const openOffsetMenu = event => {
      lyricMenuXY.x = event?.clientX ?? 0
      lyricMenuXY.y = event?.clientY ?? 0
      lyricMenuVisible.value = true
    }

    const lrcStyles = computed(() => {
      return {
        textAlign: appSetting['playDetail.style.align'],
      }
    })
    // TRANSLATION_SCALE_HELPER_START
    /**
     * 翻译/罗马音行的字号倍数。
     * 100 为默认（与历史 0.58em 完全一致）；非法值一律回退 1，避免歌词尺寸异常。
     */
    const normalizeTranslationScale = value => {
      const num = Number(value)
      if (!Number.isFinite(num) || num <= 0) return 1
      return Math.min(160, Math.max(70, Math.round(num))) / 100
    }
    // TRANSLATION_SCALE_HELPER_END
    const lrcFontSize = computed(() => {
      let size = appSetting['playDetail.style.fontSize'] / 100
      if (isFullscreen.value) size = size *= 1.4
      return {
        '--playDetail-lrc-font-size': size + 'rem',
        // 只作用于 .extended（翻译/罗马音），主歌词仍使用 --playDetail-lrc-font-size
        '--lyric-translation-scale': String(normalizeTranslationScale(appSetting['playDetail.translationFontScale'])),
      }
    })
    // 字号变量 + 字体变量一起作用于歌词面板
    const paneStyle = computed(() => ({
      ...lrcFontSize.value,
      fontFamily: 'var(--app-font, inherit)',
      '--detail-lyric-weight': String(appSetting['playDetail.style.fontWeight'] || 600),
    }))
    // 字号变化会改变每行实际高度，滚动锚点必须按新尺寸重新计算
    watch(() => appSetting['playDetail.translationFontScale'], () => {
      void nextTick(() => { handleScrollLrc(0) })
    })
    watch(() => appSetting['playDetail.style.fontSize'], () => {
      void nextTick(() => { handleScrollLrc(0) })
    })

    // Luminous Harmonic: Ctrl+滚轮在 window 捕获阶段全局缩放歌词字号 —
    // 仅当光标位于歌词区上方时生效; preventDefault 阻止 Chromium 原生页面缩放
    const handleCtrlWheelZoom = (e) => {
      if (!e.ctrlKey) return
      const lyr = document.querySelector('.lyric')
      if (!lyr || !lyr.contains(e.target)) return
      e.preventDefault()
      e.stopPropagation()
      const current = appSetting['playDetail.style.fontSize']
      const next = Math.min(300, Math.max(80, current + (e.deltaY < 0 ? 5 : -5)))
      if (next != current) {
        appSetting['playDetail.style.fontSize'] = next
        updateSetting({ 'playDetail.style.fontSize': next })
      }
    }

    onMounted(() => {
      window.app_event.on('musicToggled', updateMusicInfo)
      window.app_event.on('lyricUpdated', updateMusicInfo)
      // Luminous Harmonic: Ctrl+滚轮在 window 捕获阶段拦截 — Chromium 会把 ctrl+wheel
      // 优先用于页面缩放, 元素级监听可能收不到; 捕获阶段抢先 preventDefault 才能稳定生效
      window.addEventListener('wheel', handleCtrlWheelZoom, { capture: true, passive: false })
    })
    onBeforeUnmount(() => {
      window.removeEventListener('wheel', handleCtrlWheelZoom, { capture: true })
      window.app_event.off('musicToggled', updateMusicInfo)
      window.app_event.off('lyricUpdated', updateMusicInfo)
    })

    return {
      dom_lyric,
      dom_lyric_text,
      dom_skip_line,
      dom_lrc_select_content,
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
      handleLyricTransitionEnter,
      lyric,
      playMusicInfo,
      hasLyric,
      isLyricLoading,
      lrcStyles,
      lrcFontSize,
      paneStyle,
      isShowLrcSelectContent,
      isShowLyricProgressSetting,
      isZoomActiveLrc,
      isLyricBlur,
      isStopScroll,
      lyricMenuVisible,
      lyricMenuXY,
      handleShowLyricMenu,
      handleUpdateLyric,
      lyricInfo,
      lyricsHovered,
      fabAccent,
      openOffsetMenu,
    }
  },
  methods: {
    handleCopySelectText() {
      let str = window.getSelection().toString()
      str = str.trim()
      if (!str.length) return
      clipboardWriteText(str)
    },
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.right {
  flex: 1 1 auto;
  display: flex;
  flex-flow: column nowrap;
  align-items: center;
  justify-content: center;
  padding: 16px 2vw 16px 0;
  position: relative;
  transition: flex-basis @transition-normal;
  min-width: 0;
}
.lyric {
  width: min(100%, 820px);
  text-align: center;
  height: 100%;
  overflow: hidden;
  font-size: var(--playDetail-lrc-font-size, 16px);
  // Luminous Harmonic: 长句歌词换行兜底 — 引擎的行元素是 inline-block,
  // 大字号下可能超出容器被裁切; 强制限制在容器内并允许任意断行
  :global(.line-content), :global(.line), :global(.extended) {
    max-width: 100% !important;
    white-space: normal !important;
  }
  :global(.line-content) {
    overflow-wrap: anywhere;
  }
  // Luminous Harmonic: 歌词模糊化 — 打开时上下渐隐 + 行柔影；关闭时（.lyricSharp）完全清晰
  -webkit-mask-image: linear-gradient(transparent 0%, #fff 14%, #fff 78%, transparent 100%);
  mask-image: linear-gradient(transparent 0%, #fff 14%, #fff 78%, transparent 100%);
  cursor: grab;
  overflow-anchor: none;
  touch-action: none;
  overscroll-behavior: contain;
  scrollbar-width: none;
  &.lyricSharp {
    -webkit-mask-image: none;
    mask-image: none;
    :global {
      .line-content {
        text-shadow: none;
        opacity: .88;
      }
    }
  }
  &.draging {
    cursor: grabbing;
  }
  :global {
    .font-lrc {
      // Luminous Harmonic: 封面取色模式近白、主题模式回退主题文字色（蒙层压暗背景下始终清晰）
      color: var(--detail-font-bright, var(--color-font));
      // 当前行切换时光效平滑过渡到新行（跟随感），不做硬切
      transition: text-shadow .45s ease;
    }
    .line-content {
      position: relative;
      line-height: 1.48;
      font-weight: var(--detail-lyric-weight, 600);
      letter-spacing: -.015em;
      padding: calc(var(--playDetail-lrc-font-size, 16px) * .48) 16px;
      overflow-wrap: break-word;
      // Luminous Harmonic: Pure-music 规则 — 非当前行 = 纯白低透明度, 无阴影无光晕
      // (颜色的"干净"来自: 只给当前行上色, 其余行统一低透明度白 + 可选的距离模糊)
      color: var(--detail-font-bright, var(--color-font));
      opacity: .55;
      transform: scale(1);
      transform-origin: center;
      // Luminous Harmonic: 距离衰减（opacity/scale/filter 平滑过渡）
      // 时长与滚动 560ms 协调：整行淡入并轻微放大，与歌词上移同步收尾
      transition: opacity .4s ease, transform .5s ease, filter .4s ease,
        background-color .5s ease, box-shadow .55s ease, text-shadow .45s ease;
      text-shadow: none;
      background-color: transparent;
      border-radius: 14px;


      &:hover { opacity: .8; }

      .extended {
        // 0.58em 为历史基准；倍数 1 时计算结果与旧值完全一致
        font-size: calc(0.58em * var(--lyric-translation-scale, 1));
        line-height: 1.55;
        font-weight: 400;
        letter-spacing: 0;
        margin-top: 8px;
        opacity: .78;
      }
      &.line-mode {
        .font-lrc {
          transition: @transition-fast;
          transition-property: color;
        }
      }
      &.line-mode.active, &.font-mode.active {
        opacity: 1;
        // Luminous Harmonic: 当前行默认不放大 (对齐 Pure-music — 靠颜色/字重突出, 行高零跳动;
        // "当前行放大"设置开启时由 applyLyricDepth 的 inline scale 提供 1.16)
        transform: scale(1);
        // Luminous Harmonic: 封面取色模式近白、主题模式回退主题文字色
        color: var(--detail-font-bright, var(--color-font));
        font-weight: 600;
        // Luminous Harmonic: 去掉 padding 跳动 (原 .52→.68 的上下变化会让整屏行高抖动)
        padding-top: calc(var(--playDetail-lrc-font-size, 16px) * .52);
        padding-bottom: calc(var(--playDetail-lrc-font-size, 16px) * .52);
        // Luminous Harmonic: Pure-music 当前行无光晕无阴影 (enableGlow 默认 false) —
        // 取色靠颜色本身, 发光只会让字发糊
        text-shadow: none;
      }
      // Luminous Harmonic: Pure-music 规则 — 取色只作用于「当前行」(.active);
      // 已播放行 (.font-mode.played) 是干净的纯白, 绝不取色
      &.line-mode.active .font-lrc {
        // 逐行模式：整行高亮，用强调色混白专用色，亮度明显高于周围歌词
        color: var(--detail-lyric-active, var(--detail-accent-bright, var(--detail-accent-color, var(--color-primary))));
        font-weight: 700;
      }
      // Luminous Harmonic: 当前行字形轮廓发光跟随 ——
      // 逐行模式：整行有文字色，用 text-shadow 贴合字形发光；
      // 逐字模式：文字靠 background-clip:text 填充，text-shadow 会作用于「所有字」
      //          （含未唱的），所以改用 filter:drop-shadow —— 它跟随实际绘制的
      //          已填色字形，未唱的透明字不会被点亮，高亮真正跟着歌词走。
      // 两种模式都不用背景框/矩形光晕。
      &.line-mode.active .font-lrc {
        text-shadow:
          0 0 3px var(--detail-lyric-glow-1, color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 90%, transparent)),
          0 0 8px var(--detail-lyric-glow-2, color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 58%, transparent)),
          0 0 16px var(--detail-lyric-glow-3, color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 32%, transparent));
        animation: lyric-glyph-glow 3.6s ease-in-out infinite;
      }
      // Luminous Harmonic: 逐字模式高亮 = 引擎的 background-size 连续动画（0→100%，
      // linear，逐字时长）驱动的渐变填充 —— 天然与逐字进度同步、丝滑，不做离散
      // 的 text-shadow（会一个字一个字"蹦"出来，且 text-shadow 会把字形晕开显模糊）。
      // "加强字体"靠：更亮的强调色填充 + 字重提升 + 引擎自带 FX 微上抬辉光。
      &.font-mode.active > .line > .font-lrc {
        font-weight: 700;
      }
      &.font-mode .extended .font-lrc {
        transition: @transition-slow;
        transition-property: color;
      }

      &.font-mode > .line > .font-lrc {
        > span {
          transition: none;
          font-size: 1em;
          background-repeat: no-repeat;
          // Luminous Harmonic: 非当前行的 span 一律纯白填充 — 引擎会给已唱 span 留下
          // played 渐变状态, 若不覆盖, 已播放行会整行取色 (Pure-music 取色仅限当前行)
          background-color: color-mix(in srgb, var(--detail-font-bright, var(--color-font)) 48%, transparent);
          -webkit-text-fill-color: transparent;
          -webkit-background-clip: text;
          background-size: 0 100%;
        }
      }
      // 已唱渐变只出现在当前行 — 已播放行保持纯白
      &.font-mode.active > .line > .font-lrc {
        > span {
          // 已唱部分渐变用「强调色混白」的当前行色 — 保证比未唱部分和周围歌词都亮
          background-image: -webkit-linear-gradient(top, var(--detail-lyric-active, var(--detail-accent-bright, var(--detail-accent-color, var(--color-primary)))), var(--detail-lyric-active, var(--detail-accent-bright, var(--detail-accent-color, var(--color-primary)))));
        }
      }
      // Luminous Harmonic: 间奏/纯音乐空行 → 三点呼吸动画（Pure-music 同款）
      &.font-lrc:empty {
        position: relative;
        display: inline-block;
        width: 8px;
        height: 8px;
        background: radial-gradient(circle, currentColor 2.5px, transparent 3px) center / 8px 8px no-repeat;
        animation: lyric-dot-breathe 1.6s ease-in-out infinite;

        &::before,
        &::after {
          content: '';
          position: absolute;
          top: 0;
          width: 8px;
          height: 8px;
          background: radial-gradient(circle, currentColor 2.5px, transparent 3px) center / 8px 8px no-repeat;
          animation: lyric-dot-breathe 1.6s ease-in-out infinite;
        }
        &::before { left: 11px; animation-delay: .2s; }
        &::after { left: 22px; animation-delay: .4s; }
      }
    }
  }
  // p {
  //   padding: 8px 0;
  //   line-height: 1.2;
  //   overflow-wrap: break-word;
  //   transition: @transition-normal !important;
  //   transition-property: color, font-size;
  // }
  // .lrc-active {
  //   color: var(--color-primary);
  //   font-size: 1.2em;
  // }
}
.lyricEmpty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: min(100%, 820px);
  height: 100%;
  color: var(--detail-font-bright, var(--color-font-label));
  text-shadow: var(--detail-font-shadow, none);
  font-size: var(--playDetail-lrc-font-size, 16px);
  opacity: .72;
  text-align: center;
}
@keyframes lyric-dot-breathe {
  0%, 100% { opacity: .3; transform: scale(.85); }
  40% { opacity: 1; transform: scale(1.15); }
}

.lrcActiveZoom {
  overflow-anchor: none;
}

.skip {
  position: absolute;
  top: calc(38% + var(--playDetail-lrc-font-size, 16px) + 4px);
  left: 0;
  // height: 6px;
  width: 100%;
  pointer-events: none;
  // opacity: .5;
  .line {
    border-top: 2px dotted var(--color-primary-dark-100);
    opacity: .15;
    margin-right: 30px;
    -webkit-mask-image: linear-gradient(90deg, transparent 0%, transparent 15%, #fff 100%);
  }
  .label {
    position: absolute;
    right: 30px;
    top: -14px;
    line-height: 1.2;
    font-size: 12px;
    color: var(--detail-font-bright, var(--color-primary-dark-100));
    text-shadow: var(--detail-font-shadow, none);
    opacity: .7;
  }
  .skipBtn {
    position: absolute;
    right: 0;
    top: 0;
    transform: translateY(-50%);
    width: 30px;
    height: 30px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none !important;
    pointer-events: initial;
    transition: @transition-normal;
    transition-property: opacity;
    opacity: .8;
    &:hover {
      opacity: .6;
    }
  }
}
.followBtn {
  // Luminous Harmonic: 顶部 14px 让位给右栏视图切换按钮（viewToggleBtn），下移到其下方
  position: absolute;
  top: 16px;
  right: 12px;
  z-index: 3;
  width: 28px;
  height: 28px;
  padding: 6px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 42%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--glass-card, transparent) 88%, transparent);
  color: var(--detail-font-bright, var(--color-primary));
  box-shadow: 0 4px 14px rgb(0 0 0 / .14);
  opacity: .88;
  transition: opacity @transition-fast, transform @transition-fast, background-color @transition-fast;

  &:hover {
    opacity: 1;
    transform: translateY(-1px);
    background: var(--glass-card-hover, transparent);
  }

  svg { width: 100%; height: 100%; }
}
.lyricSelectContent {
  position: absolute;
  left: 0;
  top: 0;
  // text-align: center;
  height: 100%;
  width: 100%;
  font-size: var(--playDetail-lrc-font-size, 16px);
  z-index: 10;
  color: var(--detail-font-bright, var(--color-400));
  text-shadow: var(--detail-font-shadow, none);

  .lyricSelectline {
    padding: calc(var(--playDetail-lrc-font-size, 16px) / 2) 1px;
    overflow-wrap: break-word;
    transition: @transition-normal !important;
    transition-property: color, font-size;
    line-height: 1.3;
  }
  .lyricSelectlineExtended {
    font-size: 14px;
  }
  .lrcActive {
    color: var(--color-primary);
  }
}

.lyricSpace {
  height: 70%;
}

// Luminous Harmonic: 当前行字形发光呼吸（极缓，不抢歌词滚动节奏）
// 只动 text-shadow：光效贴合笔画轮廓；行内样式只设 opacity/transform/filter，不冲突。
@keyframes lyric-glyph-glow {
  0%, 100% {
    text-shadow:
      0 0 3px var(--detail-lyric-glow-2, color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 58%, transparent)),
      0 0 8px var(--detail-lyric-glow-3, color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 32%, transparent));
  }
  50% {
    text-shadow:
      0 0 4px var(--detail-lyric-glow-1, color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 90%, transparent)),
      0 0 11px var(--detail-lyric-glow-2, color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 58%, transparent)),
      0 0 20px var(--detail-lyric-glow-3, color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 32%, transparent));
  }
}

@media (prefers-reduced-motion: reduce) {
  .lyric :global(.line-content) { transition: none; }
  .lyric :global(.font-lrc > span) { transform: none !important; filter: none !important; }
  .lyric :global(.font-lrc) { animation: none !important; }
  .lyric :global(.font-lrc > span) { animation: none !important; }
}
:global(.disableAnimation) .lyric {
  :global(.line-content) { transition: none; }
  :global(.font-lrc > span) { transform: none !important; filter: none !important; }
  :global(.font-lrc) { animation: none !important; }
  :global(.font-lrc > span) { animation: none !important; }
}
:global(.splitLayout) .right {
  padding: 24px 2vw;
  .lyric { height: 100%; min-height: 0; max-width: 720px; mask-image: linear-gradient(transparent 0%, #fff 18%, #fff 82%, transparent 100%); }
  .lyricSharp { mask-image: none; }
  .lyricSpace { height: 50%; }
}
</style>
