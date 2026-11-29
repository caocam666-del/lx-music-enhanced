<template>
  <div :class="$style.main">
    <aside :class="$style.navigation" :aria-label="$t('setting')">
      <div :class="$style.navigationHeading">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 2-.5 2.2-1.8 1-2.2-.6-2 3.4L5 9.6v2.1l-1.5 1.6 2 3.4 2.2-.6 1.8 1L10 20h4l.5-2.2 1.8-1 2.2.6 2-3.4-1.5-1.6v-2L20.5 8l-2-3.4-2.2.6-1.8-1L14 2h-4Zm2 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" /></svg>
        <h1>{{ $t('setting') }}</h1>
      </div>
      <div :class="$style.searchField" data-search-glass>
        <svg viewBox="0 0 32 32" aria-hidden="true"><use xlink:href="#icon-search" /></svg>
        <input
          ref="searchRef" v-model.trim="settingQuery" type="search" data-focus-ring="container"
          :placeholder="$t('setting__search_placeholder')" :aria-label="$t('setting__search_placeholder')"
          @keydown.esc.stop="settingQuery = ''"
        >
        <button v-if="settingQuery" type="button" :aria-label="$t('setting__search_clear')" @click="settingQuery = ''">×</button>
      </div>
      <div ref="tabListRef" :class="$style.categoryList" role="tablist" :aria-orientation="horizontalNavigation ? 'horizontal' : 'vertical'" :aria-label="$t('setting')" @keydown="handleTabKeydown">
        <button
          v-for="category in filteredCategories" :id="`settings-tab-${category.id}`" :key="category.id" type="button"
          :class="[$style.categoryButton, { [$style.selected]: activeCategoryId === category.id }]"
          role="tab" :aria-controls="`settings-panel-${category.id}`" :aria-selected="activeCategoryId === category.id"
          :tabindex="activeCategoryId === category.id || (!filteredCategories.some(item => item.id === activeCategoryId) && category.id === filteredCategories[0]?.id) ? 0 : -1"
          :data-category="category.id" @click="selectCategory(category.id)"
        >
          <svg :class="$style.categoryIcon" viewBox="0 0 24 24" aria-hidden="true"><use :xlink:href="`#icon-${category.icon}`" /></svg>
          <span :class="$style.categoryText">{{ category.title }}</span>
          <span v-if="settingQuery && category.matches.length" :class="$style.matchCount">{{ category.matches.length }}</span>
          <svg v-else :class="$style.categoryChevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
        </button>
        <p v-if="!filteredCategories.length" :class="$style.emptySearch" role="status">{{ $t('setting__search_empty') }}</p>
      </div>
    </aside>
    <div ref="contentRef" class="scroll" :class="$style.content" @scroll.passive="rememberScroll">
      <div v-if="settingQuery && !filteredCategories.length" :class="$style.noMatches" role="status">
        <svg viewBox="0 0 32 32" aria-hidden="true"><use xlink:href="#icon-search" /></svg>
        <h2>{{ $t('setting__search_empty') }}</h2>
        <button type="button" @click="settingQuery = ''">{{ $t('setting__search_clear') }}</button>
      </div>
      <section
        v-for="category in categories" v-show="activeCategoryId === category.id && (!settingQuery || filteredCategories.length)" :id="`settings-panel-${category.id}`" :key="category.id"
        :class="[$style.panel, { [$style.panelActive]: activeCategoryId === category.id, [$style.panelMotion]: animationEnabled }]"
        role="tabpanel" :aria-labelledby="`settings-tab-${category.id}`" :aria-hidden="activeCategoryId !== category.id"
        :inert="activeCategoryId !== category.id" tabindex="-1"
      >
        <template v-if="visitedCategories.includes(category.id)">
          <header :class="$style.contentHeading">
            <span :class="$style.eyebrow">{{ $t('setting') }}</span>
            <h2>{{ category.title }}</h2>
            <p v-if="category.summary">{{ category.summary }}</p>
          </header>
          <div v-if="settingQuery && category.matches.length" :class="$style.searchResults" :aria-label="$t('setting__search_placeholder')">
            <button v-for="match in category.matches.slice(0, 8)" :key="match.key" type="button" @click="locateMatch(match.text, true)">{{ match.text }}</button>
          </div>
          <dl :class="$style.settingGroups">
            <!-- Visited panels stay mounted: changing a category must not discard
                 an in-progress text field, modal state, or a pending save. -->
            <component :is="componentName" v-for="componentName in category.components" :key="componentName" />
          </dl>
        </template>
      </section>
    </div>
  </div>
</template>

<script>
import { ref, computed, nextTick, watch, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { messages } from '@root/lang'
import { useRoute, useRouter } from '@common/utils/vueRouter'
import { appSetting } from '@renderer/store/setting'
import { SETTING_CATEGORIES, LEGACY_SETTING_CATEGORIES } from './settingCategories'

import SettingGeneral from './components/SettingGeneral.vue'
import SettingAppearance from './components/SettingAppearance.vue'
import SettingPlay from './components/SettingPlay.vue'
import SettingPlayDetail from './components/SettingPlayDetail.vue'
import SettingDesktopLyric from './components/SettingDesktopLyric.vue'
import SettingSearch from './components/SettingSearch.vue'
import SettingList from './components/SettingList.vue'
import SettingDownload from './components/SettingDownload.vue'
import SettingSync from './components/SettingSync/index.vue'
import SettingOpenAPI from './components/SettingOpenAPI.vue'
import SettingHotKey from './components/SettingHotKey.vue'
import SettingNetwork from './components/SettingNetwork.vue'
import SettingOdc from './components/SettingOdc.vue'
import SettingBackup from './components/SettingBackup.vue'
import SettingOther from './components/SettingOther.vue'
import SettingUpdate from './components/SettingUpdate.vue'
import SettingAbout from './components/SettingAbout.vue'

export default {
  name: 'Setting',
  components: {
    SettingGeneral,
    SettingAppearance,
    SettingPlay,
    SettingPlayDetail,
    SettingDesktopLyric,
    SettingSearch,
    SettingList,
    SettingDownload,
    SettingSync,
    SettingOpenAPI,
    SettingHotKey,
    SettingNetwork,
    SettingOdc,
    SettingBackup,
    SettingOther,
    SettingUpdate,
    SettingAbout,
  },
  setup() {
    const t = useI18n()
    const route = useRoute()
    const router = useRouter()
    const contentRef = ref(null)
    const searchRef = ref(null)
    const tabListRef = ref(null)
    const horizontalNavigation = ref(false)
    let navigationMedia
    const updateNavigationOrientation = () => { horizontalNavigation.value = navigationMedia?.matches ?? false }
    const settingQuery = ref('')
    const resolveCategory = name => {
      const id = typeof name === 'string' ? (LEGACY_SETTING_CATEGORIES[name] ?? name) : ''
      return SETTING_CATEGORIES.some(category => category.id === id) ? id : SETTING_CATEGORIES[0].id
    }
    const activeCategoryId = ref(resolveCategory(route.query.name))
    const visitedCategories = ref([activeCategoryId.value])
    const scrollPositions = new Map()
    const animationEnabled = computed(() => appSetting['common.isShowAnimation'])
    const translationKeys = Object.keys(messages['zh-cn'])
    const hasTranslation = key => Object.prototype.hasOwnProperty.call(messages['zh-cn'], key)
    const categories = computed(() => SETTING_CATEGORIES.map(category => {
      const title = t(category.titleKey)
      const query = settingQuery.value.toLocaleLowerCase()
      const matches = query ? translationKeys
        .filter(key => category.prefixes.some(prefix => key.startsWith(prefix)) && !category.excludePrefixes?.some(prefix => key.startsWith(prefix)))
        .map(key => ({ key, text: t(key) }))
        .filter(item => item.text.toLocaleLowerCase().includes(query)) : []
      return {
        ...category,
        title,
        summary: category.summaryKeys.filter(hasTranslation).map(key => t(key)).join(' · '),
        matches,
      }
    }))
    const filteredCategories = computed(() => {
      const query = settingQuery.value.toLocaleLowerCase()
      if (!query) return categories.value
      return categories.value.filter(category => category.matches.length || `${category.id} ${category.title} ${category.summary} ${(category.keywords ?? []).join(' ')}`.toLocaleLowerCase().includes(query))
    })
    let highlightTimer
    let highlightedElement
    let searchTimer
    let navigationRevision = 0
    const reducedMotion = () => !animationEnabled.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const clearHighlight = () => {
      clearTimeout(highlightTimer)
      highlightedElement?.classList.remove('setting-search-highlight')
      highlightedElement = null
    }
    const rememberScroll = () => {
      if (contentRef.value) scrollPositions.set(activeCategoryId.value, contentRef.value.scrollTop)
    }
    const locateMatch = (query, focus = false) => {
      if (!query) return
      const revision = navigationRevision
      void nextTick(() => {
        if (revision !== navigationRevision) return
        const panel = document.getElementById(`settings-panel-${activeCategoryId.value}`)
        if (!panel) return
        const needle = query.toLocaleLowerCase()
        const candidates = [...panel.querySelectorAll('label, p, h3, h4, [aria-label], [id]')].filter(element => !element.closest('[inert]'))
        const matches = candidates.filter(element => `${element.id ?? ''} ${element.getAttribute('aria-label') ?? ''} ${element.textContent ?? ''}`.toLocaleLowerCase().includes(needle))
        const target = matches.sort((a, b) => (a.textContent?.length ?? 0) - (b.textContent?.length ?? 0))[0]
        if (!target) return
        clearHighlight()
        const group = target.closest('dd') ?? target
        highlightedElement = group
        group.classList.add('setting-search-highlight')
        group.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' })
        if (focus) {
          const focusSelector = 'input, button, select, textarea, [tabindex]'
          const controls = [target, ...group.querySelectorAll(focusSelector)]
          const control = controls.find(element => element.matches(focusSelector) && !element.disabled && element.getAttribute('aria-disabled') !== 'true' && element.getAttribute('aria-hidden') !== 'true' && element.getClientRects().length)
          control?.focus({ preventScroll: true })
        }
        highlightTimer = setTimeout(clearHighlight, 1600)
      })
    }
    const selectCategory = (id, options = {}) => {
      const resolved = resolveCategory(id)
      if (resolved !== activeCategoryId.value) rememberScroll()
      ++navigationRevision
      clearHighlight()
      activeCategoryId.value = resolved
      if (!visitedCategories.value.includes(resolved)) visitedCategories.value.push(resolved)
      const revision = navigationRevision
      void nextTick(() => {
        if (revision !== navigationRevision) return
        contentRef.value?.scrollTo({ top: scrollPositions.get(resolved) ?? 0, behavior: 'auto' })
        if (settingQuery.value) {
          const first = categories.value.find(category => category.id === resolved)?.matches[0]
          locateMatch(first?.text ?? settingQuery.value)
        }
        if (options.focusTab) tabListRef.value?.querySelector(`[data-category="${resolved}"]`)?.focus({ preventScroll: true })
      })
      if (options.updateRoute !== false && route.query.name !== resolved) {
        void router.replace({ path: route.path, query: { ...route.query, name: resolved } }).catch(() => {})
      }
    }
    const handleTabKeydown = event => {
      if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      if (!event.target.matches('[role="tab"]')) return
      const tabs = [...tabListRef.value.querySelectorAll('[role="tab"]')]
      if (!tabs.length) return
      event.preventDefault()
      event.stopPropagation()
      const current = tabs.indexOf(event.target)
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
        : ['ArrowDown', 'ArrowRight'].includes(event.key) ? (current + 1) % tabs.length : (current + tabs.length - 1) % tabs.length
      selectCategory(tabs[index].dataset.category, { focusTab: true })
      tabs[index].scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' })
    }
    watch(() => route.query.name, name => {
      const id = resolveCategory(name)
      if (id !== activeCategoryId.value) selectCategory(id, { updateRoute: false })
    })
    watch(settingQuery, query => {
      clearTimeout(searchTimer)
      if (!query) { clearHighlight(); return }
      searchTimer = setTimeout(() => {
        const first = filteredCategories.value.find(category => category.id === activeCategoryId.value) ?? filteredCategories.value[0]
        if (first) selectCategory(first.id, { updateRoute: false })
      }, 180)
    })
    const handleSearchShortcut = event => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"][aria-modal="true"]')) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === 'f') {
        event.preventDefault()
        searchRef.value?.focus()
        searchRef.value?.select()
      }
    }
    onMounted(() => {
      navigationMedia = window.matchMedia('(max-width: 780px)')
      updateNavigationOrientation()
      navigationMedia.addEventListener('change', updateNavigationOrientation)
      window.addEventListener('keydown', handleSearchShortcut, true)
    })
    onBeforeUnmount(() => {
      ++navigationRevision
      navigationMedia?.removeEventListener('change', updateNavigationOrientation)
      clearTimeout(searchTimer)
      clearHighlight()
      window.removeEventListener('keydown', handleSearchShortcut, true)
    })
    return {
      categories,
      settingQuery,
      searchRef,
      tabListRef,
      horizontalNavigation,
      filteredCategories,
      activeCategoryId,
      visitedCategories,
      animationEnabled,
      contentRef,
      selectCategory,
      locateMatch,
      handleTabKeydown,
      rememberScroll,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.main { display: flex; gap: 24px; height: 100%; min-height: 0; padding: 20px 24px 24px; box-sizing: border-box; overflow: hidden; }
.navigation { flex: 0 0 220px; min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: 16px 10px 12px; box-sizing: border-box; border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: 20px; background: var(--ui-panel, var(--color-content-background)); }
.navigationHeading { display: flex; align-items: center; gap: 10px; padding: 0 12px 18px; svg { width: 21px; height: 21px; color: var(--color-primary); fill: currentColor; } h1 { font-size: 18px; font-weight: 700; line-height: 1.3; color: var(--color-font); } }
.searchField { display: flex; align-items: center; gap: 7px; min-height: 36px; margin: 0 4px 16px; padding: 0 10px; border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: 11px; background: var(--ui-hover, transparent); color: var(--ui-muted, var(--color-font-label)); transition: border-color .16s ease, box-shadow .16s ease; &:focus-within { border-color: var(--color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 12%, transparent); } svg { flex: none; width: 14px; height: 14px; fill: currentColor; } input { width: 100%; min-width: 0; padding: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 12px; color: var(--color-font); &::placeholder { color: var(--ui-muted, var(--color-font-label)); } } button { flex: none; width: 20px; height: 24px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: inherit; font-size: 17px; cursor: pointer; &:hover { color: var(--color-font); background: var(--ui-hover, transparent); } } }
.categoryList { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 5px; overflow-y: auto; padding: 2px 4px 4px; }
.categoryButton { flex: none; display: flex; align-items: center; gap: 10px; min-height: 43px; width: 100%; padding: 10px 12px; border: 1px solid transparent; border-radius: 12px; background: transparent; color: var(--color-font); text-align: left; font: inherit; font-size: 12px; font-weight: 500; line-height: 1.45; cursor: pointer; transition: background-color .16s ease, color .16s ease, border-color .16s ease; &:hover { background: var(--ui-hover, transparent); } &:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; } }
.categoryIcon { flex: none; width: 17px; height: 17px; fill: currentColor; opacity: .76; }
.categoryText { flex: 1; min-width: 0; }
.categoryChevron { flex: none; width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2; opacity: 0; transition: opacity .16s ease; }
.selected { background: var(--ui-selected, var(--color-primary-background-active)); border-color: color-mix(in srgb, var(--color-primary) 13%, transparent); color: var(--color-primary); font-weight: 650; .categoryIcon { opacity: 1; } .categoryChevron { opacity: .85; } }
.matchCount { flex: none; min-width: 16px; padding: 1px 4px; border-radius: 6px; font-size: 10px; text-align: center; color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 10%, transparent); }
.emptySearch { padding: 18px 8px; color: var(--ui-muted, var(--color-font-label)); font-size: 12px; text-align: center; line-height: 1.6; }
.content { flex: 1; min-width: 0; min-height: 0; height: 100%; overflow-y: auto; position: relative; padding: 2px 8px 28px; box-sizing: border-box; scroll-padding: 30px; }
.noMatches { min-height: 240px; height: 70%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; color: var(--ui-muted, var(--color-font-label)); text-align: center; svg { width: 42px; height: 42px; fill: currentColor; opacity: .45; } h2 { font-size: 16px; font-weight: 500; } button { padding: 8px 14px; border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: 10px; background: var(--ui-panel, transparent); color: var(--color-primary); font: inherit; font-size: 12px; cursor: pointer; } }
.panel { width: 100%; max-width: 960px; margin: 0 auto; color: var(--color-font); outline: none; }
.panelActive.panelMotion { animation: settings-panel-enter 160ms cubic-bezier(.2,.7,.2,1) both; }
.contentHeading { padding: 8px 2px 25px; .eyebrow { display: block; margin-bottom: 8px; font-size: 10px; font-weight: 650; letter-spacing: .08em; color: var(--ui-muted, var(--color-font-label)); } h2 { font-size: clamp(22px, 2.4vw, 29px); font-weight: 700; letter-spacing: -.025em; line-height: 1.3; margin: 0; } p { margin-top: 10px; color: var(--ui-muted, var(--color-font-label)); font-size: 12px; line-height: 1.65; } }
.searchResults { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 0 20px; button { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 7px 10px; border-radius: 9px; border: 1px solid var(--ui-border, var(--glass-stroke)); color: var(--color-primary); background: var(--ui-selected, transparent); font: inherit; font-size: 11px; cursor: pointer; &:hover { border-color: var(--color-primary); } } }
.settingGroups { margin: 0; font-size: 13px; line-height: 1.6;
  > :global(dt) { padding: 0 2px; margin: 28px 0 12px; border: 0; background: none; color: var(--color-font); font-size: 15px; font-weight: 650; line-height: 1.5; &:first-child { margin-top: 0; } }
  > :global(dd) { margin: 0 0 12px; padding: 18px 22px; border: 1px solid var(--ui-border, var(--glass-stroke)); border-radius: 16px; background: var(--ui-panel, var(--color-content-background)); min-width: 0; box-sizing: border-box; transition: border-color .16s ease, box-shadow .16s ease;
    > :global(h3):first-child { margin-top: 0; }
    > :global(.gap-top):first-child { margin-top: 0; }
    > :global(div) { max-width: 100%; }
    :global(h3) { margin: 22px 0 11px; color: var(--color-font); font-size: 13px; font-weight: 600; line-height: 1.6; }
    :global(.gap-top) { margin-top: 14px; }
    :global(.p) { margin: 5px 0; padding: 2px 0; font-size: 12px; line-height: 1.65; color: var(--ui-muted, var(--color-font-label)); overflow-wrap: anywhere; }
    :global(.p .btn + .btn) { margin-left: 8px; }
    :global(.gap-left) { margin: 3px 12px 3px 0; }
    :global(.help-icon) { margin: 0 .45em; color: var(--ui-muted, var(--color-font-label)); }
    :global(.help-btn) { padding: 0; margin: 0 .45em; border: 0; background: transparent; color: var(--color-primary); cursor: pointer; }
    :global(input[type='range']) { max-width: 100%; }
    :global(.btn) { max-width: 100%; }
  }
}
.settingGroups :global(.setting-search-highlight) { border-color: color-mix(in srgb, var(--color-primary) 60%, transparent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 12%, transparent); }
@keyframes settings-panel-enter { from { opacity: .45; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
@media (max-width: 1100px) { .main { gap: 18px; padding: 16px; } .navigation { flex-basis: 210px; } .content { padding-right: 3px; } .settingGroups > :global(dd) { padding: 16px 18px; } }
@media (max-width: 780px) { .main { flex-direction: column; gap: 16px; padding: 12px 16px 16px; } .navigation { flex: none; width: 100%; padding: 12px 10px 8px; border-radius: 16px; } .navigationHeading { padding: 0 4px 11px; h1 { font-size: 16px; } svg { width: 18px; height: 18px; } } .searchField { margin: 0 3px 10px; } .categoryList { flex-direction: row; overflow-x: auto; overflow-y: hidden; gap: 5px; padding-bottom: 4px; } .categoryButton { width: auto; flex: none; min-height: 36px; padding: 8px 11px; font-size: 11px; white-space: nowrap; gap: 7px; } .categoryIcon { width: 14px; height: 14px; } .categoryChevron { display: none; } .content { height: auto; padding: 0 2px 20px; } .contentHeading { padding-top: 0; padding-bottom: 19px; .eyebrow { display: none; } h2 { font-size: 23px; } p { margin-top: 7px; } } .settingGroups > :global(dd) { padding: 15px 16px; border-radius: 14px; } }
@media (prefers-reduced-motion: reduce) { .panelActive.panelMotion { animation: none; } .categoryButton, .searchField, .settingGroups > :global(dd) { transition: none; } }
:global(.disableAnimation) .panelActive.panelMotion { animation: none; }
</style>
