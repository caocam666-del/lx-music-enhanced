<template lang="pug">
//- Luminous Harmonic: 功能按钮组 — part='all' 渲染全部 (默认, 其他调用方不变);
//- part='left' / 'right' 只渲染对应半组, 供详情页底栏把功能按钮
//- 均匀分布到播放控制两侧 (左组: 桌面歌词/频谱/视图切换/评论;
//- 右组: 音效/倍速/音量/播放模式/收藏)
div(:data-detail-tools-group="part" :class="$style.footerLeftControlBtns")
  template(v-if="part === 'all' || part === 'left'")
    button(data-artwork-mode-toggle :class="$style.footerLeftControlBtn" :aria-label="nextArtworkTitle" :title="nextArtworkTitle" :aria-pressed="isSquareArtwork" @click="toggleArtworkMode")
      svg(v-if="isSquareArtwork" viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true")
        circle(cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2")
        circle(cx="12" cy="12" r="2.5" fill="currentColor")
      svg(v-else viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true")
        rect(x="4" y="4" width="16" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2")
    button(data-detail-layout-toggle :class="$style.footerLeftControlBtn" :aria-label="nextLayoutTitle" :title="nextLayoutTitle" :aria-pressed="isSplitLayout" @click="toggleLayout")
      svg(viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true")
        rect(x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.7")
        path(:d="isSplitLayout ? 'M3 16h18' : 'M11 4v16'" fill="none" stroke="currentColor" stroke-width="1.7")
    button(:class="[$style.footerLeftControlBtn, $style.lrcBtn]" :aria-label="toggleDesktopLyricBtnTitle" @click="toggleDesktopLyric" @contextmenu="toggleLockDesktopLyric")
      svg(v-show="appSetting['desktopLyric.enable']" version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="125%" viewBox="0 0 512 512" space="preserve")
        use(xlink:href="#icon-desktop-lyric-on")
      svg(v-show="!appSetting['desktopLyric.enable']" version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="125%" viewBox="0 0 512 512" space="preserve")
        use(xlink:href="#icon-desktop-lyric-off")
    button(:class="[$style.footerLeftControlBtn, { [$style.active]: appSetting['player.audioVisualization'] }]" :aria-label="$t('audio_visualization')" @click="toggleAudioVisualization")
      svg(version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" width="95%" viewBox="0 0 24 24" space="preserve")
        use(xlink:href="#icon-audio-wave")
    // Luminous Harmonic: 歌词/播放列表 视图切换 — 纯图标三线设计:
    // 歌词 = 上下短中间长三条线; 播放列表 = 上中下等长三条线 (图标指向点击后将切换到的视图)
    button(:class="[$style.footerLeftControlBtn, { [$style.active]: detailView === 'playlist' }]" :aria-label="detailView === 'playlist' ? $t('player__detail_view_lyric') : $t('player__detail_view_playlist')" :title="detailView === 'playlist' ? $t('player__detail_view_lyric') : $t('player__detail_view_playlist')" @click="toggleDetailView")
      svg(v-if="detailView !== 'playlist'" version="1.1" xmlns="http://www.w3.org/2000/svg" width="95%" viewBox="0 0 24 24" space="preserve")
        g(fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")
          line(x1="8" y1="6" x2="16" y2="6")
          line(x1="4" y1="12" x2="20" y2="12")
          line(x1="8" y1="18" x2="16" y2="18")
      svg(v-else version="1.1" xmlns="http://www.w3.org/2000/svg" width="95%" viewBox="0 0 24 24" space="preserve")
        g(fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")
          line(x1="4" y1="6" x2="20" y2="6")
          line(x1="4" y1="12" x2="20" y2="12")
          line(x1="4" y1="18" x2="20" y2="18")
    button(:class="[$style.footerLeftControlBtn, {[$style.active]: isShowPlayComment}]" :aria-label="$t('comment__show')" @click="toggleVisibleComment")
      svg(version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" width="95%" viewBox="0 0 24 24" space="preserve")
        use(xlink:href="#icon-comment")
  template(v-if="part === 'all' || part === 'right'")
    common-sound-effect-btn
    common-playback-rate-btn
    common-volume-btn
    common-toggle-play-mode-btn
    button(:class="$style.footerLeftControlBtn" :aria-label="$t('player__add_music_to')" @click="isShowAddMusicTo = true")
      svg(version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512" space="preserve")
        use(xlink:href="#icon-add-2")
  common-list-add-modal(v-model:show="isShowAddMusicTo" :music-info="playMusicInfo.musicInfo")

</template>

<script>
import { ref, computed } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { useToggleVisualization } from '@renderer/utils/compositions/useToggleVisualization'

import {
  isShowPlayComment,
  playMusicInfo,
} from '@renderer/store/player/state'
import {
  setShowPlayComment,
} from '@renderer/store/player/action'

import { detailView, toggleDetailView } from '../detailViewState'
import useNextTogglePlay from '@renderer/utils/compositions/useNextTogglePlay'
import useToggleDesktopLyric from '@renderer/utils/compositions/useToggleDesktopLyric'
import { appSetting, updateSetting } from '@renderer/store/setting'

export default {
  props: {
    // Luminous Harmonic: part 模式 — 'all' 渲染全部 (默认, 其他调用方不变),
    // 'left'/'right' 只渲染对应半组, 供详情页底栏把功能按钮分布到播放控制两侧
    part: {
      type: String,
      default: 'all',
    },
  },
  setup() {
    const t = useI18n()
    const isSquareArtwork = computed(() => appSetting['playDetail.artworkMode'] === 'square')
    const isSplitLayout = computed(() => appSetting['playDetail.layout'] === 'split')
    const nextArtworkTitle = computed(() => t(isSquareArtwork.value ? 'setting__play_detail_artwork_disc' : 'setting__play_detail_artwork_square'))
    const nextLayoutTitle = computed(() => t(isSplitLayout.value ? 'ui_detail_layout_standard' : 'ui_detail_layout_split'))
    const toggleArtworkMode = () => { updateSetting({ 'playDetail.artworkMode': isSquareArtwork.value ? 'disc' : 'square' }) }
    const toggleLayout = () => { updateSetting({ 'playDetail.layout': isSplitLayout.value ? 'standard' : 'split' }) }

    const toggleVisibleComment = () => {
      setShowPlayComment(!isShowPlayComment.value)
    }
    const {
      nextTogglePlayName,
      toggleNextPlayMode,
    } = useNextTogglePlay()

    const {
      toggleDesktopLyricBtnTitle,
      toggleDesktopLyric,
      toggleLockDesktopLyric,
    } = useToggleDesktopLyric()

    const isShowAddMusicTo = ref(false)

    const { toggleAudioVisualization } = useToggleVisualization()

    return {
      appSetting,
      isSquareArtwork,
      isSplitLayout,
      nextArtworkTitle,
      nextLayoutTitle,
      toggleArtworkMode,
      toggleLayout,
      detailView,
      toggleDetailView,
      isShowPlayComment,
      toggleVisibleComment,
      nextTogglePlayName,
      toggleNextPlayMode,
      toggleDesktopLyricBtnTitle,
      toggleDesktopLyric,
      toggleLockDesktopLyric,
      toggleAudioVisualization,
      isShowAddMusicTo,
      playMusicInfo,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.footerLeftControlBtns {
  display: flex;
  flex-flow: row nowrap;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  > * { transition: transform .17s ease, filter .17s ease; transform-origin: center; }
  > *:focus-within { transform: scale(1.14); filter: drop-shadow(0 0 6px color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 50%, transparent)); }
  @media (hover: hover) and (pointer: fine) {
    > *:hover { transform: scale(1.14); filter: drop-shadow(0 0 6px color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 50%, transparent)); }
    > *:active { transform: scale(.97); }
  }

  button {
    width: 20px;
    height: 20px;
    // 借鉴 Pure-music Monet: 功能键图标随封面强调色变化（亮化版），深阴影保证清晰
    color: var(--detail-accent-bright, var(--color-font));
    text-shadow: var(--detail-font-shadow, 0 1px 3px rgb(0 0 0 / .7));
  }

  // Luminous Harmonic: 视图切换按钮激活态 — 主题色描边+浅底 (与其他按钮的 active 风格一致)
  .viewToggleActive {
    color: var(--color-primary) !important;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 40%, transparent);
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  }

  .footerLeftControlBtn {
    position: relative;
    opacity: .85;
    cursor: pointer;
    transition: opacity @transition-normal, transform .18s ease, filter .18s ease, text-shadow .18s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: transparent;
    border: none;
    padding: 0;

    // Luminous Harmonic: 悬停轻微放大 + 发光 — 主题色光晕 (drop-shadow) 包裹图标,
    // 与播放控制按钮的 hover 语言一致 (Pure-music 悬停反馈)
    &:focus-visible {
      opacity: 1;
      transform: scale(1.18);
      color: color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 82%, white);
      filter: drop-shadow(0 0 6px color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 65%, transparent))
              drop-shadow(0 0 14px color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 35%, transparent));
    }
    &:active { transform: scale(1.05); }

    // Luminous Harmonic: 用透明伪元素把命中区外扩 5px（视觉布局不变，符合 44px 可点击标准的折中）
    &::before {
      content: '';
      position: absolute;
    }
  }
}
@media (hover: none) { .footerLeftControlBtns > *, .footerLeftControlBtns > *:active, .footerLeftControlBtns .footerLeftControlBtn, .footerLeftControlBtns .footerLeftControlBtn:active { transform: none; filter: none; } }
@media (prefers-reduced-motion: reduce) { .footerLeftControlBtns > * { transition: none; } }
</style>
