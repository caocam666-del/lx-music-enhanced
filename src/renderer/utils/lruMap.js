// Luminous Harmonic: 极简 LRU 写入工具 — 用于音源 SDK 内无上限的 Map 缓存，
// 保持热条目在尾部，超出上限时淘汰最旧条目，避免长时间听歌/浏览歌单内存只增不减。
export const setLruEntry = (map, key, value, limit = 200) => {
  map.delete(key)
  map.set(key, value)
  if (limit > 0 && map.size > limit) map.delete(map.keys().next().value)
}
