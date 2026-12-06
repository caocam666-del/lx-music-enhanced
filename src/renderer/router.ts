import { createRouter, createWebHashHistory } from 'vue-router'


const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/home',
      name: 'Home',
      component: async() => import(/* webpackChunkName: "view-home" */ './views/Home/index.vue'),
      meta: { name: 'Home' },
    },
    {
      path: '/search',
      name: 'Search',
      component: async() => import(/* webpackChunkName: "view-search" */ './views/Search/index.vue'),
      meta: {
        name: 'Search',
      },
    },
    {
      path: '/songList/list',
      name: 'SongList',
      component: async() => import(/* webpackChunkName: "view-songlist-list" */ './views/songList/List/index.vue'),
      meta: {
        name: 'SongList',
      },
    },
    {
      path: '/songList/detail',
      name: 'SongListDetail',
      component: async() => import(/* webpackChunkName: "view-songlist-detail" */ './views/songList/Detail/index.vue'),
      meta: {
        name: 'SongList',
      },
    },
    {
      path: '/leaderboard',
      name: 'Leaderboard',
      component: async() => import(/* webpackChunkName: "view-leaderboard" */ './views/Leaderboard/index.vue'),
      meta: {
        name: 'Leaderboard',
      },
    },
    {
      path: '/list',
      name: 'List',
      component: async() => import(/* webpackChunkName: "view-list" */ './views/List/index.vue'),
      meta: {
        name: 'List',
      },
    },
    {
      path: '/statistics',
      name: 'Statistics',
      component: async() => import(/* webpackChunkName: "view-statistics" */ './views/Statistics/index.vue'),
      meta: { name: 'Statistics' },
    },
    {
      path: '/download',
      name: 'Download',
      component: async() => import(/* webpackChunkName: "view-download" */ './views/Download/index.vue'),
      meta: {
        name: 'Download',
      },
    },
    {
      path: '/setting',
      name: 'Setting',
      component: async() => import(/* webpackChunkName: "view-setting" */ './views/Setting/index.vue'),
      meta: {
        name: 'Setting',
      },
    },
    { path: '/:pathMatch(.*)*', redirect: '/search' },
  ],
  linkActiveClass: 'active-link',
  linkExactActiveClass: 'exact-active-link',
})


export default router
