<template>
  <!-- 歌词区右下角悬浮的设置入口：鼠标移入歌词区显示，移入本组件保持显示 -->
  <div
    ref="root"
    data-lyric-fab-root
    :class="$style.root"
    :style="fabStyle"
    @mouseenter="hovered = true"
    @mouseleave="onFabLeave"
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
        <!-- 6. 歌词偏移 -->
        <button
          type="button" :class="$style.item" data-lyric-fab="offset" ignore-tip
          :title="t('lyric_fab__offset')" :aria-label="t('lyric_fab__offset')"
          @click="$emit('open-offset')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" />
          </svg>
        </button>
        <!-- 7. 收起 -->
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
import { computed, ref, watch } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, updateSetting } from '@renderer/store/setting'

export default {
  name: 'LyricSettingsFab',
  props: {
    // 歌词区是否处于 hover 状态（由父组件传入，控制整体显隐）
    lyricsHovered: { type: Boolean, default: false },
    accent: { type: String, default: '' },
  },
  emits: ['open-offset'],
  setup(props) {
    const t = useI18n()
    const expanded = ref(false)
    const hovered = ref(false)

    // 展开时保持显示
    const visible = computed(() => props.lyricsHovered || hovered.value || expanded.value)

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

    const fabStyle = computed(() => ({
      opacity: visible.value ? '1' : '0',
      pointerEvents: visible.value ? 'auto' : 'none',
      ...(props.accent ? { '--fab-accent': props.accent } : {}),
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

    const onFabLeave = () => { hovered.value = false }

    // 点击外部收起
    const onDocClick = event => {
      if (!expanded.value) return
      if (props.lyricsHovered) return // 仍在歌词区内，不收起
      expanded.value = false
    }
    watch(expanded, val => {
      if (val) document.addEventListener('click', onDocClick, true)
      else document.removeEventListener('click', onDocClick, true)
    })

    return {
      t,
      expanded,
      hovered,
      visible,
      fabStyle,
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
      onFabLeave,
    }
  },
}
</script>

<style lang="less" module>
.root {
  position: absolute;
  right: 10px;
  bottom: 14px;
  z-index: 12;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  --fab-accent: var(--detail-accent-bright, var(--color-primary));
  transition: opacity .2s ease;
}
.fab, .item {
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--fab-accent) 22%, transparent);
  background: color-mix(in srgb, var(--color-content-background, #20242c) 66%, transparent);
  backdrop-filter: blur(18px) saturate(1.2);
  -webkit-backdrop-filter: blur(18px) saturate(1.2);
  color: var(--fab-accent);
  cursor: pointer;
  transition: transform .16s ease, background-color .16s ease, box-shadow .16s ease;
  svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  &:hover { transform: scale(1.08); background: color-mix(in srgb, var(--fab-accent) 22%, transparent); box-shadow: 0 0 14px color-mix(in srgb, var(--fab-accent) 30%, transparent); }
  &:active { transform: scale(.96); }
}
.fab { width: 34px; height: 34px; border-radius: 50%; }
.panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 5px;
  border: 1px solid color-mix(in srgb, var(--fab-accent) 20%, transparent);
  border-radius: 20px;
  background: color-mix(in srgb, var(--color-content-background, #20242c) 68%, transparent);
  backdrop-filter: blur(20px) saturate(1.2);
  -webkit-backdrop-filter: blur(20px) saturate(1.2);
  box-shadow: 0 8px 28px rgb(0 0 0 / .22);
}
.item {
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  &.active { background: color-mix(in srgb, var(--fab-accent) 24%, transparent); color: var(--fab-accent); }
}
.glyph { font-size: 16px; font-weight: 600; line-height: 1; }
.bold { font-weight: 900; }

.fab-fade-enter-active, .fab-fade-leave-active { transition: opacity .16s ease, transform .16s ease; }
.fab-fade-enter-from, .fab-fade-leave-to { opacity: 0; transform: scale(.92); }

@media (prefers-reduced-motion: reduce) {
  .root, .fab, .item { transition: none; }
}
:global(.disableAnimation) {
  .root, .fab, .item { transition: none; }
}
</style>
