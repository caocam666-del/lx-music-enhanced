<template>
  <div :class="$style.band" aria-hidden="true" data-square-artwork-visualizer>
    <i v-for="(_, index) in 28" :key="index" ref="bars" />
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { getAnalyser } from '@renderer/plugins/player'
import { isPlay } from '@renderer/store/player/state'

defineProps({ size: { type: Number, default: 320 } })
const bars = ref([])
const levels = new Float32Array(28)
let bins = null
let frame = 0
let last = 0
let disposed = false
let observer
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
const reduced = () => motion.matches || document.documentElement.classList.contains('disableAnimation')
const stop = () => { cancelAnimationFrame(frame); frame = 0; last = 0 }
const paint = (staticMode = false) => {
  bars.value.forEach((bar, index) => {
    bar.style.transform = `scaleY(${staticMode ? 0.08 : levels[index]})`
  })
}
// 暂停后平滑衰减到 0：时间常数 0.15s，约 0.8s 完全消失，避免瞬间归零的突兀感
const DECAY_TAU = 0.15
const decay = now => {
  frame = 0
  if (disposed || document.hidden) return
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60
  last = now
  const k = 1 - Math.exp(-dt / DECAY_TAU)
  let peak = 0
  for (let i = 0; i < levels.length; i++) {
    levels[i] += (0 - levels[i]) * k
    if (levels[i] < 0.004) levels[i] = 0
    if (levels[i] > peak) peak = levels[i]
  }
  paint()
  if (peak > 0) frame = requestAnimationFrame(decay)
  else { last = 0 }
}
const tick = now => {
  frame = 0
  if (disposed || document.hidden || !isPlay.value || reduced()) return
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60
  last = now
  const analyser = getAnalyser()
  if (analyser) {
    if (!bins || bins.length !== analyser.frequencyBinCount) bins = new Uint8Array(analyser.frequencyBinCount)
    analyser.getByteFrequencyData(bins)
  }
  for (let i = 0; i < levels.length; i++) {
    const bin = Math.floor((i / levels.length) ** 1.6 * ((bins?.length ?? 1) * 0.72))
    const target = analyser && bins ? (bins[bin] / 255) ** 1.2 : 0
    const tau = target > levels[i] ? 0.055 : 0.2
    levels[i] += (target - levels[i]) * (1 - Math.exp(-dt / tau))
  }
  paint()
  frame = requestAnimationFrame(tick)
}
const sync = () => {
  stop()
  if (disposed) return
  if (document.hidden) { levels.fill(0); paint(); return }
  if (reduced()) {
    // 减少动效：播放中显示静态低柱，暂停时直接归零，不跑衰减帧
    if (isPlay.value) paint(true)
    else { levels.fill(0); paint() }
    return
  }
  // 暂停时继续跑一段衰减动画，直到完全归零才停帧
  if (!isPlay.value) {
    if (levels.some(value => value > 0)) frame = requestAnimationFrame(decay)
    else paint()
    return
  }
  frame = requestAnimationFrame(tick)
}
watch(isPlay, sync)
onMounted(() => {
  document.addEventListener('visibilitychange', sync)
  motion.addEventListener('change', sync)
  observer = new MutationObserver(sync)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  sync()
})
onBeforeUnmount(() => {
  disposed = true
  stop()
  observer?.disconnect()
  document.removeEventListener('visibilitychange', sync)
  motion.removeEventListener('change', sync)
  bins = null
})
</script>

<style lang="less" module>
.band {
  position: absolute; inset: auto 0 0; width: 100%; max-width: 100%; height: 22%; z-index: 4;
  display: flex; align-items: stretch; gap: 1.2%; padding: 0 4% 3%; box-sizing: border-box;
  overflow: hidden; pointer-events: none; color: #fff;
  mask-image: linear-gradient(to top, #000 65%, transparent);
  // 从圆形切到方形时，光带随封面形变一起浮现，而不是突然出现
  animation: square-band-in 280ms cubic-bezier(.22,.78,.25,1) backwards;
  i { flex: 1; min-width: 0; max-width: calc(100% / 28); border-radius: 4px 4px 1px 1px; transform-origin: bottom; transform: scaleY(0); background: currentColor; opacity: .92; filter: drop-shadow(0 0 3px rgb(0 0 0 / .85)) drop-shadow(0 0 6px var(--detail-accent-bright, var(--color-primary))); }
}
@keyframes square-band-in {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  .band { animation: none; }
}
:global(.disableAnimation) .band { animation: none; }
</style>
