// LX Music 自定义托盘菜单渲染逻辑（纯静态，无框架依赖）
const $ = id => document.getElementById(id)
const api = window.lxTrayMenu
let state = {}
let dragging = false
let seekTarget = null
let seekTargetAt = 0

// 拖动中或刚提交 seek 的短暂窗口内优先绘制目标位置，避免被旧的进度推送覆盖造成回跳
const paintProgress = (ratio, currentSec, durationSec) => {
  const pct = (Math.min(1, Math.max(0, ratio)) * 100).toFixed(2) + '%'
  $('np-fill').style.width = pct
  $('np-knob').style.left = pct
  $('np-time-now').textContent = formatTime(currentSec)
  $('np-progress').setAttribute('aria-valuenow', String(Math.round(Math.min(1, Math.max(0, ratio)) * 100)))
}

const formatTime = sec => {
  if (!Number.isFinite(sec) || sec < 0) return '00:00'
  const s = Math.floor(sec)
  const m = Math.floor(s / 60)
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

const setPill = (el, text, active) => {
  el.textContent = text
  el.classList.toggle('off', !active)
}

const setAccent = (accent) => {
  const rgb = typeof accent === 'string' && /^\s*\d+\s*,\s*\d+\s*,\s*\d+\s*$/.test(accent)
    ? accent.trim()
    : '240, 98, 146'
  const root = document.documentElement.style
  root.setProperty('--accent', `rgb(${rgb})`)
  root.setProperty('--accent-soft', `rgba(${rgb}, .14)`)
  root.setProperty('--accent-glow', `rgba(${rgb}, .28)`)
  root.setProperty('--stroke-accent', `rgba(${rgb}, .25)`)
  root.setProperty('--hover', `rgba(${rgb}, .14)`)
}

const render = (next) => {
  state = { ...state, ...next }
  const t = state.text || {}
  const s = state.player || {}

  // 主题：dark / light
  document.documentElement.className = state.theme === 'light' ? 'light' : 'dark'
  if (state.accent) setAccent(state.accent)

  // 正在播放
  const title = $('np-title')
  const sub = $('np-sub')
  title.textContent = s.name || t.noPlaying || '未在播放'
  sub.textContent = s.name
    ? [s.singer, s.albumName].filter(Boolean).join(' · ') || t.lxMusic
    : t.lxMusic || 'LX Music'
  $('np-title').title = title.textContent
  $('np-sub').title = sub.textContent

  const cover = $('cover')
  const coverImg = $('cover-img')
  if (s.picUrl) {
    coverImg.onload = () => cover.classList.add('has-img')
    coverImg.onerror = () => cover.classList.remove('has-img')
    if (coverImg.getAttribute('src') !== s.picUrl) {
      cover.classList.remove('has-img')
      coverImg.setAttribute('src', s.picUrl)
    }
  } else {
    cover.classList.remove('has-img')
    coverImg.removeAttribute('src')
  }

  const collect = !!s.collect
  $('np-heart').classList.toggle('active', collect)
  $('btn-love').classList.toggle('active', collect)
  $('np-heart').title = collect ? (t.uncollect || '取消收藏') : (t.collect || '收藏')
  $('btn-love').title = $('np-heart').title

  const playing = s.status === 'playing'
  const empty = !!s.empty
  $('icon-play').style.display = playing ? 'none' : ''
  $('icon-pause').style.display = playing ? '' : 'none'
  $('btn-play').title = playing ? (t.pause || '暂停') : (t.play || '播放')
  $('btn-play').setAttribute('aria-label', $('btn-play').title)

  const duration = s.duration || 0
  const progress = duration > 0 ? Math.min(1, Math.max(0, (s.progress || 0) / duration)) : 0
  $('np-time-max').textContent = formatTime(duration)
  if (!dragging) {
    if (seekTarget !== null) {
      const reached = Math.abs((s.progress || 0) - seekTarget) < 1.5
      const expired = Date.now() - seekTargetAt > 1500
      if (reached || expired) seekTarget = null
      else {
        paintProgress(seekTarget / (duration || 1), seekTarget, duration)
      }
    }
    if (seekTarget === null) paintProgress(progress, s.progress || 0, duration)
  }

  // 播放控制禁用态
  for (const btn of document.querySelectorAll('.transport button, #np-heart')) {
    btn.disabled = empty
  }

  // 桌面歌词状态
  const dl = state.desktopLyric || {}
  const dlOn = !!dl.enable
  $('label-desktop-lyric').textContent = dlOn ? (t.hide_win_lyric || '关闭桌面歌词') : (t.show_win_lyric || '开启桌面歌词')
  setPill($('pill-desktop-lyric'), dlOn ? (t.island || '灵动岛') : (t.off || '已关闭'), dlOn)
  $('label-lock-lyric').textContent = dl.isLock ? (t.unlock_win_lyric || '解锁桌面歌词') : (t.lock_win_lyric || '锁定桌面歌词')
  setPill($('pill-lock-lyric'), dl.isLock ? (t.locked || '已锁定') : (t.unlocked || '未锁定'), !!dl.isLock)
  $('label-top-lyric').textContent = dl.isAlwaysOnTop ? (t.untop_win_lyric || '取消置顶') : (t.top_win_lyric || '置顶桌面歌词')
  setPill($('pill-top-lyric'), dl.isAlwaysOnTop ? (t.topped || '已置顶') : (t.untopped || '未置顶'), !!dl.isAlwaysOnTop)

  $('label-main-window').textContent = state.mainWindowVisible ? (t.hide_win_main || '隐藏主界面') : (t.show_win_main || '显示主界面')
  const showStatusBar = !!state.showStatusBarLyricMenu
  $('item-statusbar-lyric').style.display = showStatusBar ? '' : 'none'
  $('divider-statusbar').style.display = showStatusBar ? '' : 'none'
  if (showStatusBar) {
    $('label-statusbar-lyric').textContent = state.statusBarLyric ? (t.hide_statusbar_lyric || '隐藏状态栏歌词') : (t.show_statusbar_lyric || '显示状态栏歌词')
    setPill($('pill-statusbar-lyric'), state.statusBarLyric ? (t.on || '已开启') : (t.off || '已关闭'), !!state.statusBarLyric)
  }
  $('label-exit').textContent = t.exit || '退出'
  $('footer-tip').textContent = t.trayLeftTip || '左键单击图标显示主界面'
  $('footer-version').textContent = state.version || ''
  $('menu-hint').textContent = t.trayMenuHint || '托盘菜单'
  const themeBtn = $('btn-theme')
  if (themeBtn) {
    themeBtn.title = t.toggleMenuTheme || '切换深色 / 浅色主题'
    themeBtn.setAttribute('aria-label', themeBtn.title)
  }
  document.querySelector('[data-i18n="desktopLyric"]').textContent = t.desktopLyric || '桌面歌词'

  // 上报实际高度，避免内容溢出
  if (api && api.setHeight) api.setHeight(Math.ceil(document.querySelector('.menu').getBoundingClientRect().height))
}

document.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-action]')
  if (!btn || btn.disabled) return
  if (api && api.sendAction) api.sendAction(btn.getAttribute('data-action'))
})

// 进度条可点击/拖动跳转
const bindProgress = () => {
  const area = $('np-progress')
  if (!area) return
  const ratioOf = (event) => {
    const rect = area.getBoundingClientRect()
    if (!rect.width) return 0
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
  }
  area.addEventListener('pointerdown', (event) => {
    if (!state.player?.duration) return
    dragging = true
    try { area.setPointerCapture?.(event.pointerId) } catch (_) {}
    const ratio = ratioOf(event)
    paintProgress(ratio, ratio * state.player.duration, state.player.duration)
  })
  area.addEventListener('pointermove', (event) => {
    if (!dragging) return
    const duration = state.player?.duration || 0
    const ratio = ratioOf(event)
    paintProgress(ratio, ratio * duration, duration)
  })
  const finishDrag = (event, commit) => {
    if (!dragging) return
    dragging = false
    const duration = state.player?.duration || 0
    const ratio = ratioOf(event)
    if (commit && duration > 0) {
      const targetSec = ratio * duration
      state.player.progress = targetSec
      seekTarget = targetSec
      seekTargetAt = Date.now()
      if (api?.sendAction) api.sendAction('seek', targetSec)
    }
    paintProgress(ratio, ratio * duration, duration)
  }
  area.addEventListener('pointerup', (event) => finishDrag(event, true))
  area.addEventListener('pointercancel', (event) => finishDrag(event, false))
  area.addEventListener('keydown', (event) => {
    const duration = state.player?.duration || 0
    if (!duration || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
    event.preventDefault()
    const delta = event.key === 'ArrowRight' ? 5 : -5
    const targetSec = Math.min(duration, Math.max(0, (state.player.progress || 0) + delta))
    seekTarget = targetSec
    seekTargetAt = Date.now()
    state.player.progress = targetSec
    paintProgress(targetSec / duration, targetSec, duration)
    if (api?.sendAction) api.sendAction('seek', targetSec)
  })
}
bindProgress()

if (api) {
  api.onState(render)
  api.ready()
}
