<template>
  <nav :class="[$style.menu, { [$style.collapsed]: appSetting['common.asideCollapsed'] }]">
    <div v-for="group in groups" :key="group.id" :class="[$style.group, { [$style.bottom]: group.id === 'system' }]">
      <p v-if="group.label" :class="$style.groupLabel">{{ $t(group.label) }}</p>
      <ul :class="$style.list">
        <li v-for="item in group.items" :key="item.to">
          <router-link
:class="[$style.link, { [$style.active]: $route.meta.name === item.name }]"
            :aria-current="$route.meta.name === item.name ? 'page' : undefined" :to="item.to" :title="$t(item.label)" :aria-label="$t(item.label)"
>
            <span :class="$style.iconBox">
              <svg v-if="item.name === 'Home'" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.2 12 3l9 7.2V21h-6v-7H9v7H3Z" /></svg>
              <svg v-else-if="item.name === 'Statistics'" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18v2H3ZM4 12h3v6H4Zm6-7h3v13h-3Zm7 3h3v10h-3Z" /></svg>
              <svg v-else :viewBox="item.viewBox" aria-hidden="true"><use :xlink:href="item.icon" /></svg>
            </span>
            <span :class="$style.label">{{ $t(item.label) }}</span>
          </router-link>
        </li>
      </ul>
    </div>
    <button type="button" :class="[$style.link, $style.toggle]" :aria-label="$t(appSetting['common.asideCollapsed'] ? 'aside__expand_sidebar' : 'aside__collapse_sidebar')" @click="toggleCollapse">
      <span :class="$style.iconBox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /></svg></span>
      <span :class="$style.label">{{ $t('aside__collapse_sidebar') }}</span>
    </button>
  </nav>
</template>

<script setup>
import { appSetting, updateSetting } from '@renderer/store/setting'
const toggleCollapse = () => { updateSetting({ 'common.asideCollapsed': !appSetting['common.asideCollapsed'] }) }
const groups = [
  {
    id: 'browse',
    label: 'ui_browse',
    items: [
      { to: '/home', name: 'Home', label: 'ui_home', icon: '#icon-logo', viewBox: '0 0 24 24' },
      { to: '/search', name: 'Search', label: 'search', icon: '#icon-search-2', viewBox: '0 0 425.2 425.2' },
      { to: '/songList/list', name: 'SongList', label: 'song_list', icon: '#icon-album', viewBox: '0 0 425.2 425.2' },
      { to: '/leaderboard', name: 'Leaderboard', label: 'leaderboard', icon: '#icon-leaderboard', viewBox: '0 0 425.22 425.2' },
    ],
  },
  {
    id: 'library',
    label: 'ui_library',
    items: [
      { to: '/list', name: 'List', label: 'my_list', icon: '#icon-love', viewBox: '0 0 444.87 391.18' },
      { to: '/statistics', name: 'Statistics', label: 'ui_statistics', icon: '', viewBox: '0 0 24 24' },
      { to: '/download', name: 'Download', label: 'download', icon: '#icon-download-2', viewBox: '0 0 425.2 425.2' },
    ],
  },
  {
    id: 'system',
    label: '',
    items: [
      { to: '/setting', name: 'Setting', label: 'setting', icon: '#icon-setting', viewBox: '0 0 493.23 436.47' },
    ],
  },
]
</script>

<style lang="less" module>
.menu { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; -webkit-app-region: no-drag; }
.group { margin-bottom: 20px; }
.groupLabel { padding: 0 12px; margin-bottom: 8px; font-size: 10px; font-weight: 600; color: var(--ui-muted); letter-spacing: .08em; line-height: 20px; white-space: nowrap; }
.list { display: flex; flex-direction: column; gap: 4px; }
.bottom { margin-top: auto; margin-bottom: 4px; padding-top: 20px; }
.link {
  display: flex; align-items: center; gap: 12px; height: 42px; width: 100%; padding: 0 12px;
  box-sizing: border-box; border-radius: 10px; color: var(--ui-text); text-decoration: none; cursor: pointer;
  border: 1px solid transparent; background: transparent; font: inherit; text-align: left;
  transition: background .16s, color .16s;
  &:hover { background: var(--ui-hover); }
  &.active { background: var(--ui-selected); color: var(--color-primary); font-weight: 600; }
}
.iconBox { flex: none; display: grid; place-items: center; width: 20px; height: 20px; svg { width: 20px; height: 20px; fill: currentColor; } }
.toggle {
  color: var(--ui-text);
  font-weight: 500;
  flex: none;
  .iconBox svg { fill: none; }
  &:hover { color: var(--color-primary); }
}
.label { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.collapsed {
  .groupLabel { height: 8px; overflow: hidden; font-size: 0; padding: 0; margin-bottom: 4px; }
  .link { padding: 0 9px; gap: 0; }
  .label { display: none; }
}
@media (max-width: 900px) {
  .groupLabel { height: 8px; overflow: hidden; font-size: 0; padding: 0; margin-bottom: 4px; }
  .link { padding: 0 9px; gap: 0; }
  .label { display: none; }
  .toggle { display: none; }
}
</style>
