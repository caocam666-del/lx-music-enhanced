<template lang="pug">
//- Luminous Harmonic: Pure-music 风格详情页（保留圆形封面 + 转动）
//- 布局: 左侧封面 → 歌曲/歌手/专辑 → 进度条(横跨) → 底部工具栏(左中右) ; 右侧 LyricPlayer
//- 进出场: 自定义 360ms 入场(entrance 曲线 slide+fade) / 220ms 出场, 替代 animate.css 1s 默认时长
transition(
  :enter-active-class="detailEnterActive" :enter-from-class="detailEnterFrom"
  :leave-active-class="detailLeaveActive" :leave-to-class="detailLeaveTo"
  @before-enter="handleDetailBeforeEnter" @after-enter="handleAfterEnter"
  @before-leave="handleDetailBeforeLeave" @after-leave="handleAfterLeave")
  .container(v-if="isShowPlayerDetail" ref="containerRef" data-player-detail :class="{ splitLayout: appSetting['playDetail.layout'] === 'split', fullscreen: isFullscreen, playing: isPlay, paused: !isPlay, themeBackground: appSetting['playDetail.backgroundMode'] == 'theme' }" :style="detailStyle" @contextmenu="handleContextMenu")
    .bg
    DetailFlowBackground(v-if="appSetting['playDetail.backgroundMode'] != 'theme'" :cover="musicInfo.pic || ''" :palette="coverPalette" :playing="isPlay" :mode="appSetting['playDetail.flowMode']")
    //- Luminous Harmonic: 兜底"X 关闭"按钮, 永远可见 (不依赖 visibled), z-index 高于容器
    ControlBtnsLeftHeader(v-if="appSetting['common.controlBtnPosition'] == 'left'")
    ControlBtnsRightHeader(v-else)
    .main
      //- 左主区
      .left
        // 封面（圆形保留 + 转动 + 换歌过渡）
        .artworkStage
          .artwork(ref="artworkRef" :class="{ artworkSquare: isSquareArtwork }" class="coverTransition")
            img.img(
              v-if="musicInfo.pic"
              ref="artworkImgRef"
              :src="musicInfo.pic"
              @load="handleCoverLoad"
            )
            .emptyArtwork(v-else) LX
            SquareArtworkVisualizer(v-if="isSquareArtwork && appSetting['player.audioVisualization'] && visibled" :size="artworkSize")
            span.artworkCenter(v-if="!isSquareArtwork && appSetting['playDetail.isShowArtworkCenter']")
          // Luminous Harmonic: 环形频谱 — SVG 重写, 用 inline style 设 size 跟随 .artwork 实际尺寸, 频谱位置精确
          common-audio-visualizer(v-if="!isSquareArtwork && appSetting['player.audioVisualization'] && visibled" :style="{ width: soundFieldSize + 'px', height: soundFieldSize + 'px' }" :size="soundFieldSize" :inner-radius-ratio="artworkCoverRatio" class="soundField")
        // 封面正下方：歌名 + 歌手 + 专辑（Pure-music 信息层级; 歌手/专辑可点击跳搜索）
        .meta
          h2.songName {{ musicInfo.name }}
          .singer.linklike(v-if="musicInfo.singer" :title="$t('player__detail_search_singer')" @click.stop="searchKeyword(musicInfo.singer)") {{ musicInfo.singer }}
          .album.linklike(v-if="musicInfo.album" :title="$t('player__detail_search_album')" @click.stop="searchKeyword(musicInfo.album)") {{ musicInfo.album }}


      //- 右栏：歌词/播放列表/评论 三态视图（评论改为视图内嵌，不再 absolute 叠加遮挡歌词）
      transition(enter-active-class="animated fadeIn" leave-active-class="animated fadeOut" mode="out-in")
        LyricPlayer(v-if="detailView === 'lyric'" :key="'lyric-' + (musicInfo.id || 'no-music')")
        detail-playlist(v-else-if="detailView === 'playlist'" :key="'playlist'")
        music-comment(v-else-if="detailView === 'comment'" :key="'comment-' + (musicInfo.id || 'no-music')" class="comment" :show="true" :music-info="playMusicInfo.musicInfo" @close="hideComment")
    //- Keep the fixed-height footer in the layout from the first enter frame.
    play-bar(class="detailFooter")
</template>


<script>
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { ref, watch, computed, onMounted, onBeforeUnmount, nextTick } from '@common/utils/vueTools'
import { measureLayoutRects, planLayoutFlip, createFlipRunner } from './layoutFlip'
import { createArtworkRotation } from './artworkRotation'
import { isFullscreen } from '@renderer/store'
import {
  isShowPlayerDetail,
  isShowPlayComment,
  isPlay,
  musicInfo,
  playMusicInfo,
  coverAccent,
  coverPalette,
} from '@renderer/store/player/state'
import {
  setShowPlayerDetail,
  setShowPlayComment,
  setShowPlayLrcSelectContentLrc,
} from '@renderer/store/player/action'
import { useRouter } from '@common/utils/vueRouter'
import LyricPlayer from './LyricPlayer.vue'
import PlayBar from './PlayBar.vue'
import { detailView as sharedDetailView, toggleDetailView, useDetailCommentViewSync } from './detailViewState'
import DetailPlaylist from './components/DetailPlaylist.vue'
import MusicComment from './components/MusicComment/index.vue'
import ControlBtnsLeftHeader from './ControlBtnsLeftHeader.vue'
import ControlBtnsRightHeader from './ControlBtnsRightHeader.vue'
import { registerAutoHideMounse, unregisterAutoHideMounse } from './autoHideMounse'
import { appSetting } from '@renderer/store/setting'
import { getCoverPalette } from '@renderer/utils/coverPalette'
import { computeDetailAccentStable, DETAIL_FONT_BRIGHT, DETAIL_FONT_SHADOW, DETAIL_LYRIC_SHADOW, DETAIL_SCRIM_OPACITY } from '@renderer/utils/detailAccent'
import DetailFlowBackground from './DetailFlowBackground.vue'
import SquareArtworkVisualizer from './SquareArtworkVisualizer.vue'

export default {
  name: 'CorePlayDetail',
  components: {
    DetailFlowBackground,
    SquareArtworkVisualizer,
    ControlBtnsLeftHeader,
    ControlBtnsRightHeader,
    LyricPlayer,
    PlayBar,
    DetailPlaylist,
    MusicComment,
  },
  setup() {
    const visibled = ref(false)
    const isSquareArtwork = computed(() => appSetting['playDetail.artworkMode'] === 'square')
    // Luminous Harmonic: 详情页进出过渡类名 — 360ms 入场(上滑+淡入, entrance 曲线) / 220ms 出场
    const detailEnterActive = 'detail-slide-enter-active'
    const detailEnterFrom = 'detail-slide-enter-from'
    const detailLeaveActive = 'detail-slide-leave-active'
    const detailLeaveTo = 'detail-slide-leave-to'
    // Luminous Harmonic: 右栏视图状态已提取到 detailViewState 共享模块
    // (底部工具栏的切换按钮与这里共用同一状态)
    const detailView = sharedDetailView
    useDetailCommentViewSync()
    const detailStyle = computed(() => {
      const accent = computeDetailAccentStable({
        coverAccent: coverAccent.value,
        palette: coverPalette.value,
        backgroundMode: appSetting['playDetail.backgroundMode'],
        uiAccent: appSetting['playDetail.uiAccent'],
        hasCover: !!musicInfo.pic,
      })
      return {
        '--detail-background-mode': appSetting['playDetail.backgroundMode'],
        '--detail-accent-color': accent.accentBright,
        '--detail-accent-bright': accent.accentBright,
        // 当前行歌词专用色：向进度条强调色靠拢（70% 强调色+30% 白，比之前更亮更锐），
        // 并用独立的发光变量（单层 color-mix）避免嵌套解析失败。
        '--detail-lyric-active': `color-mix(in srgb, ${accent.accentBright} 70%, white)`,
        '--detail-lyric-glow-1': `color-mix(in srgb, ${accent.accentBright} 90%, transparent)`,
        '--detail-lyric-glow-2': `color-mix(in srgb, ${accent.accentBright} 58%, transparent)`,
        '--detail-lyric-glow-3': `color-mix(in srgb, ${accent.accentBright} 32%, transparent)`,
        '--detail-on-accent': accent.onAccent ?? 'var(--color-on-primary, var(--color-primary-font))',
        '--detail-cover-image': appSetting['playDetail.backgroundMode'] == 'theme' || !musicInfo.pic ? 'none' : `url("${musicInfo.pic}")`,
        '--detail-theme-image': appSetting['playDetail.backgroundMode'] == 'theme' ? 'none' : 'var(--background-image)',
      }
    })

    // Luminous Harmonic: 把 accent color 写到 documentElement, 让 PlayBar (在 .container 外) 也能读取
    // 仅详情页打开时写, 关闭时移除 → 中等模式回退主题色
    // 借鉴 Pure-music 的取色对比策略:
    //  - 封面色只作"强调色" (进度条/按钮背景/歌词高亮)
    //  - 文字/图标用独立的中性高对比色 --detail-font-bright (任何封面色下都清晰)
    //  - 强调色上的文字用亮度对比函数 --detail-on-accent (暗→白, 亮→黑)
    // Luminous Harmonic: k-means 调色板变量 — 前 3 色驱动 .bg 多层径向渐变
    // (注册为 <color> 的 @property + :root transition, 调色板变化 360ms 平滑过渡)
    const PALETTE_VARS = ['--detail-pal-1', '--detail-pal-2', '--detail-pal-3']
    const removePaletteVars = () => {
      for (const v of PALETTE_VARS) document.documentElement.style.removeProperty(v)
    }
    const writePaletteVars = () => {
      if (appSetting['playDetail.backgroundMode'] == 'theme' || !coverPalette.value.length) return
      PALETTE_VARS.forEach((v, i) => {
        const color = coverPalette.value[i]
        if (color) document.documentElement.style.setProperty(v, `rgb(${color})`)
      })
    }

    const writeAccentToRoot = () => {
      if (!isShowPlayerDetail.value) {
        document.documentElement.style.removeProperty('--detail-accent-color')
        document.documentElement.style.removeProperty('--detail-accent-bright')
        document.documentElement.style.removeProperty('--detail-on-accent')
        document.documentElement.style.removeProperty('--detail-font-bright')
        document.documentElement.style.removeProperty('--detail-font-shadow')
        document.documentElement.style.removeProperty('--detail-lyric-shadow')
        document.documentElement.style.removeProperty('--detail-scrim-opacity')
        removePaletteVars()
        return
      }
      if (appSetting['playDetail.backgroundMode'] == 'theme') {
        // 主题模式：accent 用主题色，强调亮化版轻微提亮保证进度条清晰；
        // 文字用主题文字色（--detail-font-bright 回退 --color-font），阴影关闭（主题背景可控，无需强阴影）
        document.documentElement.style.removeProperty('--detail-accent-color')
        document.documentElement.style.setProperty('--detail-accent-bright', 'color-mix(in srgb, var(--color-primary) 82%, white)')
        document.documentElement.style.removeProperty('--detail-on-accent')
        document.documentElement.style.setProperty('--detail-font-bright', 'var(--color-font)')
        document.documentElement.style.setProperty('--detail-font-shadow', 'none')
        document.documentElement.style.removeProperty('--detail-lyric-shadow')
        // 主题背景可控，轻微蒙层统一对比
        document.documentElement.style.setProperty('--detail-scrim-opacity', '0.18')
        removePaletteVars()
        return
      }
      // Luminous Harmonic: 强调色计算已抽到 @renderer/utils/detailAccent（详情页与
      // 桌面歌词/灵动岛共用同一套取色逻辑）。此处只负责写进 :root，数值与抽取前一致。
      const accent = computeDetailAccentStable({
        coverAccent: coverAccent.value,
        palette: coverPalette.value,
        backgroundMode: appSetting['playDetail.backgroundMode'],
        uiAccent: appSetting['playDetail.uiAccent'],
        hasCover: !!musicInfo.pic,
      })
      document.documentElement.style.setProperty('--detail-accent-color', accent.accentColor)
      document.documentElement.style.setProperty('--detail-accent-bright', accent.accentBright)
      document.documentElement.style.setProperty('--detail-on-accent', accent.onAccent)
      // 中性高对比文字色：文字固定近白; 阴影从旧版重阴影 (3px + 12px 光晕) 减为
      // Pure-music 式轻贴边影 — 背景已是柔和色场, 重阴影只会显脏
      document.documentElement.style.setProperty('--detail-font-bright', DETAIL_FONT_BRIGHT)
      document.documentElement.style.setProperty('--detail-font-shadow', DETAIL_FONT_SHADOW)
      // Luminous Harmonic: 歌词专用轻阴影 — 只留 1px 贴边暗线保可读性 (含 12px 光晕的
      // --detail-font-shadow 挂到全部歌词行会在暗背景上显"脏", 用户反馈)
      document.documentElement.style.setProperty('--detail-lyric-shadow', DETAIL_LYRIC_SHADOW)
      // Luminous Harmonic: 收尾蒙层 — 流光层已带 brightness(.72) 预压暗 (Pure-music dark
      // style), 不再按封面亮度分档加深 (会发闷), 固定轻蒙层即可保证文字/UI 清晰
      document.documentElement.style.setProperty('--detail-scrim-opacity', String(DETAIL_SCRIM_OPACITY))
    }
    watch([() => appSetting['playDetail.backgroundMode'], coverAccent, isShowPlayerDetail, () => appSetting['playDetail.uiAccent']], writeAccentToRoot, { immediate: true })
    watch([coverPalette, isShowPlayerDetail, () => appSetting['playDetail.backgroundMode']], writePaletteVars)
    onBeforeUnmount(() => {
      document.documentElement.style.removeProperty('--detail-accent-color')
      document.documentElement.style.removeProperty('--detail-accent-bright')
      document.documentElement.style.removeProperty('--detail-on-accent')
      document.documentElement.style.removeProperty('--detail-font-bright')
      document.documentElement.style.removeProperty('--detail-font-shadow')
      document.documentElement.style.removeProperty('--detail-lyric-shadow')
      document.documentElement.style.removeProperty('--detail-scrim-opacity')
      removePaletteVars()
    })

    // Luminous Harmonic: 频谱跟随 .artwork 实际尺寸 — 用 ref 测 .artwork width, 让 .soundField = artwork + 40px
    const artworkRef = ref(null)
    const artworkImgRef = ref(null)
    const containerRef = ref(null)

    /**
     * 一次性动画工具：所有 WAAPI 动画集中登记，切换/卸载时统一取消，
     * 避免残留 fill 样式影响下一次进出场。
     */
    let motionAnimations = []
    const motionReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.classList.contains('disableAnimation')
    const cancelMotion = () => {
      for (const animation of motionAnimations) {
        try { animation.cancel() } catch {}
      }
      motionAnimations = []
    }
    const playMotion = (element, keyframes, options, holdOnFinish = false) => {
      if (!element || typeof element.animate !== 'function') return null
      const animation = element.animate(keyframes, options)
      motionAnimations.push(animation)
      const release = () => {
        const index = motionAnimations.indexOf(animation)
        if (index > -1) motionAnimations.splice(index, 1)
        try { animation.cancel() } catch {}
      }
      animation.onfinish = () => {
        // holdOnFinish：离场飞回需要保留最后一帧直到容器移除
        if (!holdOnFinish) release()
      }
      animation.oncancel = () => {
        const index = motionAnimations.indexOf(animation)
        if (index > -1) motionAnimations.splice(index, 1)
      }
      return animation
    }
    const DETAIL_EASE = 'cubic-bezier(.22,.78,.25,1)'

    /** 错峰入场：封面由 FLIP 负责，其余区域依次浮现，整体不超过约 480ms。 */
    const playEntranceStagger = (rootElement) => {
      if (motionReduced()) return
      const root = rootElement ?? containerRef.value
      if (!root?.querySelector) return
      const meta = root.querySelector('.meta')
      const footer = root.querySelector('.detailFooter')
      // 右栏在播放列表/评论视图下没有 data-detail-pane，退化为按位置取
      const right = root.querySelector('[data-detail-pane]') ?? root.querySelector('.main > .right')
      // fill: backwards —— 延迟期间就应用首帧，避免元素先完整显示再跳回透明
      playMotion(meta, [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 300, delay: 90, easing: DETAIL_EASE, fill: 'backwards' })
      playMotion(footer, [
        { opacity: 0, transform: 'translateY(10px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 320, delay: 60, easing: DETAIL_EASE, fill: 'backwards' })
      playMotion(right, [
        { opacity: 0, transform: 'translateX(12px)' },
        { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 340, delay: 130, easing: DETAIL_EASE, fill: 'backwards' })
    }

    /**
     * 常规 / 两栏布局切换：自然形变 FLIP。
     * 关键点（避免之前的"撞 / 弹跳"）：
     *  - flush:'pre' 时先测 First（旧布局）
     *  - nextTick 后 DOM 已是新布局，在同一帧内直接测 Last 并 animate（不再额外 rAF），
     *    避免中间裸露一帧"新布局无变换"造成的跳变
     *  - 只测互不嵌套的顶层块，避免双重 transform 叠加
     */
    const layoutFlip = createFlipRunner()
    let layoutFirstRects = null
    const cancelLayoutFlip = () => { layoutFlip.cancel() }
    const playLayoutFlip = () => {
      const first = layoutFirstRects
      layoutFirstRects = null
      if (!first?.size || motionReduced()) return
      const root = containerRef.value
      if (!root) return
      cancelLayoutFlip()
      const last = measureLayoutRects(root)
      const plans = planLayoutFlip(first, last)
      if (!plans.length) return
      // 取消参与元素上仍在跑的入场 FLIP，避免两段 transform 覆盖
      for (const element of first.keys()) {
        if (typeof element?.getAnimations !== 'function') continue
        for (const animation of element.getAnimations()) {
          try { animation.cancel() } catch {}
        }
      }
      layoutFlip.play(plans)
    }

    /**
     * 方形 / 圆形封面切换：
     * 圆角由 CSS 过渡；旋转由 artworkRotation 控制 —— 方形时平滑转回 0° 正立，
     * 避免冻结在倾斜角度被裁切；圆形时恢复黑胶旋转。
     */
    const artworkRotation = createArtworkRotation()
    const getArtworkImg = () => artworkImgRef.value ?? artworkRef.value?.querySelector?.('img') ?? null
    const playArtworkMorph = () => {
      artworkRotation.sync(getArtworkImg(), isSquareArtwork.value, motionReduced(), isPlay.value)
    }
    watch(isSquareArtwork, () => { void nextTick(playArtworkMorph) }, { flush: 'post' })
    // 圆形模式下播放/暂停控制黑胶旋转；方形模式保持正立
    watch(isPlay, () => {
      if (!isSquareArtwork.value) {
        const img = getArtworkImg()
        if (img) img.style.animationPlayState = isPlay.value ? '' : 'paused'
      }
    })
    const artworkSize = ref(320)
    const updateArtworkSize = () => {
      if (artworkRef.value) {
        // clientWidth ignores the FLIP transform, unlike getBoundingClientRect.
        const w = artworkRef.value.clientWidth ?? artworkRef.value.getBoundingClientRect().width
        if (w > 0) artworkSize.value = Math.round(w)
      }
    }
    let artworkResizeObserver = null
    // The detail root starts behind v-if, so mounted commonly has no artwork.
    // Rebind whenever that real element appears, disappears or is replaced.
    watch(artworkRef, element => {
      artworkResizeObserver?.disconnect()
      artworkResizeObserver = null
      if (!element) return
      if (typeof ResizeObserver !== 'undefined') {
        artworkResizeObserver = new ResizeObserver(updateArtworkSize)
        artworkResizeObserver.observe(element)
      }
      void nextTick(updateArtworkSize)
    }, { flush: 'post', immediate: true })
    // 封面 img 每次重新挂载（详情页重新打开）都要同步旋转状态：
    // 方形模式必须立即正立锁定，否则 CSS 默认旋转动画会让方形封面转起来。
    watch(artworkImgRef, img => {
      if (!img) return
      if (isSquareArtwork.value) {
        img.style.animation = 'none'
        img.style.transform = 'rotate(0deg)'
        img.style.animationPlayState = ''
      } else {
        img.style.animation = ''
        img.style.transform = ''
        img.style.animationPlayState = isPlay.value ? '' : 'paused'
      }
    }, { flush: 'post', immediate: true })
    watch(() => appSetting['playDetail.layout'], () => {
      // flush:'pre' 时 DOM 尚未更新，先测量 First（旧布局）
      layoutFirstRects = motionReduced() ? null : measureLayoutRects(containerRef.value)
      void nextTick(() => {
        updateArtworkSize()
        // 同帧 measure Last + animate，不包 rAF，避免中间帧裸露造成跳变
        playLayoutFlip()
      })
    }, { flush: 'pre' })
    onMounted(() => {
      updateArtworkSize()
      window.addEventListener('resize', updateArtworkSize)
    })
    onBeforeUnmount(() => {
      window.removeEventListener('resize', updateArtworkSize)
      artworkResizeObserver?.disconnect()
      artworkResizeObserver = null
      cancelMotion()
      cancelLayoutFlip()
      layoutFirstRects = null
      artworkRotation.dispose()
    })
    // 频谱容器 size = artworkSize + 72, innerR = (size/2) * innerRadiusRatio
    // Luminous Harmonic: 外扩从 40px 提到 72px — 频谱条长从 18px 增到 ~34px, 环形频谱肉眼可见
    const soundFieldSize = computed(() => artworkSize.value + 72)
    const artworkCoverRatio = computed(() => {
      const total = soundFieldSize.value
      if (total <= 0) return 0.85
      return artworkSize.value / total
    })
    const handleCoverLoad = event => {
      const image = event.target
      if (!image?.naturalWidth || !image.naturalHeight) return
      // Luminous Harmonic: 升级为 Lab k-means 调色板取色 (Pure-music 手法) —
      // 替代原 1x1 平均色: 主色更准, 且产出 4 色调色板驱动多层流光背景
      const result = getCoverPalette(image, image.currentSrc || image.src || '')
      if (!result) return
      coverAccent.value = result.accent
      coverPalette.value = result.palette
    }

    let clickTime = 0

    const hide = () => {
      setShowPlayerDetail(false)
    }

    // Luminous Harmonic: 歌手/专辑点击 → 跳搜索页搜该关键词（对标 Pure-music 的信息跳转）
    const router = useRouter()
    const searchKeyword = keyword => {
      if (!keyword) return
      setShowPlayerDetail(false)
      void router.push({ path: '/search', query: { text: keyword } }).catch(_ => _)
    }

    // Luminous Harmonic: ESC 快捷键退出播放详情页
    const handleEscapeKeydown = (e) => {
      if (e.key !== 'Escape') return
      if (!isShowPlayerDetail.value) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      const tag = (e.target?.tagName || '').toLowerCase()
      if (['input', 'textarea', 'select'].includes(tag)) return
      if (e.target?.isContentEditable) return
      hide()
      e.preventDefault()
      e.stopPropagation()
    }
    onMounted(() => { window.addEventListener('keydown', handleEscapeKeydown, true) })
    onBeforeUnmount(() => { window.removeEventListener('keydown', handleEscapeKeydown, true) })
    const handleContextMenu = () => {
      if (window.performance.now() - clickTime > 400) {
        clickTime = window.performance.now()
        return
      }
      clickTime = 0
      hide()
    }

    const hideComment = () => {
      setShowPlayComment(false)
    }

    const handleDetailBeforeEnter = element => {
      cancelLayoutFlip()
      const source = document.querySelector('#player [data-player-artwork] img')
      const sourceRect = source?.getBoundingClientRect()
      const sourceRadius = source ? getComputedStyle(source).borderRadius : '10px'
      // before-enter 时子节点已挂载但尚未插入文档：此处同步起动画可避免「先显示再透明」的闪烁
      playEntranceStagger(element)
      // 封面 FLIP 需要真实布局坐标，等一帧后再测
      requestAnimationFrame(() => {
        const target = artworkRef.value
        if (!target) return
        const rect = target.getBoundingClientRect()
        const targetRadius = getComputedStyle(target).borderRadius
        const reduced = motionReduced()
        if (!sourceRect?.width || !rect.width || reduced || typeof target.animate !== 'function') {
          target.animate?.([{ opacity: 0.82, transform: 'scale(.97)' }, { opacity: 1, transform: 'scale(1)' }], { duration: reduced ? 1 : 180, easing: 'ease-out' })
          return
        }
        const dx = sourceRect.left + sourceRect.width / 2 - rect.left - rect.width / 2
        const dy = sourceRect.top + sourceRect.height / 2 - rect.top - rect.height / 2
        const scale = Math.min(1.15, Math.max(0.12, sourceRect.width / rect.width))
        const animation = target.animate([
          { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, borderRadius: sourceRadius, opacity: 0.92, offset: 0 },
          { transform: 'translate(0, 0) scale(1)', borderRadius: targetRadius, opacity: 1, offset: 1 },
        ], { duration: 420, easing: DETAIL_EASE, fill: 'both' })
        animation.onfinish = () => { animation.cancel(); target.style.transform = '' }
      })
    }

    /**
     * 关闭详情：反向 FLIP —— 封面缩小飞回主播放栏封面，整体同时淡出。
     * 找不到源封面或用户要求减少动效时，退回原本的整体淡出。
     */
    const handleDetailBeforeLeave = element => {
      cancelMotion()
      cancelLayoutFlip()
      if (motionReduced()) return
      const root = element ?? containerRef.value
      const target = root?.querySelector('.artwork')
      const source = document.querySelector('#player [data-player-artwork] img')
      const sourceRect = source?.getBoundingClientRect()
      const rect = target?.getBoundingClientRect()
      if (!target || !sourceRect?.width || !rect?.width || typeof target.animate !== 'function') return
      // 若入场 FLIP 还在跑，先取消，避免两段 transform 互相覆盖
      if (typeof target.getAnimations === 'function') {
        for (const animation of target.getAnimations()) {
          try { animation.cancel() } catch {}
        }
      }
      const dx = sourceRect.left + sourceRect.width / 2 - rect.left - rect.width / 2
      const dy = sourceRect.top + sourceRect.height / 2 - rect.top - rect.height / 2
      const scale = Math.max(0.12, Math.min(1, sourceRect.width / rect.width))
      playMotion(target, [
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0.35 },
      ], { duration: 240, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' }, true)
    }

    const handleAfterEnter = () => {
      if (isFullscreen.value) registerAutoHideMounse()
      visibled.value = true
      // Luminous Harmonic: 详情页打开后 .artwork 已渲染, 重新测尺寸让频谱精确贴合封面
      void nextTick(updateArtworkSize)
    }

    const handleAfterLeave = () => {
      cancelMotion()
      cancelLayoutFlip()
      setShowPlayLrcSelectContentLrc(false)
      hideComment(false)
      visibled.value = false
      unregisterAutoHideMounse()
    }

    watch(isFullscreen, isFullscreen => {
      (isFullscreen ? registerAutoHideMounse : unregisterAutoHideMounse)()
    })

    return {
      appSetting,
      isSquareArtwork,
      coverPalette,
      detailStyle,
      detailEnterActive,
      detailEnterFrom,
      detailLeaveActive,
      detailLeaveTo,
      detailView,
      toggleDetailView,
      handleCoverLoad,
      coverAccent,
      soundFieldSize,
      artworkCoverRatio,
      artworkRef,
      artworkImgRef,
      containerRef,
      playMusicInfo,
      isShowPlayerDetail,
      isShowPlayComment,
      musicInfo,
      isPlay,
      hide,
      searchKeyword,
      handleContextMenu,
      hideComment,
      handleAfterEnter,
      handleDetailBeforeEnter,
      handleDetailBeforeLeave,
      handleAfterLeave,
      visibled,
      isFullscreen,
    }
  },
}
</script>


<style lang="less">
@import '@renderer/assets/styles/layout.less';

@control-btn-width: @height-toolbar * .26;

// Luminous Harmonic: 调色板变量注册为可插值颜色 (Chromium @property) —
// 换歌时 .bg 多层渐变 360ms 平滑过渡, 而非瞬间跳变 (background-image 本身不可过渡)
@property --detail-pal-1 { syntax: '<color>'; inherits: true; initial-value: rgba(0, 0, 0, 0); }
@property --detail-pal-2 { syntax: '<color>'; inherits: true; initial-value: rgba(0, 0, 0, 0); }
@property --detail-pal-3 { syntax: '<color>'; inherits: true; initial-value: rgba(0, 0, 0, 0); }
:root {
  transition: --detail-pal-1 .36s ease-out, --detail-pal-2 .36s ease-out, --detail-pal-3 .36s ease-out;
}

// Luminous Harmonic: 详情页进出过渡 — 参考 Pure Music 桌面端：整页从播放栏封面
// 附近轻柔升起并微微放大展开，收起时回落到播放栏方向。封面 FLIP 叠加其上。
.detail-slide-enter-active {
  animation: detail-slide-in 440ms cubic-bezier(.22,1,.36,1) both;
  transform-origin: 50% 88%;
}
.detail-slide-leave-active {
  animation: detail-slide-out 320ms cubic-bezier(.4,0,.2,1) both;
  transform-origin: 50% 88%;
  pointer-events: none;
}
@keyframes detail-slide-in {
  from { opacity: 0; transform: translateY(26px) scale(.965); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes detail-slide-out {
  from { opacity: 1; transform: translateY(0) scale(1); }
  to { opacity: 0; transform: translateY(22px) scale(.97); }
}
@media (prefers-reduced-motion: reduce) {
  .detail-slide-enter-active,
  .detail-slide-leave-active {
    animation-duration: 1ms;
  }
}


.container {
  position: absolute;
  display: flex;
  flex-flow: column nowrap;
  width: 100%;
  height: 100%;
  top: 0;
  left: 0;
  // Luminous Harmonic: 容器背景半透明 → 让 .bg/.bgCoverBlur 流光层透出
  z-index: 10;
  -webkit-app-region: no-drag;
  overflow: hidden;
  border-radius: @radius-border;
  color: var(--detail-font-bright, var(--color-font));
  contain: strict;
  isolation: isolate;
  box-sizing: border-box;
  // Window controls are absolutely positioned in both flex and split layouts.
  padding-top: 52px;
  // Luminous Harmonic: 容器背景半透明 → 让底层 .bg 中性基底透出
  // Luminous Harmonic: 容器底色必须不透明（DetailFlowBackground canvas 本身也是不透明覆盖层），
  // 之前用 78% 导致主题配色模式下透出下层设置页内容
  background-color: var(--luminous-bg-base, var(--color-content-background, #f7f9fb));

  * { box-sizing: border-box; }
}
.bg {
  position: absolute;
  width: 100%;
  height: 100%;
  top: 0;
  left: 0;
  // Luminous Harmonic: 中性基底 — Pure-music _kDarkNeutralBackground #171717 / light #F0F0F0
  // (accent 仅极轻染色, 色彩场全部交给流光层)
  background: linear-gradient(175deg,
    color-mix(in srgb, var(--detail-accent-color) 7%, var(--luminous-bg-base, #171717)),
    var(--luminous-bg-base, #171717) 70%);
  z-index: -3;
}
// Luminous Harmonic: 收尾蒙层 — 流光层已带 brightness(.72) 预压暗 (Pure-music dark style),
// 只需固定轻蒙层 + Pure-music 式边缘渐晕 (edgeAlpha 0.05, 略加强保证 UI 可读)
.bgScrim {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(120% 120% at 50% 50%, transparent 62%, rgb(0 0 0 / .1) 100%),
    rgb(0 0 0 / .1);
}
.themeBackground {
  .bg {
    background:
      radial-gradient(58% 46% at 24% 20%, color-mix(in srgb, var(--color-primary) 20%, transparent), transparent 70%),
      radial-gradient(46% 40% at 78% 30%, color-mix(in srgb, var(--color-primary) 15%, transparent), transparent 72%),
      radial-gradient(56% 54% at 60% 84%, color-mix(in srgb, var(--color-primary) 13%, transparent), transparent 76%),
      radial-gradient(42% 42% at 16% 88%, color-mix(in srgb, var(--color-primary) 11%, transparent), transparent 72%),
      radial-gradient(circle at 16% 14%, color-mix(in srgb, var(--color-primary) 26%, transparent), transparent 50%),
      radial-gradient(circle at 84% 86%, color-mix(in srgb, var(--color-primary) 18%, transparent), transparent 52%),
      // 底层渐变全部以不透明基色 --luminous-bg-base 调和，确保详情页主题配色 100% 不透底
      linear-gradient(135deg,
        color-mix(in srgb, var(--luminous-bg-base, #f7f9fb) 90%, var(--color-primary)),
        var(--luminous-bg-base, #f7f9fb) 58%,
        color-mix(in srgb, var(--luminous-bg-base, #f7f9fb) 94%, var(--color-primary)));
    background-size: auto, auto, auto, auto, auto, auto, auto;
    background-position: center, center, center, center, center, center, center;
  }
}

.main {
  flex: auto;
  min-height: 0;
  overflow: hidden;
  display: flex;
  margin: 0 44px;
  gap: 4vw;
  position: relative;
  z-index: 1;
}
.left {
  flex: 0 0 min(42%, 500px);
  justify-content: center;
  min-width: 0;
  position: relative;
  display: flex;
  flex-flow: column nowrap;
  align-items: center;
  padding: 24px 20px 18px;
  overflow: hidden;
  transition: flex-basis @transition-normal;
}

// Luminous Harmonic: Pure-music 风格 - 歌曲/歌手/专辑在封面正下方
.meta {
  text-align: center;
  margin-top: 18px;
  margin-bottom: 8px;
  max-width: 380px;
  width: 100%;
}
.songName {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.2;
  // Luminous Harmonic: 封面取色模式近白、主题模式回退主题文字色（蒙层压暗背景下始终清晰）
  color: var(--detail-font-bright, var(--color-font));
  letter-spacing: .2px;
  // Luminous Harmonic: 阴影统一走 --detail-font-shadow（主题模式为 none，封面取色模式为深柔影）
  text-shadow: var(--detail-font-shadow, 0 1px 2px rgb(0 0 0 / .55));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.singer {
  margin-top: 8px;
  // Luminous Harmonic: Pure-music 歌手规格 — 16px / onSurface 70% / 无重阴影
  font-size: 16px;
  color: var(--detail-font-bright, var(--color-font));
  opacity: .7;
  text-shadow: var(--detail-font-shadow, none);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
// Luminous Harmonic: 专辑行（Pure-music 信息层级：标题/艺术家/专辑）
.album {
  margin-top: 5px;
  font-size: 12px;
  color: var(--detail-font-bright, var(--color-font));
  opacity: .7;
  text-shadow: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// Luminous Harmonic: 歌手/专辑可点击跳搜索 — hover 下划线提示可交互
.linklike {
  cursor: pointer;
  transition: opacity @motion-fast @ease-standard;

  &:hover {
    opacity: 1 !important;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

// Luminous Harmonic: 原"占位底部工具栏"的 8 组死样式（.progressBar/.bar/.toolbar*/.btn/.btnPlay）已随
// 占位脚本一并移除 — 底部控制实际由 PlayBar 组件渲染

.artworkStage {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  flex: 0 1 auto;
  min-height: 0;
  padding: 28px 0;
}
// The artwork is FLIP-animated from the playback-bar thumbnail in the enter hook.
.coverTransition { will-change: transform; }
.artwork {
  position: relative;
  // Luminous Harmonic: 干净的旋转封面 — 无留白/无渐变环/无白线圈
  // (用户反馈: 去掉封面外的留白和两圈白线); 尺寸约束保持
  width: min(100%, clamp(160px, 27vw, 380px), max(120px, calc(100vh - 350px)));
  min-width: 0;
  aspect-ratio: 1;
  border-radius: 50%;
  overflow: hidden;
  box-shadow: 0 18px 50px rgb(0 0 0 / .35);
  isolation: isolate;
  z-index: 1;
  // 方形/圆形切换时圆角平滑形变，避免硬切
  transition: border-radius 320ms cubic-bezier(.22,.78,.25,1);
}
.img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  border-radius: inherit;
  opacity: 1;
  // Luminous Harmonic: 动画默认 running, 暂停由 inline style :animation-play-state 控制 (isPlay 绑定)
  animation: detail-artwork-spin 24s linear infinite;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / .12);
}
.artworkCenter {
  position: absolute;
  z-index: 2;
  // Luminous Harmonic: 黑胶中心点缩小弱化（14px 芯 + 3px 环），减少对封面主体的遮挡
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--color-app-background) 82%, transparent);
  border: 3px solid rgb(255 255 255 / .72);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--detail-accent-color) 38%, transparent), 0 2px 8px color-mix(in srgb, var(--color-app-background) 38%, transparent);
  pointer-events: none;
}
.emptyArtwork {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  border-radius: inherit;
  color: rgb(255 255 255 / .86);
  background: radial-gradient(circle closest-side, color-mix(in srgb, var(--detail-accent-color) 70%, transparent), color-mix(in srgb, var(--color-app-background) 86%, transparent));
  font: 700 28px Consolas, monospace;
}
.soundField {
  // Luminous Harmonic: SVG 频谱 — 用 inline style 控制 size, position: absolute 居中于 .artworkStage
  position: absolute !important;
  top: 50% !important;
  left: 50% !important;
  transform: translate(-50%, -50%) !important;
  // Luminous Harmonic: SVG color 继承 — 让频谱条读 accent (详情页 accent 透传)
  color: var(--detail-accent-bright, var(--color-primary)) !important;
  pointer-events: none;
  overflow: visible !important;
}

@keyframes detail-artwork-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 760px) {
  .main { margin: 0 16px; gap: 12px; }
  .left { flex-basis: 34%; padding: 22px 10px 12px; }
  // Luminous Harmonic: 去掉 min-width:120px（极窄窗口 <410px 时会溢出裁切），改由宽度约束自适应
  .artwork { width: min(100%, 28vw, max(100px, calc(100vh - 330px))); min-width: 0; }
  .artworkCenter { width: 16px; height: 16px; border-width: 4px; }
  .songName { font-size: 18px; }
  .singer { font-size: 12px; margin-top: 5px; }
  .album { font-size: 11px; margin-top: 4px; }
}

// Luminous Harmonic: 评论视图 — 右栏视图化后为常规流内布局（不再 absolute 叠加遮挡歌词）
.comment {
  position: relative;
  width: 100%;
  height: 100%;
  margin-left: 0;
}

// Luminous Harmonic: 右栏视图切换按钮（歌词/播放列表两态循环）— 与 followBtn 同款玻璃小圆钮
// top 74px = 顶栏 60px + 14px，对齐右栏顶部，避开顶栏右侧的窗口控制按钮
@media (prefers-reduced-motion: reduce) {
  .flowMask,
  .flowTex { animation: none; }
}

.artworkSquare {
  border-radius: clamp(12px, 1.8vw, 22px);
  // 旋转动画保留但由 animation-play-state 暂停：直接移除会让封面角度瞬间跳回 0°
}
@media (prefers-reduced-motion: reduce) {
  .img, .coverTransition { animation: none; }
  .artwork { transition: none; }
}
:global(.disableAnimation) .img { animation: none; }
:global(.disableAnimation) .artwork { transition: none; }
@media (max-height: 620px) {
  .left { padding-top: 8px; padding-bottom: 8px; }
  .artworkStage { padding: 10px 0; }
  .meta { margin-top: 8px; }
}

// Split-pane mode keeps transport under the cover while the lyric panel runs
// uninterrupted down the right pane. It reuses the same mounted player state.
.container.splitLayout {
  display: grid;
  grid-template-columns: minmax(300px, 44%) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  padding: 52px 24px 8px;
  column-gap: 24px;
  .main { display: contents; }
  .main > .left { grid-column: 1; grid-row: 1; padding: 12px 18px; }
  .main > :not(.left) { grid-column: 2; grid-row: 1 / 3; min-height: 0; min-width: 0; }
  .detailFooter { grid-column: 1; grid-row: 2; }
  .artwork { width: min(100%, 30vw, max(120px, calc(100vh - 410px))); }
  .meta { margin-top: 12px; }
}
@media (max-width: 780px) {
  .container.splitLayout { grid-template-columns: minmax(220px, 43%) minmax(0, 1fr); column-gap: 12px; padding-inline: 12px; }
}
@media (max-width: 590px) {
  .container.splitLayout { display: flex; padding: 52px 0 0; }
  .container.splitLayout .main { display: flex; margin: 0 12px; gap: 12px; }
  .container.splitLayout .main > .left { flex: 0 0 40%; padding: 8px; }
}

</style>
