import { watch } from '@common/utils/vueTools'
import { isPlay, musicInfo, playMusicInfo } from '@renderer/store/player/state'
import { playProgress } from '@renderer/store/player/playProgress'
import {
  loadStatistics, flushStatistics, recordPlayStart, recordListeningSeconds, toListeningTrack, statisticsState,
  type ListeningTrack,
} from '@renderer/store/statistics'

/** Session policy is separate from persistence and does not use seek distance. */
export const createListeningSession = (track: ListeningTrack) => ({ track, seconds: 0, qualified: false })
export const listeningThreshold = (duration: number): number => Number.isFinite(duration) && duration > 0 ? Math.min(30, duration / 2) : 30
export const advanceListeningSession = (session: ReturnType<typeof createListeningSession>, seconds: number, duration: number): boolean => {
  if (!Number.isFinite(seconds) || seconds <= 0) return false
  session.seconds += seconds
  if (session.qualified || session.seconds < listeningThreshold(duration)) return false
  session.qualified = true
  return true
}

let activeStop: (() => void) | undefined
/** Call once AFTER player/global event initialization; returned stop flushes and
 * removes listeners. Background playback intentionally continues to count.
 */
export const startStatisticsTracking = (): (() => void) => {
  if (activeStop) return activeStop
  loadStatistics()
  let session: ReturnType<typeof createListeningSession> | null = null
  let timer: ReturnType<typeof setInterval> | undefined
  let lastTick: number | null = null
  let stopped = false
  let awaitingPlaying = false
  const snapshot = () => toListeningTrack(playMusicInfo.musicInfo) ?? toListeningTrack({ ...musicInfo, source: 'unknown' })
  const settle = () => {
    const now = performance.now()
    if (session && lastTick !== null) {
      const seconds = Math.max(0, (now - lastTick) / 1000)
      if (seconds > 0) {
        const at = Date.now()
        recordListeningSeconds(session.track, seconds, at)
        if (advanceListeningSession(session, seconds, playProgress.maxPlayTime)) recordPlayStart(session.track, at)
      }
    }
    lastTick = timer && !stopped ? now : null
  }
  const stopTimer = () => {
    clearInterval(timer)
    timer = undefined
    lastTick = null
  }
  const sync = () => {
    if (stopped) return
    settle()
    const track = snapshot()
    if (!track || track.id !== session?.track.id || track.source !== session?.track.source) {
      session = track ? createListeningSession(track) : null
    }
    if (!isPlay.value || !session || awaitingPlaying) { stopTimer(); return }
    if (!timer) {
      lastTick = performance.now()
      timer = setInterval(settle, 5000)
    }
  }
  const finishSession = () => {
    settle()
    stopTimer()
    session = null
    awaitingPlaying = true
    flushStatistics()
  }
  const playing = () => {
    awaitingPlaying = false
    sync()
  }
  // Ended (including repeat-one) starts a new session. Position resets/seeks do
  // not, so seeking back and forth cannot manufacture qualified play counts.
  window.app_event.on('playerEnded', finishSession)
  window.app_event.on('playerLoadstart', finishSession)
  window.app_event.on('playerPlaying', playing)
  const stopWatch = watch([() => playMusicInfo.musicInfo, () => musicInfo.id, isPlay], sync, { flush: 'sync', immediate: true })
  const stopResetWatch = watch(() => statisticsState.total, () => {
    // Clearing history starts a fresh session; do not resurrect the pre-clear
    // five-second timer tail or leave a qualified old session deduplicated.
    const track = snapshot()
    session = track ? createListeningSession(track) : null
    lastTick = timer ? performance.now() : null
  }, { flush: 'sync' })
  const save = () => { settle(); flushStatistics() }
  document.addEventListener('visibilitychange', save)
  window.addEventListener('pagehide', save)
  window.addEventListener('beforeunload', save)
  activeStop = () => {
    if (stopped) return
    settle()
    stopped = true
    stopTimer()
    stopWatch()
    stopResetWatch()
    window.app_event.off('playerEnded', finishSession)
    window.app_event.off('playerLoadstart', finishSession)
    window.app_event.off('playerPlaying', playing)
    document.removeEventListener('visibilitychange', save)
    window.removeEventListener('pagehide', save)
    window.removeEventListener('beforeunload', save)
    flushStatistics()
    activeStop = undefined
  }
  return activeStop
}
