<template>
  <teleport to="#root">
    <ul ref="dom_menu" :class="$style.list" :style="menuStyles" role="menu" :aria-hidden="!modelValue" :inert="!modelValue" @keydown="handleKeydown">
      <li
        v-for="item in visibleMenus"
        :key="item.action"
        :data-action="item.action"
        :class="$style.listItem"
        role="menuitem"
        tabindex="0"
        :aria-label="item[itemName]"
        ignore-tip
        :disabled="item.disabled ? true : null"
        @click="menuClick(item)"
      >
        {{ item[itemName] }}
      </li>
    </ul>
  </teleport>
</template>

<script>
import { computed, watch } from '@common/utils/vueTools'
import useMenuLocation from '@renderer/utils/compositions/useMenuLocation'

import { appSetting } from '@renderer/store/setting'


export default {
  name: 'MenuToolBar',
  props: {
    modelValue: {
      type: Boolean,
      required: true,
    },
    xy: {
      type: Object,
      required: true,
    },
    menus: {
      type: Array,
      default() {
        return []
      },
    },
    itemName: {
      type: String,
      default: 'name',
    },
  },
  emits: ['update:modelValue', 'menu-click'],
  setup(props, { emit }) {
    let previousFocus = null
    const visibleMenus = computed(() => props.menus.filter(item => !item.hide && (item.action !== 'download' || appSetting['download.enable'])))
    const visible = computed(() => props.modelValue)
    const location = computed(() => props.xy)

    const menuClick = (item) => {
      if (item?.disabled) return
      emit('menu-click', item)
    }
    const onHide = () => {
      emit('update:modelValue', false)
      menuClick(null)
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
      previousFocus = null
    }

    const { dom_menu, menuStyles } = useMenuLocation({
      visible,
      location,
      onHide,
    })

    watch(visible, shown => {
      if (!shown) return
      previousFocus = document.activeElement
      void Promise.resolve().then(() => dom_menu.value?.querySelector('[role="menuitem"]')?.focus())
    })

    const handleKeydown = (event) => {
      const items = [...(dom_menu.value?.querySelectorAll('[role="menuitem"]') ?? [])]
        .filter(item => !item.hasAttribute('disabled') && item.getClientRects().length)
      if (event.key === 'Escape') { event.preventDefault(); onHide(); return }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key)) return
      event.preventDefault()
      const current = items.indexOf(document.activeElement)
      if (event.key === 'Enter' || event.key === ' ') {
        if (items[current]) menuClick(visibleMenus.value.find(item => item.action === items[current].dataset.action))
        return
      }
      if (!items.length) return
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
        : event.key === 'ArrowDown' ? (current + 1 + items.length) % items.length
          : (current - 1 + items.length) % items.length
      items[next]?.focus()
    }

    return {
      dom_menu,
      menuStyles,
      visibleMenus,
      menuClick,
      handleKeydown,
      appSetting,
    }
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.list {
  font-size: 12px;
  position: absolute;
  opacity: 0;
  transform: scale(0);
  transform-origin: 0 0 0;
  transition: .14s ease;
  transition-property: transform, opacity;
  border-radius: @radius-glass;
  background-color: color-mix(in srgb, var(--glass-surface-strong, var(--color-content-background)) calc(var(--glass-alpha, .8) * 100%), transparent);
  backdrop-filter: blur(var(--glass-blur, 24px)) saturate(1.3);
  box-shadow: var(--glass-shadow, 0 1px 8px 0 rgba(0,0,0,.2)), inset 0 0 0 1px var(--glass-stroke, transparent);
  z-index: 10;
  overflow: hidden;
  will-change: transform;
}
.listItem {
  cursor: pointer;
  min-width: 96px;
  line-height: 32px;
  padding: 0 14px;
  text-align: left;
  outline: none;
  transition: @transition-fast;
  transition-property: background-color, color;
  box-sizing: border-box;
  .mixin-ellipsis-1();
  border-radius: @radius-border;
  margin: 0 4px;

  &:hover {
    background-color: color-mix(in srgb, var(--glass-card-hover, transparent) calc(var(--glass-alpha, .8) * 100%), transparent);
  }
  &:active {
    background-color: var(--color-primary-background-active);
  }

  &[disabled] {
    cursor: default;
    opacity: .4;
    &:hover {
      background: none !important;
    }
  }
}

</style>
