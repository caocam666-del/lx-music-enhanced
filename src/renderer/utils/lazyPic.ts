/**
 * Virtualized rows share one bounded queue: visible covers precede overscan rows.
 * Failed lookups expire, and a consumer can reject writes after a list/page change.
 */
import musicSdk from '@renderer/utils/musicSdk'
import { toOldMusicInfo } from '@common/utils/tools'

const CACHE_LIMIT = 500
const PENDING_LIMIT = 128
const CONCURRENCY = 4
const ERROR_TTL = 30 * 1000
const SUCCESS_TTL = 30 * 60 * 1000

interface PicCacheEntry {
  url: string | null
  expires: number
}
interface PicOptions {
  priority?: number
  isCurrent?: () => boolean
}
interface PicConsumer {
  musicInfo: LX.Music.MusicInfoOnline
  meta: LX.Music.MusicInfoOnline['meta']
  isCurrent: () => boolean
}
interface PicTask {
  key: string
  priority: number
  consumers: Map<LX.Music.MusicInfoOnline, PicConsumer>
  run: () => Promise<unknown>
}

const picCache = new Map<string, PicCacheEntry>()
const pending = new Map<string, PicTask>()
const queue: PicTask[] = []
let active = 0
let scheduled = false

const cacheKey = (musicInfo: LX.Music.MusicInfoOnline) => `${musicInfo.source}_${musicInfo.id}_${musicInfo.meta.songId}`
const isCurrentConsumer = (consumer: PicConsumer, key: string) => consumer.isCurrent() &&
  consumer.musicInfo.meta === consumer.meta && cacheKey(consumer.musicInfo) === key && !consumer.meta.picUrl

const setCache = (key: string, url: string | null) => {
  picCache.delete(key)
  picCache.set(key, { url, expires: Date.now() + (url ? SUCCESS_TTL : ERROR_TTL) })
  if (picCache.size > CACHE_LIMIT) picCache.delete(picCache.keys().next().value!)
}

const pruneConsumers = (task: PicTask) => {
  for (const [item, consumer] of task.consumers) {
    if (!isCurrentConsumer(consumer, task.key)) task.consumers.delete(item)
  }
  return task.consumers.size > 0
}

const flushQueue = () => {
  scheduled = false
  // Mounted/updated hooks enqueue together before this microtask runs.
  queue.sort((a, b) => a.priority - b.priority)
  while (active < CONCURRENCY && queue.length) {
    const task = queue.shift()!
    if (!pruneConsumers(task)) {
      pending.delete(task.key)
      continue
    }
    active++
    void Promise.resolve().then(task.run).then((value: unknown) => {
      return typeof value == 'string' && /^https?:\/\//.test(value) ? value : null
    }, () => null).then(url => {
      setCache(task.key, url)
      if (!url) return
      for (const consumer of task.consumers.values()) {
        if (isCurrentConsumer(consumer, task.key)) consumer.meta.picUrl = url
      }
    }).finally(() => {
      pending.delete(task.key)
      active--
      flushQueue()
    })
  }
}

/** Keep the one-argument call compatible with existing music-list directives. */
export const loadLazyPic = (musicInfo: LX.Music.MusicInfoOnline, options: PicOptions = {}): void => {
  if (!musicInfo?.meta || musicInfo.meta.picUrl) return
  const isCurrent = options.isCurrent ?? (() => true)
  if (!isCurrent()) return
  const key = cacheKey(musicInfo)
  const cached = picCache.get(key)
  if (cached) {
    picCache.delete(key)
    if (cached.expires > Date.now()) {
      picCache.set(key, cached) // LRU: a read makes the entry most recently used.
      if (cached.url) musicInfo.meta.picUrl = cached.url
      return
    }
  }

  const sourceApi = (musicSdk as Record<string, { getPic?: (info: ReturnType<typeof toOldMusicInfo>) => Promise<unknown> }>)[musicInfo.source]
  if (!sourceApi?.getPic) return
  const priority = options.priority ?? 1
  let task = pending.get(key)
  if (!task) {
    // Drop obsolete queued work before allowing a new page to fill the queue.
    for (let i = queue.length - 1; i >= 0; i--) {
      if (pruneConsumers(queue[i])) continue
      pending.delete(queue[i].key)
      queue.splice(i, 1)
    }
    if (pending.size >= PENDING_LIMIT) {
      const victim = queue.findIndex(item => item.priority > priority)
      if (victim < 0) return
      pending.delete(queue[victim].key)
      queue.splice(victim, 1)
    }
    const oldInfo = toOldMusicInfo(musicInfo)
    task = {
      key,
      priority,
      consumers: new Map(),
      run: async() => sourceApi.getPic!(oldInfo),
    }
    pending.set(key, task)
    queue.push(task)
  }
  task.priority = Math.min(task.priority, priority)
  // Re-renders replace the subscription instead of adding promise callbacks.
  if (task.consumers.size < PENDING_LIMIT || task.consumers.has(musicInfo)) {
    task.consumers.set(musicInfo, { musicInfo, meta: musicInfo.meta, isCurrent })
  }
  if (!scheduled) {
    scheduled = true
    void Promise.resolve().then(flushQueue)
  }
}

interface LazyPicBinding {
  item?: LX.Music.MusicInfoOnline
  visible?: boolean
}

interface LazyPicElement extends HTMLElement {
  lxLazyPicItem?: LX.Music.MusicInfoOnline
  lxLazyPicAlive?: boolean
}

const bindLazyPic = (el: LazyPicElement, value: LX.Music.MusicInfoOnline | LazyPicBinding) => {
  const binding = value as LazyPicBinding
  const item = binding.item ?? (value as LX.Music.MusicInfoOnline)
  if (!item?.meta) return
  el.lxLazyPicAlive = true
  el.lxLazyPicItem = item
  loadLazyPic(item, {
    priority: binding.visible === false ? 1 : 0,
    isCurrent: () => el.lxLazyPicAlive === true && el.lxLazyPicItem === item,
  })
}

export const lazyPicDirective = {
  mounted(el: LazyPicElement, binding: { value: LX.Music.MusicInfoOnline | LazyPicBinding }) {
    bindLazyPic(el, binding.value)
  },
  updated(el: LazyPicElement, binding: { value: LX.Music.MusicInfoOnline | LazyPicBinding }) {
    bindLazyPic(el, binding.value)
  },
  unmounted(el: LazyPicElement) {
    el.lxLazyPicAlive = false
    el.lxLazyPicItem = undefined
  },
}
