import { createApp } from 'vue'

import { i18nPlugin } from './plugins/i18n'

import mountComponents from './components'

import App from './App.vue'

import '@root/common/error'
import { getSetting, onMainWindowInited, onSettingChanged, sendConnectMainWindowEvent } from './utils/ipc'
import { initSetting, mergeSetting } from './store/action'
import { init as initMainWindowChannel } from './core/mainWindowChannel'

window.ELECTRON_DISABLE_SECURITY_WARNINGS = process.env.ELECTRON_DISABLE_SECURITY_WARNINGS

// URL 里的 mode 是主进程创建窗口时读取的最新值，用它兜底覆盖，
// 避免 IPC 时序导致渲染层拿到旧 mode 而打开常规歌词窗。
const urlMode = new URLSearchParams(window.location.search).get('mode')
const pinnedMode = urlMode && ['normal', 'bar', 'island'].includes(urlMode) ? urlMode : null

void getSetting().then((setting) => {
  if (pinnedMode) {
    setting['desktopLyric.mode'] = pinnedMode as LX.DesktopLyric.Config['desktopLyric.mode']
  }
  // window.lx.appSetting = setting
  // Set language automatically
  const languageId = setting['common.langId']
  if (window.i18n.locale !== languageId && languageId != null) {
    window.i18n.setLanguage(languageId)
    window.setLang(languageId)
  }

  // store.commit('setSetting', setting)
  initSetting(setting)

  onSettingChanged(({ params: setting }) => {
    // console.log('onSettingChanged', setting)
    mergeSetting(setting)
  })
  onMainWindowInited(() => {
    sendConnectMainWindowEvent()
  })
  initMainWindowChannel()

  const app = createApp(App)
  app.use(i18nPlugin)
  mountComponents(app)
  app.mount('#root')
})
