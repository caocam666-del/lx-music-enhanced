<template>
  <div data-detail-footer :class="$style.footer">
    <!-- Luminous Harmonic: 进度条横跨整个软件宽度 (Pure-music 布局) -->
    <div :class="$style.progressRow">
      <span :class="$style.timeLabel">{{ nowPlayTimeStr }}</span>
      <div :class="$style.progressContainer">
        <transition enter-active-class="animated fadeIn" leave-active-class="animated fadeOut">
          <button
            v-if="status"
            type="button" :class="$style.getStatus"
            :title="$t('diag__open_tip')"
            :aria-label="$t('diag__open_tip')"
            :aria-expanded="isShowDiagnosis ? 'true' : 'false'"
            @click="isShowDiagnosis = !isShowDiagnosis"
>
            {{ status }}
          </button>
        </transition>
        <common-progress-bar
          :class-name="$style.progress"
          :progress="progress"
          :handle-transition-end="handleTransitionEnd"
          :is-active-transition="isActiveTransition"
          :wave="appSetting['playDetail.waveProgress'] !== false"
          :wave-wavelength="isSplitLayout ? 8.4 : 4.17"
          :wave-amplitude="isSplitLayout ? 1.8 : 2.4"
        />
        <play-diagnosis-panel :show="isShowDiagnosis" @close="isShowDiagnosis = false" />
      </div>
      <span :class="$style.timeLabel">{{ maxPlayTimeStr }}</span>
    </div>
    <!-- Luminous Harmonic: 控制行 — 播放控制居中, 功能按钮左右两组均匀分布 -->
    <div :class="$style.controlRow">
      <div :class="$style.sideTools">
        <control-btns part="left" />
      </div>
      <div :class="[$style.playControl, { [$style.auto]: autoHide }]" :data-play-controls-mode="autoHide ? 'auto' : 'always'">
        <button
          type="button" :class="$style.playBtn"
          :aria-label="$t('player__prev')" :title="$t('player__prev')"
          @click="playPrev(); blurAfterMouseClick($event)"
>
          <svg viewBox="0 0 1024 1024" aria-hidden="true"><use xlink:href="#icon-prevMusic" /></svg>
        </button>
        <button
          type="button" data-player-toggle
          :class="[$style.playBtn, $style.mainPlayBtn]"
          :aria-label="isPlay ? $t('player__pause') : $t('player__play')"
          :title="isPlay ? $t('player__pause') : $t('player__play')"
          @click="togglePlay(); blurAfterMouseClick($event)"
>
          <span :class="[$style.iconMorph, { [$style.iconMorphActive]: isPlay }]">
            <svg class="icon-pause" viewBox="0 0 1024 1024" aria-hidden="true"><use xlink:href="#icon-pause" /></svg>
            <svg class="icon-play" viewBox="0 0 1024 1024" aria-hidden="true"><use xlink:href="#icon-play" /></svg>
          </span>
        </button>
        <button
          type="button" :class="$style.playBtn"
          :aria-label="$t('player__next')" :title="$t('player__next')"
          @click="playNext(); blurAfterMouseClick($event)"
>
          <svg viewBox="0 0 1024 1024" aria-hidden="true"><use xlink:href="#icon-nextMusic" /></svg>
        </button>
      </div>
      <div :class="[$style.sideTools, $style.sideRight]">
        <control-btns part="right" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { playNext, playPrev, togglePlay } from '@renderer/core/player'
import { status, isPlay } from '@renderer/store/player/state'
import { isShowDiagnosis } from '@renderer/core/player/diagnosis'
import usePlayProgress from '@renderer/utils/compositions/usePlayProgress'
import ControlBtns from './components/ControlBtns.vue'
import { computed } from '@common/utils/vueTools'
import { appSetting } from '@renderer/store/setting'
const isSplitLayout = computed(() => appSetting['playDetail.layout'] === 'split')
// Luminous Harmonic: 播放控制按钮（上一首/播放暂停/下一首）显示方式 — always 常驻 / auto 鼠标移入显示
const autoHide = computed(() => appSetting['playDetail.playControls'] === 'auto')
// 鼠标点击后主动失焦，避免按钮获得持续焦点让自动隐藏控制条滞留；键盘触发（detail === 0）保留焦点
const blurAfterMouseClick = (event) => {
  if (event.detail > 0) event.currentTarget.blur()
}

const {
  nowPlayTimeStr,
  maxPlayTimeStr,
  progress,
  isActiveTransition,
  handleTransitionEnd,
} = usePlayProgress()
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.footer {
  flex: 0 0 104px;
  min-height: 0;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
  gap: 6px;
  // Luminous Harmonic: 进度条横跨软件宽度, 时间标签贴两端
  padding: 8px 24px 12px;
  position: relative;
  z-index: 2;
  background: transparent;
  // Luminous Harmonic: 详情页控件跟随 accent（封面取色/主题色），并保持清晰可见
  color: var(--detail-accent-color, var(--color-font));
  --wave-progress-color: var(--detail-accent-bright, var(--detail-accent-color, var(--color-primary)));
  --wave-progress-glow: color-mix(in srgb, var(--detail-accent-bright, var(--detail-accent-color, var(--color-primary))) 55%, transparent);
}

// Luminous Harmonic: 进度条行 — 时间标签 + 进度条, 整行横跨
.progressRow {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.progressContainer {
  flex: 1 1 auto;
  position: relative;
  min-width: 0;
  // 与波浪进度条等高（wave 高 24px）
  height: 24px;
  display: flex;
  align-items: center;
}

// 注意：不要给进度条内层设 height:100% —— 它的父级是 auto 高度，
// 百分比高度会解析成 0，导致关闭波浪后进度条整条消失（实测 wrap 高度 0px）。
// 这里只保留样式挂钩，高度交给 ProgressBar 内部（波浪 24px / 直线 4px）。
.progress { min-width: 0; }

// Luminous Harmonic: 「歌曲链接获取中」等状态提示 — 浮在进度条尾端上方,
// 不再是纯文本：可点击展开播放诊断（试过哪些音源、各自结果与耗时）
.getStatus {
  position: absolute;
  right: 0;
  bottom: 26px;
  padding: 2px 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--detail-font-bright, var(--color-font-label));
  font-size: 11px;
  line-height: 1.2;
  font-family: inherit;
  white-space: nowrap;
  opacity: .9;
  text-shadow: var(--detail-font-shadow, none);
  cursor: pointer;
  transition: background-color .2s ease, opacity .2s ease;

  &:hover {
    opacity: 1;
    background: color-mix(in srgb, var(--detail-font-bright, var(--color-font)) 16%, transparent);
  }
  &:focus-visible { outline: 2px solid var(--detail-accent-bright, var(--color-primary)); outline-offset: 1px; }
}

.timeLabel {
  flex: none;
  // 中性高对比文字色；封面取色模式近白 + 深阴影，主题模式回退主题文字色无阴影（清晰不模糊）
  color: var(--detail-font-bright, var(--color-font-label));
  font-size: 11px;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: var(--detail-font-shadow, none);
}

// Luminous Harmonic: 控制行 — 播放控制绝对居中, 功能按钮分居两侧 (flex 1:1 对称夹持)
.controlRow {
  display: flex;
  align-items: center;
  min-width: 0;
}

.sideTools {
  flex: 1 1 0;
  display: flex;
  justify-content: flex-start;
  align-items: center;
  min-width: 0;
  opacity: .78;
  transition: opacity .35s ease;
  &:hover { opacity: 1; }
}

.sideRight {
  justify-content: flex-end;
  overflow: visible;
}

.playControl {
  flex: none;
  display: flex;
  height: 42px;
  align-items: center;
  justify-content: center;
  gap: 14px;
  opacity: 1;
  transform: none;
  transition: opacity .22s ease, transform .22s ease;
  // Luminous Harmonic: 移入显示（借鉴 Pure-music 自动隐藏控制条）—
  // 整组（上一首/播放暂停/下一首）默认隐藏但保留占位（布局不跳动），
  // 鼠标移入控制区或键盘聚焦（:focus-visible）时浮现；隐藏态按钮不可点击，避免"看不见但能点到"。
  &.auto {
    opacity: 0;
    transform: translateY(8px);
    .playBtn { pointer-events: none; }
    &:hover, &:has(.playBtn:focus-visible) {
      opacity: 1;
      transform: none;
      .playBtn { pointer-events: auto; }
    }
  }
}

.playBtn {
  display: flex;
  flex: none;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  padding: 5px;
  border: none;
  border-radius: 50%;
  background: transparent;
  // 借鉴 Pure-music Monet: 功能按钮图标随封面强调色变化（亮化版）
  color: var(--detail-accent-bright, var(--color-font));
  cursor: pointer;
  text-shadow: var(--detail-font-shadow, 0 1px 3px rgb(0 0 0 / .7));
  transition: color @transition-fast, transform @transition-fast, opacity @transition-fast, box-shadow .4s ease;

  svg { width: 100%; height: 100%; fill: currentColor; filter: drop-shadow(0 1px 2px rgb(0 0 0 / .5)); }
  &:hover {
    color: color-mix(in srgb, var(--detail-accent-bright, var(--color-font)) 82%, white);
    transform: scale(1.08);
  }
  &:active { transform: scale(.94); }
  // Luminous Harmonic: 键盘可达 — 统一焦点环, 只对键盘聚焦显示
  &:focus-visible {
    outline: 2px solid var(--detail-accent-bright, var(--color-primary));
    outline-offset: 2px;
  }
}

.mainPlayBtn {
  text-shadow: none;
  svg { filter: none; }
  .iconMorph svg { filter: none; }
  width: 42px;
  height: 42px;
  padding: 11px;
  // 强调色上的文字用亮度对比色（Pure-music: luminance>阈值用黑, 否则白）
  color: var(--detail-on-accent, var(--color-on-primary, var(--color-primary-font)));
  // Luminous Harmonic: 播放按钮跟随「功能组件颜色」(--detail-accent-bright) — 与其他组件同源
  background: var(--detail-accent-bright, var(--color-primary));
  box-shadow: 0 2px 8px rgb(0 0 0 / .12);
  &:hover {
    color: var(--detail-on-accent, var(--color-on-primary, var(--color-primary-font)));
    transform: scale(1.06);
    box-shadow: 0 3px 12px color-mix(in srgb, var(--detail-accent-bright, var(--color-primary)) 24%, transparent);
  }
}

// Luminous Harmonic: 播放/暂停图标形变（Pure-music AnimatedIcons.play_pause 同款，
// 240ms cubic-bezier(0.2,0,0,1) 交叉过渡 + 缩放旋转）
.iconMorph {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    fill: currentColor;
    filter: drop-shadow(0 1px 2px rgb(0 0 0 / .4));
    transition: opacity .24s cubic-bezier(.2, 0, 0, 1), transform .24s cubic-bezier(.2, 0, 0, 1);
  }
  :global(.icon-pause) { opacity: 0; transform: scale(.5) rotate(-24deg); }
  :global(.icon-play) { opacity: 1; transform: scale(1) rotate(0); }
}
.iconMorphActive {
  :global(.icon-pause) { opacity: 1; transform: scale(1) rotate(0); }
  :global(.icon-play) { opacity: 0; transform: scale(.5) rotate(24deg); }
}

.status {
  max-width: 100%;
  overflow: hidden;
  color: var(--detail-font-bright, var(--color-font-label));
  font-size: 11px;
  opacity: .85;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: var(--detail-font-shadow, none);
}

@media (max-width: 900px) {
  .footer { padding: 6px 16px 10px; }
  .sideTools { opacity: .6; }
  .playControl { gap: 10px; }
}

@media (prefers-reduced-motion: reduce) {
  .footer,
  .sideTools,
  .playControl,
  .playBtn { transition: none; }
}
:global(.disableAnimation) .playControl { transition: none; }
:global(.splitLayout) .footer {
  padding: 10px 8px 16px;
  min-height: 148px;
  gap: 10px;
  .controlRow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 8px; }
  .playControl { grid-column: 1 / -1; grid-row: 1; justify-content: center; }
  .sideTools { grid-row: 2; justify-content: flex-start; }
  .sideRight { justify-content: flex-end; }
}
@media (max-width: 590px) {
  :global(.splitLayout) .footer { min-height: 148px; }
}
</style>
