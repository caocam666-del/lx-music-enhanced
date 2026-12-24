<template>
  <!-- 歌词区右下角的设置入口。
       显隐完全由 CSS 的 `[data-detail-pane]:hover` 驱动（见样式），
       不再依赖父组件传入的 hover 状态 —— 父组件重渲染重置状态时不会
       出现「指针停在按钮上、按钮却消失」的闪烁/点不中问题。 -->
  <div
    ref="root"
    data-lyric-fab-root
    :data-fab-expanded="expanded ? '1' : '0'"
    :class="$style.root"
    :style="accentStyle"
    @mousedown.stop
    @click.stop
    @contextmenu.stop
  >
    <transition name="fab-fade">
      <div v-if="expanded" :class="$style.panel" data-lyric-fab-panel>
        <!-- 1. 翻译开关 -->
        <button
          type="button" :class="[$style.item, { [$style.active]: translateOn }]"
          data-lyric-fab="translate" ignore-tip
          :title="t('lyric_fab__translate')" :aria-label="t('lyric_fab__translate')"
          @click="toggleTranslate"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5h7M7.5 5v2M6 7c0 3 2 5 5 6M9 9c1 2 3 3 5 4" />
            <path d="M13 20l4-9 4 9M14.5 17h5" />
          </svg>
        </button>
        <!-- 2. 模糊开关 -->
        <button
          type="button" :class="[$style.item, { [$style.active]: blurOn }]"
          data-lyric-fab="blur" ignore-tip
          :title="t('lyric_fab__blur')" :aria-label="t('lyric_fab__blur')"
          @click="toggleBlur"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="6" cy="6" r="1.3" /><circle cx="12" cy="6" r="1.3" /><circle cx="18" cy="6" r="1.3" />
            <circle cx="6" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18" cy="12" r="1.3" />
            <circle cx="6" cy="18" r="1.3" /><circle cx="12" cy="18" r="1.3" /><circle cx="18" cy="18" r="1.3" />
          </svg>
        </button>
        <!-- 3. 对齐方向 -->
        <button
          type="button" :class="$style.item" data-lyric-fab="align" ignore-tip
          :title="alignTitle" :aria-label="alignTitle" @click="cycleAlign"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path :d="alignPath" />
          </svg>
        </button>
        <!-- 4. 字号：左键+ 右键- -->
        <button
          type="button" :class="$style.item" data-lyric-fab="fontsize" ignore-tip
          :title="sizeTitle" :aria-label="sizeTitle"
          @click="fontSizeUp" @contextmenu.prevent="fontSizeDown"
        >
          <span :class="$style.glyph">A</span>
        </button>
        <!-- 5. 字重：左键加粗 右键减粗 -->
        <button
          type="button" :class="$style.item" data-lyric-fab="fontweight" ignore-tip
          :title="weightTitle" :aria-label="weightTitle"
          @click="fontWeightUp" @contextmenu.prevent="fontWeightDown"
        >
          <span :class="[$style.glyph, $style.bold]">B</span>
        </button>
        <!-- 6. 收起 -->
        <button
          type="button" :class="$style.item" data-lyric-fab="collapse" ignore-tip
          :title="t('lyric_fab__collapse')" :aria-label="t('lyric_fab__collapse')"
          @click="expanded = false"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 6-6 6 6" /></svg>
        </button>
      </div>
    </transition>

    <!-- 未展开时的圆形入口 -->
    <button
      v-if="!expanded"
      type="button" :class="$style.fab" data-lyric-fab="open"
      :title="t('lyric_fab__open')" :aria-label="t('lyric_fab__open')"
      @click="expanded = true"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>
  </div>
</template>

<script>
import { computed, ref, watch, onBeforeUnmount } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, updateSetting } from '@renderer/store/setting'

export default {
  name: 'LyricSettingsFab',
  props: {
    accent: { type: String, default: '' },
  },
  emits: [],
  setup(props) {
    const t = useI18n()
    const expanded = ref(false)

    // 展开后轮询歌词面板是否仍被 hover：一旦离开就收起（≤400ms，远快于 2 秒）。
    // 不用 mouseenter/mouseleave 事件：面板的 hover 状态在重渲染/层级变化时不可靠，
    // 轮询 :hover 是唯一稳定的判据。
    let watchTimer = null
    const stopWatch = () => { if (watchTimer) { clearInterval(watchTimer); watchTimer = null } }
    const startWatch = () => {
      stopWatch()
      watchTimer = setInterval(() => {
        const pane = document.querySelector('[data-detail-pane]')
        if (!pane || !pane.matches(':hover')) {
          expanded.value = false
          stopWatch()
        }
      }, 400)
    }
    watch(expanded, isOpen => {
      if (isOpen) startWatch()
      else stopWatch()
    })
    onBeforeUnmount(stopWatch)

    const translateOn = computed(() => !!appSetting['player.isShowLyricTranslation'])
    const blurOn = computed(() => appSetting['playDetail.isLyricBlur'])
    const align = computed(() => appSetting['playDetail.style.align'] || 'center')
    const fontSize = computed(() => appSetting['playDetail.style.fontSize'] || 140)
    const fontWeight = computed(() => appSetting['playDetail.style.fontWeight'] || 600)

    const alignPath = computed(() => {
      const a = align.value
      const left = a === 'left' ? 3 : a === 'right' ? 9 : 6
      return `M${left} 6h12M${a === 'right' ? 9 : a === 'left' ? 3 : 5} 12h14M${left} 18h12`
    })
    const alignTitle = computed(() => `${t('lyric_fab__align')}: ${align.value}`)
    const sizeTitle = computed(() => `${t('lyric_fab__fontsize')} ${fontSize.value}% (${t('lyric_fab__left_plus')})`)
    const weightTitle = computed(() => `${t('lyric_fab__fontweight')} ${fontWeight.value} (${t('lyric_fab__left_plus')})`)

    // 强调色可能是浅黄/亮粉等浅色：激活态用强调色做底时，前景必须按亮度选深色或白色，
    // 否则「亮黄底 + 白图标」在详情页流光背景上几乎看不清。
    const accentOnColor = computed(() => {
      const rgb = String(props.accent || '').match(/[\d.]+/g)?.slice(0, 3).map(Number)
      if (!rgb || rgb.length < 3 || rgb.some(v => !Number.isFinite(v))) return '#ffffff'
      const luminance = rgb
        .map(v => {
          const s = Math.min(1, Math.max(0, v / 255))
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
        })
        .reduce((total, v, index) => total + v * [0.2126, 0.7152, 0.0722][index], 0)
      return luminance > 0.42 ? '#111318' : '#ffffff'
    })
    const accentStyle = computed(() => ({
      ...(props.accent ? { '--fab-accent': props.accent } : {}),
      '--fab-on-accent': accentOnColor.value,
    }))

    const toggleTranslate = () => { updateSetting({ 'player.isShowLyricTranslation': !translateOn.value }) }
    const toggleBlur = () => { updateSetting({ 'playDetail.isLyricBlur': !blurOn.value }) }
    const cycleAlign = () => {
      const order = ['left', 'center', 'right']
      const next = order[(order.indexOf(align.value) + 1) % order.length]
      updateSetting({ 'playDetail.style.align': next })
    }
    const fontSizeUp = () => { updateSetting({ 'playDetail.style.fontSize': Math.min(300, fontSize.value + 5) }) }
    const fontSizeDown = () => { updateSetting({ 'playDetail.style.fontSize': Math.max(70, fontSize.value - 5) }) }
    const fontWeightUp = () => { updateSetting({ 'playDetail.style.fontWeight': Math.min(900, fontWeight.value + 100) }) }
    const fontWeightDown = () => { updateSetting({ 'playDetail.style.fontWeight': Math.max(300, fontWeight.value - 100) }) }

    return {
      t,
      expanded,
      accentStyle,
      translateOn,
      blurOn,
      alignPath,
      alignTitle,
      sizeTitle,
      weightTitle,
      toggleTranslate,
      toggleBlur,
      cycleAlign,
      fontSizeUp,
      fontSizeDown,
      fontWeightUp,
      fontWeightDown,
    }
  },
}
</script>

<style lang="less" module>
.root {
  position: absolute;
  right: 10px;
  bottom: 14px;
  z-index: 30;
  // 零尺寸锚点：面板与入口按钮都绝对定位到右下角，展开/收起不改变布局，
  // 避免面板消失时整体「向上弹一下」。
  width: 0;
  height: 0;
  --fab-accent: var(--detail-accent-bright, var(--color-primary));
  --fab-on-accent: #ffffff;
  // 详情页流光背景（封面取色）整体偏暗、颜色杂乱：浮层固定用深色磨砂玻璃 + 高亮图标，
  // 保证任何封面色/动态流光下图标都清晰可见；强调色只用于悬停与激活态。
  --fab-surface: rgb(18 20 27 / .86);
  --fab-surface-2: rgb(26 29 38 / .94);
  --fab-ink: rgb(255 255 255 / .96);
  --fab-ink-soft: rgb(255 255 255 / .74);
  --fab-stroke: rgb(255 255 255 / .18);
  --fab-shadow: 0 12px 34px rgb(0 0 0 / .46), inset 0 1px 0 rgb(255 255 255 / .10);
  opacity: 0;
  pointer-events: none;
  transition: opacity .18s ease;
  -webkit-app-region: no-drag;
}
// 详情页使用「适配当前主题色」时背景随主题明暗变化：浮层改为跟随主题的表面与前景色，
// 浅色主题下不再是「浅底 + 亮色图标」的低对比组合。
:global(.themeBackground) .root {
  --fab-surface: color-mix(in srgb, var(--color-content-background) 88%, transparent);
  --fab-surface-2: color-mix(in srgb, var(--color-content-background) 96%, transparent);
  --fab-ink: var(--color-font);
  --fab-ink-soft: var(--color-font-label);
  --fab-stroke: var(--glass-stroke-strong, rgb(0 0 0 / .14));
  --fab-shadow: 0 12px 34px rgb(0 0 0 / .18), inset 0 1px 0 rgb(255 255 255 / .5);
}
// 纯 CSS 驱动显隐：指针在歌词面板（含浮层自身，因为浮层是面板的子节点）内即显示。
// 展开态自身也保持可见 —— 避免点开的瞬间指针恰好落在面板外导致浮层立刻消失；
// 离开面板后由 paneHovered 监听把 expanded 复位，于是下一轮仍是收起态。
:global([data-detail-pane]:hover) .root,
.root[data-fab-expanded='1'] {
  opacity: 1;
  pointer-events: auto;
}
.fab, .item {
  display: grid;
  place-items: center;
  border: 1px solid var(--fab-stroke);
  background: var(--fab-surface);
  backdrop-filter: blur(22px) saturate(1.3);
  -webkit-backdrop-filter: blur(22px) saturate(1.3);
  color: var(--fab-ink);
  cursor: pointer;
  // hover 只改颜色/阴影，绝不做 transform 缩放（缩放会让光标在边缘反复进出）
  transition: background-color .16s ease, color .16s ease, box-shadow .16s ease;
  svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  &:hover {
    color: var(--fab-ink);
    background: color-mix(in srgb, var(--fab-accent) 34%, var(--fab-surface-2));
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--fab-accent) 62%, transparent), 0 4px 14px rgb(0 0 0 / .28);
  }
  &:active { background: color-mix(in srgb, var(--fab-accent) 48%, var(--fab-surface-2)); }
}
.fab {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: var(--fab-surface-2);
  box-shadow: var(--fab-shadow);
  color: var(--fab-ink);
  &:hover {
    color: var(--fab-on-accent);
    background: var(--fab-accent);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--fab-accent) 70%, transparent), 0 6px 18px rgb(0 0 0 / .34);
  }
}
.panel {
  position: absolute;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 7px 6px;
  border: 1px solid var(--fab-stroke);
  border-radius: 20px;
  background: var(--fab-surface-2);
  backdrop-filter: blur(24px) saturate(1.35);
  -webkit-backdrop-filter: blur(24px) saturate(1.35);
  box-shadow: var(--fab-shadow);
}
.item {
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 11px;
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  color: var(--fab-ink);
  // 激活态：实心强调色底 + 按强调色亮度自动选出的深/白前景，对比度有保证
  &.active {
    background: var(--fab-accent);
    color: var(--fab-on-accent);
    box-shadow: 0 2px 10px color-mix(in srgb, var(--fab-accent) 42%, transparent);
    &:hover { background: var(--fab-accent); color: var(--fab-on-accent); }
  }
}
.glyph { font-size: 16px; font-weight: 600; line-height: 1; }
.bold { font-weight: 900; }

.fab-fade-enter-active, .fab-fade-leave-active { transition: opacity .16s ease; }
.fab-fade-enter-from, .fab-fade-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .root, .fab, .item { transition: none; }
}
:global(.disableAnimation) {
  .root, .fab, .item { transition: none; }
}
</style>
