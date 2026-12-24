// Luminous Harmonic: 壁纸应用 + 可读性蒙层联动
// 壁纸强度 / 背景透明度 / 可读性蒙层统一由 CSS 变量驱动 (见 visualPreferences.ts / luminous.less)：
//   --lx-wallpaper-alpha  壁纸层透明度 (0.55~1.0, 由"背景强度"滑块决定)
//   --lx-bg-alpha         主题底色薄纱透明度 (由"背景透明度"滑块决定)
//   --wallpaper-scrim-opacity 可读性蒙层 (由"壁纸可读性"滑块决定)
// 这里只负责切换壁纸内容与 html.has-wallpaper 状态类, 不再按壁纸亮度压暗透明度
// (之前亮色壁纸被压到 0.28, 浅色主题下几乎看不见)。
import { saveWallpaperImage } from '@renderer/utils/ipc'

const setWallpaperActive = active => {
  document.documentElement.classList.toggle('has-wallpaper', !!active)
}

/**
 * 把壁纸 data URL 落盘到 LxDatas，localStorage 只保留 file:// URL。
 * 兼容旧数据：首次启动读取到旧版 base64 时会自动迁移。
 */
export const persistWallpaperDataUrl = async dataUrl => {
  if (!dataUrl || !dataUrl.startsWith('data:')) return dataUrl
  try {
    const url = await saveWallpaperImage(dataUrl)
    window.localStorage.setItem('lx-wallpaper', url)
    return url
  } catch (err) {
    console.warn('[wallpaper] failed to persist image to disk', err)
    return dataUrl
  }
}

export const applyWallpaper = dataUrl => {
  const el = document.getElementById('lx-wallpaper-bg')
  if (el) {
    el.style.backgroundImage = dataUrl ? `url(${dataUrl})` : 'none'
    el.style.backgroundSize = ''
  }
  hideBackdrop()
  if (dataUrl) {
    // Luminous Harmonic: 自定义壁纸与 WE 壁纸互斥 — 设置自定义壁纸时停掉 WE 视频层并清除
    // WE 记录, 否则启动恢复时二者写同一背景层互相覆盖 (表现为"重启后壁纸丢失")
    const video = document.getElementById('lx-wallpaper-video')
    if (video) {
      video.pause()
      video.removeAttribute('src')
      video.style.display = 'none'
    }
    window.localStorage.removeItem('lx-we-current')
  }
  setWallpaperActive(!!dataUrl)
}

// Luminous Harmonic: 模糊底衬层开关 — 仅 WE 场景/web (方形预览图 contain 显示) 时启用
const hideBackdrop = () => {
  const bd = document.getElementById('lx-wallpaper-backdrop')
  if (bd) bd.style.backgroundImage = 'none'
  document.documentElement.style.removeProperty('--lx-wallpaper-backdrop-opacity')
}

const showBackdrop = url => {
  const bd = document.getElementById('lx-wallpaper-backdrop')
  if (bd) bd.style.backgroundImage = url ? `url(${url})` : 'none'
  document.documentElement.style.setProperty('--lx-wallpaper-backdrop-opacity', '1')
}

// Luminous Harmonic: Wallpaper Engine 壁纸支持 —
// 视频壁纸走 #lx-wallpaper-video 层 (静音循环播放), 其余走 #lx-wallpaper-bg 静态层。
// 选择持久化在 localStorage: lx-we-current (JSON: {id, kind, title})。
// 位置/尺寸/裁剪/圆角全部由 CSS 控制 (luminous.less / App.vue), 这里只管内容与显示切换。
//
// Luminous Harmonic: 显示策略 (修复"只显示一部分且非常模糊") —
// WE 的场景/web 壁纸只有一张正方形预览图 (如 800x800), 之前用 cover 铺满宽窗口:
// 放大到 ~1900px 宽 (2.4x 上采样 → 模糊) 且竖向只显示中间 ~55% (只显示一部分)。
// 现在: 图片壁纸用项目原文件 (mediaUrl, 通常全高清) + cover;
//       场景/web 壁纸用预览图 + contain 完整清晰显示 (两侧透出流光背景)。
// 同时 WE 壁纸与自定义壁纸共用 --lx-wallpaper-alpha（"背景强度"滑块），不再按亮度自适应压暗。
export const applyWallpaperEngine = (item) => {
  const video = document.getElementById('lx-wallpaper-video')
  const bg = document.getElementById('lx-wallpaper-bg')
  if (!item || (!item.mediaUrl && !item.previewUrl)) {
    // 清除 WE 壁纸: 停视频 + 清静态层与底衬, 透明度交还给自定义壁纸的强度设置
    if (video) {
      video.pause()
      video.removeAttribute('src')
      video.style.display = 'none'
    }
    if (bg) {
      bg.style.backgroundImage = 'none'
      bg.style.backgroundSize = ''
    }
    hideBackdrop()
    window.localStorage.removeItem('lx-we-current')
    setWallpaperActive(false)
    return
  }
  window.localStorage.setItem('lx-we-current', JSON.stringify({
    id: item.id,
    kind: item.kind,
    title: item.title ?? '',
    mediaUrl: item.mediaUrl ?? '',
    previewUrl: item.previewUrl ?? '',
  }))
  // Luminous Harmonic: 与自定义壁纸互斥 — 选中 WE 壁纸时清掉自定义壁纸,
  // 否则启动恢复时自定义壁纸会覆盖 WE 壁纸 (表现同上)
  window.localStorage.removeItem('lx-wallpaper')
  setWallpaperActive(true)
  const hideVideo = () => {
    if (!video) return
    video.pause()
    video.removeAttribute('src')
    video.style.display = 'none'
  }
  if (item.kind == 'video' && item.mediaUrl) {
    // 视频壁纸: 隐藏静态层与底衬, 播放视频
    hideBackdrop()
    if (bg) {
      bg.style.backgroundImage = 'none'
      bg.style.backgroundSize = ''
    }
    if (video) {
      video.muted = true
      video.loop = true
      video.playsInline = true
      video.style.display = 'block'
      video.src = item.mediaUrl
      video.play().catch(() => {})
    }
  } else {
    hideVideo()
    if (!bg) return
    if (item.mediaUrl) {
      // 图片壁纸: 项目原始全分辨率图片, cover 满幅
      hideBackdrop()
      bg.style.backgroundImage = `url(${item.mediaUrl})`
      bg.style.backgroundSize = 'cover'
    } else {
      // 场景/web 壁纸: 方形预览图 contain 完整清晰显示,
      // 两侧透出同图 cover 放大的模糊底衬 (视觉上仍满幅, 不空旷)
      showBackdrop(item.previewUrl)
      bg.style.backgroundImage = item.previewUrl ? `url(${item.previewUrl})` : 'none'
      bg.style.backgroundSize = item.previewUrl ? 'contain' : ''
    }
  }
}

export const restoreWallpaperEngine = () => {
  let saved = null
  try { saved = JSON.parse(window.localStorage.getItem('lx-we-current') ?? 'null') } catch (_) { return }
  if (saved?.id) applyWallpaperEngine(saved)
}
