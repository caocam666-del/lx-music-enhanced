<template>
  <main :class="$style.home" class="scroll">
    <header class="ui-page-heading">
      <h1>{{ $t('ui_home_welcome') }}</h1>
      <p>{{ $t('ui_home_subtitle') }}</p>
    </header>
    <section v-if="musicInfo.name" :class="$style.nowPlaying" class="ui-surface" aria-labelledby="home-current">
      <div :class="$style.cover">
        <img v-if="musicInfo.pic" :src="musicInfo.pic" alt="" @error="$event.target.style.visibility = 'hidden'">
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3Zm12-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z" /></svg>
      </div>
      <div :class="$style.currentInfo">
        <p id="home-current" :class="$style.eyebrow">{{ $t('ui_home_continue') }}</p>
        <h2 :title="musicInfo.name">{{ musicInfo.name }}</h2>
        <p>{{ musicInfo.singer }}</p>
        <button type="button" class="ui-action" @click="setShowPlayerDetail(true)">{{ $t('ui_home_open_player') }} <span aria-hidden="true">↗</span></button>
      </div>
    </section>
    <section :class="$style.section" aria-labelledby="home-explore">
      <h2 id="home-explore">{{ $t('ui_home_explore') }}</h2>
      <div :class="$style.shortcuts">
        <router-link v-for="item in shortcuts" :key="item.path" :to="item.path" :class="$style.shortcut" class="ui-surface">
          <span :class="$style.shortcutIcon"><svg :viewBox="item.viewBox" aria-hidden="true"><use :xlink:href="item.icon" /></svg></span>
          <span>{{ $t(item.label) }}</span><span :class="$style.arrow" aria-hidden="true">↗</span>
        </router-link>
      </div>
    </section>
    <section :class="$style.section" aria-labelledby="home-collections">
      <div :class="$style.sectionHeading"><h2 id="home-collections">{{ $t('ui_home_collections') }}</h2><router-link to="/list">{{ $t('my_list') }} →</router-link></div>
      <div :class="$style.collections">
        <router-link v-for="(item, index) in collections" :key="item.id" :to="{ path: '/list', query: { id: item.id } }" :class="$style.collection">
          <span :class="$style.collectionArt" :style="{ '--tile-hue': String((index * 47 + 210) % 360) }">
            <img v-if="collectionCovers[item.id]" :key="collectionCovers[item.id]" :src="collectionCovers[item.id]" alt="" decoding="async" @error="collectionCovers[item.id] = ''">
            <span v-else aria-hidden="true">♪</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 9 6-9 6Z" /></svg>
          </span>
          <strong :title="item.name">{{ item.name }}</strong>
        </router-link>
      </div>
    </section>
  </main>
</template>

<script setup>
import { computed, reactive, watch, onBeforeUnmount } from '@common/utils/vueTools'
import { getListMusics } from '@renderer/store/list/action'
import { getPicPath } from '@renderer/core/music'
import { musicInfo } from '@renderer/store/player/state'
import { setShowPlayerDetail } from '@renderer/store/player/action'
import { userLists, loveList, defaultList } from '@renderer/store/list/state'
import { useI18n } from '@root/lang'
const t = useI18n()
const collections = computed(() => [
  { id: loveList.id, name: t(loveList.name) },
  { id: defaultList.id, name: t(defaultList.name) },
  ...userLists.slice(0, 10),
])
const collectionCovers = reactive({})
let coverRevision = 0
let refreshTimer
const refreshCollectionCovers = async() => {
  const revision = ++coverRevision
  const ids = collections.value.map(item => item.id)
  let cursor = 0
  const loadNext = async() => {
    while (cursor < ids.length) {
      if (revision !== coverRevision) return
      const id = ids[cursor++]
      try {
        const songs = await getListMusics(id)
        if (revision !== coverRevision) return
        const first = songs[0]
        collectionCovers[id] = first?.meta.picUrl ?? ''
        if (!first || collectionCovers[id]) continue
        const url = await getPicPath({ musicInfo: first })
        if (revision === coverRevision && songs[0]?.id === first.id) collectionCovers[id] = url || ''
      } catch {
        if (revision === coverRevision) collectionCovers[id] = ''
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, ids.length) }, loadNext))
}
const scheduleCoverRefresh = () => {
  clearTimeout(refreshTimer)
  // Invalidate in-flight work immediately; the new queue starts after batched list events.
  ++coverRevision
  refreshTimer = setTimeout(() => { void refreshCollectionCovers() }, 100)
}
watch(() => collections.value.map(item => item.id), scheduleCoverRefresh, { immediate: true })
window.app_event.on('myListUpdate', scheduleCoverRefresh)
onBeforeUnmount(() => {
  ++coverRevision
  clearTimeout(refreshTimer)
  window.app_event.off('myListUpdate', scheduleCoverRefresh)
})
const shortcuts = [
  { path: '/search', label: 'search', icon: '#icon-search-2', viewBox: '0 0 425.2 425.2' },
  { path: '/songList/list', label: 'song_list', icon: '#icon-album', viewBox: '0 0 425.2 425.2' },
  { path: '/leaderboard', label: 'leaderboard', icon: '#icon-leaderboard', viewBox: '0 0 425.22 425.2' },
]
</script>

<style lang="less" module>
.home { height: 100%; padding: var(--ui-space); box-sizing: border-box; overflow-y: auto; }
.nowPlaying {
  display: flex; align-items: center; gap: clamp(20px, 3vw, 40px); padding: 28px;
  background: linear-gradient(110deg, var(--ui-selected), var(--ui-panel));
}
.cover {
  flex: none; width: clamp(100px, 15vw, 190px); aspect-ratio: 1; border-radius: 14px;
  overflow: hidden; background: var(--ui-hover); box-shadow: var(--ui-shadow);
  display: grid; place-items: center;
  img { width: 100%; height: 100%; object-fit: cover; }
  svg { width: 50%; fill: none; stroke: var(--color-primary); stroke-width: 1.5; }
}
.currentInfo {
  min-width: 0;
  h2 { font-size: clamp(20px, 2.6vw, 34px); line-height: 1.3; margin: 8px 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  p { color: var(--ui-muted); font-size: 13px; }
  button { margin-top: 20px; }
}
.eyebrow { font-size: 11px; font-weight: 600; letter-spacing: .06em; }
.section { margin-top: 28px; h2 { font-size: 18px; font-weight: 650; margin-bottom: 16px; } }
.shortcuts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.shortcut {
  display: flex; align-items: center; gap: 12px; padding: 18px; color: var(--ui-text); text-decoration: none;
  font-size: 14px; transition: background .18s;
  &:hover { background: var(--ui-selected); }
}
.shortcutIcon { display: grid; place-items: center; width: 36px; height: 36px; color: var(--color-primary); svg { width: 20px; height: 20px; fill: currentColor; } }
.arrow { margin-left: auto; color: var(--ui-muted); }
.sectionHeading { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; a { font-size: 12px; color: var(--ui-muted); } }
.collections { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 22px 18px; }
.collection { display: flex; flex-direction: column; gap: 10px; min-width: 0; text-decoration: none; color: var(--ui-text); strong { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } }
.collectionArt {
  position: relative; display: grid; place-items: center; aspect-ratio: 1; border-radius: var(--ui-radius); overflow: hidden;
  background: linear-gradient(145deg, hsl(var(--tile-hue) 46% 58%), hsl(calc(var(--tile-hue) + 36) 48% 32%));
  color: #fff; box-shadow: 0 8px 24px rgb(0 0 0 / .08); font-size: 48px; font-weight: 600;
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
  svg { position: absolute; bottom: 12px; right: 12px; width: 30px; height: 30px; fill: currentColor; opacity: 0; transition: opacity .18s; }
  .collection:hover & svg { opacity: 1; }
}
@media (max-width: 850px) { .shortcuts { gap: 8px; } .shortcut { padding: 12px 8px; gap: 4px; } .nowPlaying { padding: 20px; } }
@media (max-width: 600px) { .shortcuts { grid-template-columns: 1fr; } .collections { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
