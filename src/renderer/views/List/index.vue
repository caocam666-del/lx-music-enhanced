<template>
  <div id="my-list" :class="$style.container">
    <header :class="$style.pageHeader">
      <div><span :class="$style.eyebrow">{{ $t('ui_user_playlists') }}</span><h1>{{ $t('my_list') }}</h1></div>
      <button ref="drawerTrigger" type="button" :class="$style.drawerTrigger" :aria-expanded="drawerOpen" aria-controls="playlist-navigation" @click="openDrawer">{{ $t('ui_user_playlists') }}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg></button>
    </header>
    <div :class="$style.body">
      <button v-if="isNarrow && drawerOpen" type="button" :class="$style.backdrop" :aria-label="$t('close')" @click="closeDrawer" />
      <aside id="playlist-navigation" ref="navigationPanel" :class="[$style.navigation, { [$style.drawerOpen]: drawerOpen }]" :role="isNarrow && drawerOpen ? 'dialog' : undefined" :aria-modal="isNarrow && drawerOpen ? true : undefined" :aria-label="$t('ui_user_playlists')" :inert="isNarrow && !drawerOpen" @keydown="handleDrawerKeydown">
        <button v-if="isNarrow" type="button" :class="$style.closeDrawer" :aria-label="$t('close')" @click="closeDrawer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        <MyList ref="myList" :list-id="listId" @select-list="closeDrawer" @show-menu="$refs.musicList?.handleMenuClick()" />
      </aside>
      <MusicList ref="musicList" :list-id="listId" @show-menu="$refs.myList?.hideMenu()" />
    </div>
  </div>
</template>

<script>
import { getListPrevSelectId } from '@renderer/utils/data'
import MyList from './MyList/index.vue'
import MusicList from './MusicList/index.vue'

export default {
  name: 'List',
  components: { MyList, MusicList },
  async beforeRouteEnter(to, from, next) {
    const id = to.query.id ?? await getListPrevSelectId()
    if (to.query.id == null) next({ path: to.path, query: { ...to.query, id } })
    else next()
  },
  beforeRouteUpdate(to, from) {
    if (to.query.updated) return
    const id = to.query.id
    if (id == null) return
    this.listId = id
    this.closeDrawer()
    this.$refs.musicList?.handleRestoreScroll(to.query.scrollIndex, from.query.id == to.query.id)
    return { path: '/list', query: { ...to.query, id, updated: true } }
  },
  beforeRouteLeave() { this.$refs.musicList?.saveListPosition() },
  data() { return { listId: null, drawerOpen: false, isNarrow: false, mediaQuery: null, mediaListener: null, drawerFocusFrame: 0 } },
  created() { this.listId = this.$route.query.id },
  mounted() {
    this.mediaQuery = window.matchMedia('(max-width: 1050px)')
    this.mediaListener = () => { this.isNarrow = this.mediaQuery.matches; if (!this.isNarrow) this.drawerOpen = false }
    this.mediaListener()
    this.mediaQuery.addEventListener('change', this.mediaListener)
  },
  beforeUnmount() { this.mediaQuery?.removeEventListener('change', this.mediaListener); cancelAnimationFrame(this.drawerFocusFrame) },
  methods: {
    openDrawer() {
      this.drawerOpen = true
      this.$nextTick(() => {
        cancelAnimationFrame(this.drawerFocusFrame)
        this.drawerFocusFrame = requestAnimationFrame(() => {
          if (!this.drawerOpen) return
          const panel = this.$refs.navigationPanel
          // Wait until visibility/inert styles have been painted. Focusing in
          // nextTick alone can leave focus on the trigger during CSS entry.
          panel?.getBoundingClientRect()
          panel?.querySelector('button, input, [tabindex="0"]')?.focus({ preventScroll: true })
        })
      })
    },
    closeDrawer() {
      cancelAnimationFrame(this.drawerFocusFrame)
      const restore = this.isNarrow && this.drawerOpen
      this.drawerOpen = false
      if (restore) this.$nextTick(() => { this.$refs.drawerTrigger?.focus({ preventScroll: true }) })
    },
    handleDrawerKeydown(event) {
      if (!this.isNarrow || !this.drawerOpen) return
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); this.closeDrawer(); return }
      if (event.key !== 'Tab') return
      const nodes = [...this.$refs.navigationPanel.querySelectorAll('button, input, [tabindex="0"]')].filter(node => !node.disabled && node.getClientRects().length)
      if (!nodes.length) return
      const first = nodes[0]; const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    },
  },
}
</script>

<style lang="less" module>
.container { overflow: hidden; height: 100%; padding: var(--ui-space, 24px); box-sizing: border-box; display: flex; flex-direction: column; position: relative; }
.pageHeader { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 20px; h1 { font-size: 26px; line-height: 1.3; font-weight: 700; margin-top: 5px; letter-spacing: -.035em; } }
.eyebrow { color: var(--ui-muted, var(--color-font-label)); font-size: 11px; letter-spacing: .08em; }
.body { display: flex; flex: 1; min-height: 0; min-width: 0; gap: 20px; }
.navigation { display: flex; position: relative; flex: 0 0 clamp(224px, 25%, 290px); min-height: 0; min-width: 0; }
.drawerTrigger, .closeDrawer { display: none; align-items: center; justify-content: center; gap: 10px; border: 1px solid var(--ui-border); border-radius: var(--lx-radius, 12px); background: var(--ui-panel); color: var(--color-font); cursor: pointer; padding: 9px 13px; svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.6; } }
.backdrop { position: absolute; inset: 0; z-index: 11; border: 0; background: rgb(8 12 24 / .28); backdrop-filter: blur(4px); cursor: pointer; }
@media (max-width: 1050px) {
  .drawerTrigger { display: inline-flex; }
  .navigation { position: absolute; top: 12px; bottom: 12px; left: 12px; width: min(320px, calc(100% - 32px)); z-index: 12; visibility: hidden; opacity: 0; transform: translateX(-16px); pointer-events: none; transition: transform .2s ease, opacity .2s ease, visibility .2s; &.drawerOpen { visibility: visible; opacity: 1; transform: none; pointer-events: auto; } }
  .closeDrawer { display: flex; position: absolute; right: 10px; top: 10px; padding: 6px; z-index: 2; width: 30px; height: 30px; background: var(--ui-elevated, var(--color-content-background)); }
  .navigation :global([data-playlist-header-actions]) { margin-right: 26px; }
}
@media (prefers-reduced-motion: reduce) { .navigation { transition: none; } }
</style>
