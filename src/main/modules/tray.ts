import { Tray, nativeImage, BrowserWindow, app, nativeTheme, ipcMain, screen } from 'electron'
import { isMac, isWin } from '@common/utils'
import path from 'node:path'
import {
  hideWindow as hideMainWindow,
  isExistWindow as isExistMainWindow,
  isShowWindow as isShowMainWindow,
  sendTaskbarButtonClick,
  showWindow as showMainWindow,
} from './winMain'
import { quitApp } from '@main/app'
import { TRAY_AUTO_ID } from '@common/constants'
import { getTrayMenuPosition } from './trayMenuPosition'

let tray: Electron.Tray | null
let isEnableTray: boolean = false
let themeId: number
let isShowStatusBarLyric: boolean = false

const playerState = {
  empty: false,
  collect: false,
  play: false,
  next: true,
  prev: true,
}

const watchConfigKeys = [
  'desktopLyric.enable',
  'desktopLyric.isLock',
  'desktopLyric.isAlwaysOnTop',
  'tray.themeId',
  'tray.enable',
  'player.isShowStatusBarLyric',
  'common.langId',
  'tray.menuTheme',
] satisfies Array<keyof LX.AppSetting>

const themeList = [
  {
    id: 0,
    fileName: 'trayTemplate',
    isNative: true,
  },
  {
    id: 1,
    fileName: 'tray_origin',
    isNative: false,
  },
  {
    id: 2,
    fileName: 'tray_black',
    isNative: false,
  },
]

const messages = {
  'en-us': {
    collect: 'Love',
    uncollect: 'Unlove',
    play: 'Play',
    pause: 'Pause',
    next: 'Next Song',
    prev: 'Prev Song',
    hide_win_main: 'Hide Main Window',
    show_win_main: 'Show Main Window',
    hide_win_lyric: 'Hide Lyric Window',
    show_win_lyric: 'Show Lyric Window',
    lock_win_lyric: 'Lock Lyric Window',
    unlock_win_lyric: 'Unlock Lyric Window',
    top_win_lyric: 'On-top Lyric Window',
    untop_win_lyric: 'Un-top Lyric Window',
    show_statusbar_lyric: 'Show Lyrics on Statusbar',
    hide_statusbar_lyric: 'Hide Lyrics on Statusbar',
    exit: 'Exit',
    on: 'On',
    music_name: 'Title: ',
    music_singer: 'Artist: ',
    noPlaying: 'Not playing',
    lxMusic: 'LX Music',
    island: 'Island',
    off: 'Off',
    locked: 'Locked',
    unlocked: 'Unlocked',
    topped: 'On top',
    untopped: 'Not on top',
    desktopLyric: 'Desktop lyrics',
    trayMenuHint: 'Tray menu',
    trayLeftTip: 'Left-click icon to show main window',
    toggleMenuTheme: 'Toggle dark / light theme',
  },
  'zh-cn': {
    collect: '收藏',
    uncollect: '取消收藏',
    play: '播放',
    pause: '暂停',
    next: '下一曲',
    prev: '上一曲',
    hide_win_main: '隐藏主界面',
    show_win_main: '显示主界面',
    hide_win_lyric: '关闭桌面歌词',
    show_win_lyric: '开启桌面歌词',
    lock_win_lyric: '锁定桌面歌词',
    unlock_win_lyric: '解锁桌面歌词',
    top_win_lyric: '置顶歌词',
    untop_win_lyric: '取消置顶',
    show_statusbar_lyric: '显示状态栏歌词',
    hide_statusbar_lyric: '隐藏状态栏歌词',
    exit: '退出',
    on: '已开启',
    music_name: '歌曲名: ',
    music_singer: '艺术家: ',
    noPlaying: '未在播放',
    lxMusic: 'LX Music',
    island: '灵动岛',
    off: '已关闭',
    locked: '已锁定',
    unlocked: '未锁定',
    topped: '已置顶',
    untopped: '未置顶',
    desktopLyric: '桌面歌词',
    trayMenuHint: '托盘菜单',
    trayLeftTip: '左键单击图标显示主界面',
    toggleMenuTheme: '切换深色 / 浅色主题',
  },
  'zh-tw': {
    collect: '收藏',
    uncollect: '取消收藏',
    play: '播放',
    pause: '暫停',
    next: '下一曲',
    prev: '上一曲',
    hide_win_main: '隱藏軟體視窗',
    show_win_main: '顯示軟體視窗',
    hide_win_lyric: '關閉歌詞視窗',
    show_win_lyric: '開啟歌詞視窗',
    lock_win_lyric: '鎖定歌詞視窗',
    unlock_win_lyric: '解鎖歌詞視窗',
    top_win_lyric: '置頂歌詞視窗',
    untop_win_lyric: '取消置頂歌詞視窗',
    show_statusbar_lyric: '顯示狀態列歌詞',
    hide_statusbar_lyric: '隱藏狀態列歌詞',
    exit: '退出',
    on: '已開啟',
    music_name: '標題: ',
    music_singer: '演出者: ',
    noPlaying: '未在播放',
    lxMusic: 'LX Music',
    island: '靈動島',
    off: '已關閉',
    locked: '已鎖定',
    unlocked: '未鎖定',
    topped: '已置頂',
    untopped: '未置頂',
    desktopLyric: '桌面歌詞',
    trayMenuHint: '托盤選單',
    trayLeftTip: '左鍵單擊圖顯示主視窗',
    toggleMenuTheme: '切換深色 / 淺色主題',
  },
} as const
type Messages = typeof messages
type Langs = keyof Messages
const i18n = {
  message: messages['zh-cn'] as Messages[Langs],
  fallbackLocale: 'en-us' as 'en-us',
  getMessage(key: keyof Messages[Langs]) {
    return this.message[key]
  },
  setLang(lang?: Langs | null) {
    this.message = lang
      ? messages[lang] ?? messages[this.fallbackLocale]
      : messages[this.fallbackLocale]
  },
}

const getIconPath = (id: number) => {
  let theme = id == TRAY_AUTO_ID
    ? global.lx.theme.shouldUseDarkColors
      ? themeList[0] : themeList[2]
    : themeList.find(item => item.id === id) ?? themeList[0]
  return path.join(global.staticPath, 'images/tray', theme.fileName + (isWin ? '.ico' : '.png'))
}

let trayMenuWin: BrowserWindow | null = null
let trayMenuIpcRegistered = false
const TRAY_MENU_WIDTH = 308
const TRAY_MENU_HEIGHT = 540

// dev 下 __dirname 为 dist_dev，prod 下为 app.asar/dist；两处均将 tray-menu 复制到同级目录
const getTrayMenuDir = () => path.join(__dirname, 'tray-menu')

const resolveMenuTheme = (): 'dark' | 'light' => {
  const mode = global.lx.appSetting['tray.menuTheme']
  if (mode === 'dark' || mode === 'light') return mode
  return nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
}

const buildMenuState = () => {
  const ps = global.lx.player_status
  const setting = global.lx.appSetting
  const m = i18n.message
  return {
    theme: resolveMenuTheme(),
    accent: ps.coverAccent ?? '',
    version: app.getVersion(),
    text: {
      noPlaying: m.noPlaying,
      lxMusic: m.lxMusic,
      play: m.play,
      pause: m.pause,
      collect: m.collect,
      uncollect: m.uncollect,
      show_win_lyric: m.show_win_lyric,
      hide_win_lyric: m.hide_win_lyric,
      lock_win_lyric: m.lock_win_lyric,
      unlock_win_lyric: m.unlock_win_lyric,
      top_win_lyric: m.top_win_lyric,
      untop_win_lyric: m.untop_win_lyric,
      show_win_main: m.show_win_main,
      hide_win_main: m.hide_win_main,
      show_statusbar_lyric: m.show_statusbar_lyric,
      hide_statusbar_lyric: m.hide_statusbar_lyric,
      exit: m.exit,
      on: m.on,
      island: m.island,
      off: m.off,
      locked: m.locked,
      unlocked: m.unlocked,
      topped: m.topped,
      untopped: m.untopped,
      desktopLyric: m.desktopLyric,
      trayMenuHint: m.trayMenuHint,
      trayLeftTip: m.trayLeftTip,
      toggleMenuTheme: m.toggleMenuTheme,
    },
    player: {
      name: ps.name,
      singer: ps.singer,
      albumName: ps.albumName,
      picUrl: ps.picUrl,
      status: ps.status,
      collect: ps.collect,
      progress: ps.progress,
      duration: ps.duration,
      empty: playerState.empty,
    },
    desktopLyric: {
      enable: setting['desktopLyric.enable'],
      isLock: setting['desktopLyric.isLock'],
      isAlwaysOnTop: setting['desktopLyric.isAlwaysOnTop'],
    },
    mainWindowVisible: isExistMainWindow() && isShowMainWindow(),
    showStatusBarLyricMenu: isMac,
    statusBarLyric: isShowStatusBarLyric,
  }
}

const hideTrayMenu = () => {
  if (trayMenuWin && !trayMenuWin.isDestroyed() && trayMenuWin.isVisible()) trayMenuWin.hide()
}

const syncTrayMenu = () => {
  if (trayMenuWin && !trayMenuWin.isDestroyed()) {
    trayMenuWin.webContents.send('tray-menu:state', buildMenuState())
  }
}

const ensureTrayMenuWindow = () => {
  if (trayMenuWin && !trayMenuWin.isDestroyed()) return trayMenuWin
  const dir = getTrayMenuDir()
  trayMenuWin = new BrowserWindow({
    width: TRAY_MENU_WIDTH,
    height: TRAY_MENU_HEIGHT,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(dir, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  })
  trayMenuWin.setMenu(null)
  trayMenuWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  trayMenuWin.on('blur', hideTrayMenu)
  trayMenuWin.on('closed', () => { trayMenuWin = null })
  void trayMenuWin.loadFile(path.join(dir, 'index.html'))

  if (!trayMenuIpcRegistered) {
    trayMenuIpcRegistered = true
    ipcMain.on('tray-menu:ready', () => { syncTrayMenu() })
    ipcMain.on('tray-menu:height', (_, height: number) => {
      if (!trayMenuWin || trayMenuWin.isDestroyed()) return
      const h = Math.round(height)
      if (Number.isFinite(h) && h > 100 && h < 900 && trayMenuWin.getBounds().height !== h) {
        trayMenuWin.setSize(TRAY_MENU_WIDTH, h, false)
      }
    })
    // 播放控件与主题切换点击后保持菜单常驻，只有其他功能键或点击桌面空白处才关闭
    const KEEP_OPEN_ACTIONS = new Set([
      'play', 'pause', 'prev', 'next', 'collect', 'unCollect',
      'togglePlay', 'toggleCollect', 'toggleMenuTheme', 'seek',
    ])
    ipcMain.on('tray-menu:action', (_, action: string, data?: unknown) => {
      switch (action) {
        case 'play': case 'pause': case 'prev': case 'next': case 'collect': case 'unCollect':
          sendTaskbarButtonClick(action)
          break
        case 'seek':
          sendTaskbarButtonClick('seek', data)
          break
        case 'togglePlay':
          sendTaskbarButtonClick(playerState.play ? 'pause' : 'play')
          break
        case 'toggleCollect':
          sendTaskbarButtonClick(global.lx.player_status.collect ? 'unCollect' : 'collect')
          break
        case 'toggleMenuTheme': {
          const next = resolveMenuTheme() === 'dark' ? 'light' : 'dark'
          handleUpdateConfig({ 'tray.menuTheme': next })
          syncTrayMenu()
          break
        }
        case 'toggleDesktopLyric':
          handleUpdateConfig({ 'desktopLyric.enable': !global.lx.appSetting['desktopLyric.enable'] })
          break
        case 'toggleLockLyric':
          handleUpdateConfig({ 'desktopLyric.isLock': !global.lx.appSetting['desktopLyric.isLock'] })
          break
        case 'toggleTopLyric':
          handleUpdateConfig({ 'desktopLyric.isAlwaysOnTop': !global.lx.appSetting['desktopLyric.isAlwaysOnTop'] })
          break
        case 'toggleStatusBarLyric':
          handleUpdateConfig({ 'player.isShowStatusBarLyric': !isShowStatusBarLyric })
          break
        case 'toggleMainWindow':
          if (isExistMainWindow() && isShowMainWindow()) hideMainWindow()
          else showMainWindow()
          break
        case 'exit':
          quitApp()
          return
      }
      if (!KEEP_OPEN_ACTIONS.has(action)) hideTrayMenu()
    })
  }
  return trayMenuWin
}

const showTrayMenu = (trayBounds?: Electron.Rectangle) => {
  const win = ensureTrayMenuWindow()
  const rawAnchor = trayBounds ?? tray?.getBounds()
  // 托盘图标在「隐藏的图标」溢出区时 getBounds() 可能全为 0，getTrayMenuPosition 会退回右下角
  const anchor = rawAnchor && rawAnchor.width > 0 && rawAnchor.height > 0 ? rawAnchor : null
  const display = screen.getDisplayMatching(anchor ?? { x: 0, y: 0, width: 0, height: 0 })
  const { width, height } = win.getBounds()
  // 从托盘图标向上展开（任务栏在底部）或向下展开（任务栏在顶部）
  const { x, y } = getTrayMenuPosition(anchor, display, width, height)
  win.setPosition(x, y, false)
  win.show()
  win.focus()
  syncTrayMenu()
}

export const createMenu = () => {
  syncTrayMenu()
}

export const createTray = () => {
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  if ((tray && !tray.isDestroyed()) || !global.lx.appSetting['tray.enable']) return

  // 托盘
  tray = new Tray(nativeImage.createFromPath(getIconPath(global.lx.appSetting['tray.themeId'])))
  tray.setContextMenu(null) // 禁用系统原生菜单，改用自定义浮层
  tray.setIgnoreDoubleClickEvents(true)
  tray.on('right-click', (_, bounds) => {
    if (bounds) showTrayMenu(bounds)
    else showTrayMenu()
  })
  // 预先创建并加载浮层窗口，首次右键即可零延迟弹出
  ensureTrayMenuWindow()
  if (isWin) {
    tray.on('click', () => {
      hideTrayMenu()
      showMainWindow()
    })
  }
}

export const destroyTray = () => {
  hideTrayMenu()
  if (trayMenuWin && !trayMenuWin.isDestroyed()) {
    trayMenuWin.destroy()
    trayMenuWin = null
  }
  if (!tray) return
  tray.destroy()
  isEnableTray = false
  isShowStatusBarLyric = false
  tray = null
}

const handleUpdateConfig = (setting: Partial<LX.AppSetting>) => {
  global.lx.event_app.update_config(setting)
}

export const setTrayImage = (themeId: number) => {
  if (!tray) return
  tray.setImage(nativeImage.createFromPath(getIconPath(themeId)))
}

const setLyric = (lyricLineText?: string) => {
  if (isShowStatusBarLyric && tray && lyricLineText != null) {
    tray.setTitle(lyricLineText)
  }
}

const defaultTip = 'LX Music'
const setTip = () => {
  if (!tray) return

  let name = global.lx.player_status.name
  let tip: string
  if (name) {
    if (name.length > 20) name = name.substring(0, 20) + '...'
    let singer = global.lx.player_status.singer
    if (singer?.length > 20) singer = singer.substring(0, 20) + '...'

    tip = `${defaultTip}\n${i18n.getMessage('music_name')}${name}${singer ? `\n${i18n.getMessage('music_singer')}${singer}` : ''}`
  } else tip = defaultTip
  tray.setToolTip(tip)
}

const init = () => {
  if (themeId != global.lx.appSetting['tray.themeId']) {
    themeId = global.lx.appSetting['tray.themeId']
    setTrayImage(themeId)
  }
  if (isEnableTray !== global.lx.appSetting['tray.enable']) {
    isEnableTray = global.lx.appSetting['tray.enable']
    global.lx.appSetting['tray.enable'] ? createTray() : destroyTray()
  }
  if (isShowStatusBarLyric !== global.lx.appSetting['player.isShowStatusBarLyric']) {
    isShowStatusBarLyric = global.lx.appSetting['player.isShowStatusBarLyric']
    if (isShowStatusBarLyric) {
      setLyric(global.lx.player_status.lyricLineText)
    } else {
      tray?.setTitle('')
    }
  }
  setTip()
  createMenu()
}

export default () => {
  global.lx.event_app.on('updated_config', (keys, setting) => {
    if (!watchConfigKeys.some(key => keys.includes(key))) return

    if (keys.includes('common.langId')) i18n.setLang(setting['common.langId'])

    init()
  })

  global.lx.event_app.on('main_window_ready_to_show', () => {
    createMenu()
  })
  global.lx.event_app.on('main_window_show', () => {
    createMenu()
  })
  if (!isWin) {
    global.lx.event_app.on('main_window_focus', () => {
      createMenu()
    })
    global.lx.event_app.on('main_window_blur', () => {
      createMenu()
    })
  }
  global.lx.event_app.on('main_window_hide', () => {
    createMenu()
  })
  global.lx.event_app.on('main_window_close', () => {
    destroyTray()
  })

  global.lx.event_app.on('app_inited', () => {
    i18n.setLang(global.lx.appSetting['common.langId'])
    init()
  })

  global.lx.event_app.on('system_theme_change', () => {
    if (global.lx.appSetting['tray.themeId'] != TRAY_AUTO_ID) return
    setTrayImage(global.lx.appSetting['tray.themeId'])
    // 托盘菜单「跟随系统主题」模式也需要即时切换
    syncTrayMenu()
  })

  global.lx.event_app.on('player_status', (status) => {
    let updated = false
    if (status.status) {
      switch (status.status) {
        case 'paused':
          playerState.play = false
          playerState.empty &&= false
          setLyric('')
          break
        case 'error':
          playerState.play = false
          playerState.empty &&= false
          setLyric('')
          break
        case 'playing':
          playerState.play = true
          playerState.empty &&= false
          setLyric(global.lx.player_status.lyricLineText)
          break
        case 'stoped':
          playerState.play &&= false
          playerState.empty = true
          setLyric('')
          break
      }
      updated = true
    } else {
      setLyric(status.lyricLineText)
    }
    if (status.name != null) setTip()
    if (status.singer != null) setTip()
    if (status.collect != null) {
      playerState.collect = status.collect
      updated = true
    }
    if (updated) init()
    // 播放进度、封面取色等高频状态直接同步到可见的托盘浮层
    syncTrayMenu()
  })
}
