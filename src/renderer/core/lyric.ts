import Lyric from '@common/utils/lyric-font-player'
import { getAnalyser, getCurrentTime as getPlayerCurrentTime, isAudioActivelyPlaying } from '@renderer/plugins/player'
import { lyric, setLines, setOffset, setTempOffset, setText } from '@renderer/store/player/lyric'
import { coverAccent, coverPalette, isPlay, musicInfo } from '@renderer/store/player/state'
import { setStatusText } from '@renderer/store/player/action'
import { playProgress } from '@renderer/store/player/playProgress'
import { markRawList, watch, onBeforeUnmount } from '@common/utils/vueTools'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { onNewDesktopLyricProcess } from '@renderer/utils/ipc'
import { pause as pausePlayer, play as playPlayer, playNext, playPrev, togglePlay } from '@renderer/core/player'
import { getCoverPalette } from '@renderer/utils/coverPalette'
import { resolveCoverColors } from '@renderer/utils/coverAccentCache'
import { computeDetailAccent, computeControlColor, DETAIL_FONT_BRIGHT, DETAIL_LYRIC_SHADOW } from '@renderer/utils/detailAccent'

const getCurrentTime = () => {
  return getPlayerCurrentTime() * 1000
}

/**
 * Luminous Harmonic: 歌词窗（灵动岛/歌词条）的进度单位统一为「毫秒」。
 *
 * 踩过的坑：`played_time` 来自 getCurrentTime()（毫秒），而 playProgress.maxPlayTime
 * 是「秒」—— 两者混发会让歌词窗 progress.max 变成 100 而不是 100000，
 * 比例算成 1、时间标签显示 0:00（用户反馈「进度条是无效的」）。
 */
const getMaxTimeMs = () => (playProgress.maxPlayTime || 0) * 1000

// Luminous Harmonic: 歌词窗/灵动岛要和详情页「取同一套色」，所以把详情页那套
// 强调色（--detail-accent-bright）与中性文字色（--detail-font-bright）一并推过去。
/**
 * 主题模式的强调色。
 *
 * 为什么不能直接把 `var(--color-primary)` 交给歌词窗：
 * 主题主色是给**浅色界面**设计的（例如流光浅界的主色是深蓝 rgb(0,74,198)），
 * 而灵动岛是一张**深色卡片**（基底 #15161a）。深蓝压在近黑底上几乎看不清，
 * 于是表现为"只有暗夜拾光这类深色主题才正常，其他主题全糊"。
 *
 * 这里在主窗里把主色解析成具体 RGB，再按「与卡片底至少 3:1」提亮，
 * 既保留主题色相，又保证任何主题下都清晰。
 */
const ISLAND_CARD_BG = 'rgb(58, 55, 64)'
const getThemeIslandAccent = () => {
  let primary = ''
  try {
    primary = getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()
  } catch (_) { /* ignore */ }
  if (!primary) primary = 'rgb(7, 197, 86)'
  return computeControlColor({ accent: primary, cardBackground: ISLAND_CARD_BG, minRatio: 3 })
}

const getDetailColors = () => {
  // 取色来源：detail = 跟详情页（封面取色）/ theme = 跟主题色
  const useTheme = appSetting['desktopLyric.island.colorSource'] == 'theme'
  const accent = useTheme
    ? { accentBright: getThemeIslandAccent() }
    : computeDetailAccent({
      coverAccent: coverAccent.value,
      backgroundMode: appSetting['playDetail.backgroundMode'],
      uiAccent: appSetting['playDetail.uiAccent'],
    })
  const useDetailText = !useTheme && appSetting['playDetail.backgroundMode'] != 'theme'
  return {
    accent: accent.accentBright,
    // 中性文字色 / 歌词阴影仅在「封面取色」模式下有确定的近白色；
    // 主题色/主题背景模式交给歌词窗的 CSS 变量回退（--lyric-text）
    font_bright: useDetailText ? DETAIL_FONT_BRIGHT : undefined,
    lyric_shadow: useDetailText ? DETAIL_LYRIC_SHADOW : undefined,
  }
}

// 歌词窗只用得到「文本 + 起始时间」，推送精简行表即可（点歌词跳转需要 time）
const getLyricLines = () => lyric.lines.map(line => ({
  text: line.text ?? '',
  time: line.time ?? 0,
}))

let lrc: Lyric
let desktopLyricPort: Electron.IpcRendererEvent['ports'][0] | null = null
const analyserTools: {
  dataArray: Uint8Array
  bufferLength: number
  analyser: AnalyserNode | null
  sendDataArray: () => void
} = {
  dataArray: new Uint8Array(),
  bufferLength: 0,
  analyser: null,
  sendDataArray() {
    if (this.analyser == null) {
      this.analyser = getAnalyser()
      // console.log(this.analyser)
      if (!this.analyser) return
      this.bufferLength = this.analyser.frequencyBinCount
    }
    const dataArray = new Uint8Array(this.bufferLength)
    this.analyser.getByteFrequencyData(dataArray)
    sendDesktopLyricInfo({
      action: 'send_analyser_data_array',
      data: dataArray,
    }, [dataArray.buffer])
  },
}

export const sendDesktopLyricInfo = (info: LX.DesktopLyric.LyricActions, transferList?: Transferable[]) => {
  if (desktopLyricPort == null) return
  if (transferList) desktopLyricPort.postMessage(info, transferList)
  else desktopLyricPort.postMessage(info)
}
const handleDesktopLyricMessage = (action: LX.DesktopLyric.WinMainActions) => {
  if (typeof action != 'string' && action.action == 'player_action') {
    switch (action.data.action) {
      case 'play':
        playPlayer()
        break
      case 'pause':
        pausePlayer()
        break
      case 'prev':
        void playPrev()
        break
      case 'next':
        void playNext()
        break
      case 'toggle':
        togglePlay()
        break
      // Luminous Harmonic: 歌词窗（灵动岛/歌词条）拖动进度条 / 点歌词行 → 跳转播放位置。
      //
      // 单位换算（踩过的坑）：歌词窗发来的是「毫秒」（与 played_time/max_time 一致），
      // 而 window.app_event.setProgress 的第一个参数是「秒」（会直接写给
      // audio.currentTime，见 usePlayProgress.setProgress → setCurrentTime）。
      // 传毫秒会让位置被放大 1000 倍而被播放器拒绝（点击无声无息）。
      // Luminous Harmonic: 歌词窗（灵动岛/歌词条）拖动进度条 / 点歌词行 → 跳转播放位置。
      //
      // 载荷形状（踩过的坑）：歌词窗 sendPlayerAction 发出的结构是
      //   { action: 'player_action', data: { action: 'seek', data: <毫秒> } }
      // 但在这一层 action.data 已经是内层对象 { action:'seek', data:<毫秒> }，
      // 所以取目标位置要读 action.data.data。此前误读成 action.data（对象），
      // Number(对象) = NaN → 直接 break，seek 永远静默失败（"怎么点都跳回原地"）。
      //
      // 单位换算：歌词窗发的是「毫秒」（与 played_time/max_time 一致），
      // 而 window.app_event.setProgress 的第一个参数是「秒」（见 usePlayProgress
      // .setProgress → setCurrentTime 直接写给 audio.currentTime）。
      case 'seek': {
        const inner = action.data as { action?: string, data?: unknown } | undefined
        const rawMs = Number(inner?.data)
        if (!Number.isFinite(rawMs)) break
        const maxSec = playProgress.maxPlayTime
        const targetSec = Math.max(0, maxSec > 0 ? Math.min(rawMs / 1000, maxSec) : rawMs / 1000)
        window.app_event.setProgress(targetSec)
        break
      }
    }
    return
  }
  switch (action) {
    case 'get_info':
      sendDesktopLyricInfo({
        action: 'set_info',
        data: {
          id: musicInfo.id,
          singer: musicInfo.singer,
          name: musicInfo.name,
          album: musicInfo.album,
          lrc: musicInfo.lrc,
          tlrc: musicInfo.tlrc,
          rlrc: musicInfo.rlrc,
          lxlrc: musicInfo.lxlrc,
          pic: musicInfo.pic,
          isPlay: isPlay.value,
          line: lyric.line,
          played_time: getCurrentTime(),
          // Luminous Harmonic: 灵动岛进度条需要总时长；取色与可跳转歌词行表一并推过去
          max_time: getMaxTimeMs(),
          ...getDetailColors(),
          lines: getLyricLines(),
        },
      })
      break
    case 'get_status':
      sendDesktopLyricInfo({
        action: 'set_status',
        data: {
          isPlay: isPlay.value,
          line: lyric.line,
          played_time: getCurrentTime(),
          max_time: getMaxTimeMs(),
        },
      })
      break
    case 'get_analyser_data_array':
      analyserTools.sendDataArray()
      break
    default:
      break
  }
}
export const init = () => {
  lrc = new Lyric({
    shadowContent: false,
    // Luminous Harmonic: 歌词高亮模式 (用户可在设置切换: 逐字/逐行)
    mode: appSetting['playDetail.style.lrcFontMode'] === false ? 'line' : 'font',
    onPlay(line, text) {
      setText(text, Math.max(line, 0))
      setStatusText(text)
      window.app_event.lyricLinePlay(text, line)
      // console.log(line, text)
    },
    onSetLyric(lines, offset) { // listening lyrics seting event
      // console.log(lines) // lines is array of all lyric text
      setLines(markRawList([...lines]))
      setText(lines[0] ?? '', 0)
      setOffset(offset) // 歌词延迟
      setTempOffset(0) // 重置临时延迟
    },
    onUpdateLyric(lines) {
      setLines(markRawList([...lines]))
      setText(lines[0] ?? '', 0)
    },
    rate: appSetting['player.playbackRate'],
    // offset: 80,
  })

  onNewDesktopLyricProcess(({ event }) => {
    console.log('onNewDesktopLyricProcess')
    const [port] = event.ports
    desktopLyricPort = port

    port.onmessage = ({ data }) => {
      handleDesktopLyricMessage(data.action)
      // The event data can be any serializable object (and the event could even
      // carry other MessagePorts with it!)
      // const result = doWork(event.data)
      // port.postMessage(result)
    }

    port.onmessageerror = (event) => {
      console.log('onmessageerror', event)
    }
  })

  // 封面通常在播放开始后异步获取，更新后同步到歌词窗口。
  // 同时重算封面取色（否则取色仍停留在上一首/默认色）。
  window.app_event.on('picUpdated', () => {
    sendInfo()
    void refreshCoverColors()
  })

  // Resolve colors after the stylesheet is applied, including system appearance
  // changes and edits to the currently selected theme (whose id does not change).
  const handleThemeApplied = () => { sendInfo() }
  window.addEventListener('lx-theme-applied', handleThemeApplied)
  onBeforeUnmount(() => { window.removeEventListener('lx-theme-applied', handleThemeApplied) })
  watch(() => [appSetting['desktopLyric.island.colorSource'], appSetting['playDetail.backgroundMode'], appSetting['playDetail.uiAccent']], () => {
    sendInfo()
  }, { flush: 'post' })
}

export const setLyricOffset = (offset: number) => {
  const tempOffset = offset - lyric.offset
  setTempOffset(tempOffset)
  lrc.setOffset(tempOffset)
  sendDesktopLyricInfo({
    action: 'set_offset',
    data: tempOffset,
  })

  if (isPlay.value) {
    setTimeout(() => {
      const time = getCurrentTime()
      sendDesktopLyricInfo({
        action: 'set_play',
        data: time,
      })
      lrc.play(time)
    })
  }
}

export const setPlaybackRate = (rate: number) => {
  lrc.setPlaybackRate(rate)

  if (isPlay.value) {
    setTimeout(() => {
      const time = getCurrentTime()
      lrc.play(time)
    })
  }
}

export const setLyric = () => {
  if (!musicInfo.id) return
  if (musicInfo.lrc) {
    const extendedLyrics = []
    if (appSetting['player.isShowLyricRoma'] && musicInfo.rlrc) extendedLyrics.push(musicInfo.rlrc)
    if (appSetting['player.isShowLyricTranslation'] && musicInfo.tlrc) extendedLyrics.push(musicInfo.tlrc)
    if (appSetting['player.isSwapLyricTranslationAndRoma']) extendedLyrics.reverse()

    lrc.setLyric(
      appSetting['player.isPlayLxlrc'] && musicInfo.lxlrc ? musicInfo.lxlrc : musicInfo.lrc,
      extendedLyrics,
    )
    sendDesktopLyricInfo({
      action: 'set_lyric',
      data: {
        lrc: musicInfo.lrc,
        tlrc: musicInfo.tlrc,
        rlrc: musicInfo.rlrc,
        lxlrc: musicInfo.lxlrc,
      },
    })
  }

  // Luminous Harmonic: 换词后同步播放位置. 严格钳制 —
  // 换曲加载窗口内 audio.currentTime 可能是①新音源已切换(0, 正确) 或
  // ②仍是旧元素残留的旧歌时长(≈旧时长). 后者会把新歌词直接定位到末尾 (乱跳根因).
  syncPlayPosition(false)
}

/**
 * 按音频元素实时位置同步歌词.
 * @param trusted 时间是否可信. 播放器事件 (loadeddata/canplay/playing) 触发时为 true —
 *   此刻新音源已就绪, currentTime 必然属于当前歌曲 (含尾奏区间, 尾奏时 time 会大于
 *   最后一行歌词时间, 属正常, 不能归零);
 *   换词 (setLyric) 触发时为 false — 此刻可能仍未切换到新音源, currentTime 可能是
 *   上一首的残留时长, 需严格判别后才归零, 否则新歌词会被直接定位到末行.
 */
export const syncPlayPosition = (trusted = false) => {
  if (!isPlay.value && !isAudioActivelyPlaying()) return
  setTimeout(() => {
    // 注意: 本地 getCurrentTime() 已返回毫秒 (内部 getPlayerCurrentTime()*1000), 不能再乘
    let time = getCurrentTime()
    if (time < 0) time = 0
    if (!trusted) {
      const lines = lrc.linePlayer?.lines
      const lyricDuration = lines?.length ? lines[lines.length - 1].time : Infinity
      const oldMax = (playProgress.maxPlayTime || 0) * 1000
      // 不可信来源的残留判别: 歌词未就绪 / 超出最后一行 / 落在旧歌末尾 3s 内 → 从 0 开始
      if (!lines?.length || !isFinite(lyricDuration) || time > lyricDuration || (oldMax > 0 && time > oldMax - 3000)) time = 0
    }
    // Luminous Harmonic: 一并带上总时长 —— 歌词窗的进度条依赖它算比例；
    // 原先只发位置，导致歌词窗 maxPlayTime 恒为 0（进度条无效、时间标签恒 0:00）
    sendDesktopLyricInfo({
      action: 'set_play',
      data: { time, max_time: getMaxTimeMs() },
    })
    lrc.play(time)
  })
}

/**
 * 歌词高亮模式切换（true=逐字, false=逐行）。
 * 立即重建歌词引擎（不重新拉取歌词），并同步当前播放位置，保证切换后立即生效、
 * 切歌/跳转后逐字高亮不失效。同时同步桌面歌词窗口的逐字/逐行模式与设置。
 */
export const setLyricMode = (mode: boolean) => {
  // Luminous Harmonic: 高亮模式切换 — Lyric.setMode 内部已重建行字体并同步当前播放位置,
  // 不再外层重复 play (原实现 setTimeout 后再 lrc.play(time) 与 setMode 内建重建叠加,
  // 导致任务栏歌词引擎状态错乱 → 切换后停止播放, 必须调整进度才刷新)
  lrc.setMode(mode ? 'font' : 'line')
  // 桌面歌词窗口同步逐字/逐行
  sendDesktopLyricInfo({ action: 'set_lyric_mode', data: mode })
  void updateSetting({ 'desktopLyric.style.isZoomActiveLrc': mode })
}

export const setDisabledAutoPause = (disabledAutoPause: boolean) => {
  lrc.setDisabledAutoPause(disabledAutoPause)
}

let sources = new Map<string, boolean>()
let prevDisabled = false
export const setDisableAutoPauseBySource = (disabled: boolean, source: string) => {
  sources.set(source, disabled)
  const currentDisabled = Array.from(sources.values()).some(e => e)
  if (prevDisabled == currentDisabled) return
  prevDisabled = currentDisabled
  setDisabledAutoPause(currentDisabled)
}


export const play = (time?: number) => {
  // if (!musicInfo.lrc) return
  // 歌词引擎内部按毫秒（lines[].time 为毫秒）；传入的 time 为秒，需转毫秒，
  // 否则 seek 后 _findCurLineNum 用秒比较毫秒永远命中第一行（歌词从第一个字开始）
  // Luminous Harmonic: 未显式传时间时优先取播放元素「实时」时间 —
  // 此前优先用 playProgress.nowPlayTime（store 残留值）, 播放完自动切歌时它是
  // 旧歌最后一次 timeupdate 的末尾时间, 新歌词会先跳到末尾再跳回开头 (乱跳)。
  // 播放元素的 currentTime 在任何切歌路径下都是准确的当前播放位置。
  const currentTimeMs = (time ?? getPlayerCurrentTime()) * 1000
  lrc.play(currentTimeMs)
  // Luminous Harmonic: 带上总时长，否则歌词窗进度条的比例无处可算
  sendDesktopLyricInfo({
    action: 'set_play',
    data: { time: currentTimeMs, max_time: getMaxTimeMs() },
  })
}

export const pause = () => {
  lrc.pause()
  sendDesktopLyricInfo({ action: 'set_pause' })
}

export const stop = () => {
  lrc.setLyric('')
  sendDesktopLyricInfo({ action: 'set_stop' })
  // Clear the rendered lyric state together with the lyric engine so an open
  // detail page cannot keep displaying the previous song after a song switch.
  setLines([])
  setText('', 0)
}

export const sendInfo = () => {
  sendDesktopLyricInfo({
    action: 'set_info',
    data: {
      id: musicInfo.id,
      singer: musicInfo.singer,
      name: musicInfo.name,
      album: musicInfo.album,
      lrc: musicInfo.lrc,
      tlrc: musicInfo.tlrc,
      rlrc: musicInfo.rlrc,
      lxlrc: musicInfo.lxlrc,
      pic: musicInfo.pic,
      isPlay: isPlay.value,
      line: lyric.line,
      played_time: getCurrentTime(),
      // Luminous Harmonic: 这条路径原先漏了总时长，导致歌词窗进度条不动、时间标签恒 0:00
      max_time: getMaxTimeMs(),
      ...getDetailColors(),
      lines: getLyricLines(),
    },
  })
}

/**
 * Luminous Harmonic: 封面取色兜底。
 *
 * coverAccent/coverPalette 原本只在「播放详情页」加载封面时被写入 —— 用户不打开
 * 详情页时它永远是初始默认蓝，导致桌面歌词/灵动岛的取色与详情页不一致。
 *
 * 这里在换歌 / pic 变化时自己算一次，复用同一套 k-means 算法与同一缓存键，
 * 结果与详情页一致；取到新颜色后立即推给歌词窗。
 */
const coverColorsCache = new Map()
let coverRequestVersion = 0
export const refreshCoverColors = async() => {
  const version = ++coverRequestVersion
  const url = musicInfo.pic
  const resetColors = () => {
    coverAccent.value = '102, 126, 255'
    coverPalette.value = []
    sendInfo()
  }
  if (!url) { resetColors(); return }
  const result = await resolveCoverColors({
    url,
    cache: coverColorsCache,
    loadImage: async(coverUrl: string) => new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new window.Image()
      image.onload = () => { resolve(image) }
      image.onerror = () => { reject(new Error('cover load failed')) }
      image.src = coverUrl
    }),
    extractPalette: (image: HTMLImageElement, key: string) => getCoverPalette(image, key),
  })
  if (version !== coverRequestVersion || url !== musicInfo.pic) return
  if (!result) { resetColors(); return }
  // Different covers can share a dominant color but have different palettes.
  if (coverAccent.value === result.accent && coverPalette.value.join('|') === result.palette.join('|')) return
  coverAccent.value = result.accent
  coverPalette.value = result.palette
  // 取色完成后把新颜色推给歌词窗
  sendInfo()
}
