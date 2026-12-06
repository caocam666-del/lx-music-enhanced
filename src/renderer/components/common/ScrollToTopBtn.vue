<template>
  <!-- Luminous Harmonic: 「回到顶部」— 与同组「定位当前播放歌曲」按钮并排, 样式完全对齐 -->
  <button
    :class="$style.backToTopBtn"
    type="button"
    data-back-to-top
    :title="$t('ui_back_to_top')"
    :aria-label="$t('ui_back_to_top')"
    @click="$emit('click', $event)"
  >
    <!-- 向上箭头 + 顶部横线 (内联 SVG, 不依赖 iconfont) -->
    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" space="preserve" aria-hidden="true">
      <path d="M12 8L6 14l1.4 1.4L11 11.8V21h2v-9.2l3.6 3.6L18 14z" />
      <rect x="5" y="4" width="14" height="2" rx="1" />
    </svg>
  </button>
</template>

<script>
export default {
  name: 'CommonScrollToTopBtn',
  emits: ['click'],
}
</script>

<style lang="less" module>
// 与列表工具条内 .locateBtn 保持完全一致的尺寸/圆角/描边/背景/hover,
// 仅图标不同, 保证两个按钮在同一工具条内视觉对齐、且窄窗下不换行不溢出 (flex: none)。
// focus-visible 由 assets/styles/ui-system.less 的全局规则统一提供
// (outline: 2px solid var(--color-primary); outline-offset: 3px), 与定位按钮一致。
.backToTopBtn {
  flex: none;
  width: 32px;
  height: 32px;
  border: 1px solid color-mix(in srgb, var(--color-font) 12%, transparent);
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-content-background) 60%, transparent);
  color: var(--color-primary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 200ms cubic-bezier(0.4, 0, 0.2, 1), background-color 200ms cubic-bezier(0.4, 0, 0.2, 1);

  svg { width: 16px; height: 16px; fill: currentColor; }
  &:hover:not(:disabled) { background: color-mix(in srgb, var(--color-primary) 12%, transparent); }
}
</style>
