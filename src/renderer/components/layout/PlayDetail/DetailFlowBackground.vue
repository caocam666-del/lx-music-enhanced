<template>
  <canvas ref="canvas" :class="$style.canvas" aria-hidden="true" />
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { getAnalyser } from '@renderer/plugins/player'
import { parseRgbTriple } from '@renderer/utils/detailAccent'

const props = defineProps({
  cover: { type: String, default: '' },
  palette: { type: Array, default: () => [] },
  playing: Boolean,
  mode: { type: String, default: 'dynamic' },
})
const canvas = ref(null)
const fallback = [[74, 104, 169], [113, 78, 139], [45, 117, 132], [154, 100, 115]]
let colors = fallback.map(c => [...c])
let fromColors = colors
let targetColors = colors
let colorChangedAt = 0
let texture = null
let previousTexture = null
let textureChangedAt = 0
let image = null
let imageGeneration = 0
let raf = 0
let phase = 0
let lastTime = 0
let lastDraw = 0
let energy = 0
let bins = null
let analyser = null
let observer
let preferenceObserver
let reduced = false
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const rgb = (c, alpha = 1) => `rgba(${c.map(v => Math.round(v)).join(',')},${alpha})`
const motionDisabled = () => reduced || document.documentElement.classList.contains('disableAnimation')
const canAnimate = () => props.playing && props.mode !== 'static' && !document.hidden && !motionDisabled()

// The color field is rendered at a bounded resolution. Blurring the cover happens
// only on image load; no full-window CSS filters or per-frame image decoding.
const loadCover = () => {
  const generation = ++imageGeneration
  if (image) { image.onload = null; image.onerror = null }
  if (!props.cover) {
    previousTexture = texture
    texture = null
    textureChangedAt = performance.now()
    invalidate()
    return
  }
  image = new Image()
  image.onload = () => {
    if (generation !== imageGeneration) return
    const buffer = document.createElement('canvas')
    buffer.width = buffer.height = 128
    const context = buffer.getContext('2d')
    if (!context) return
    const side = Math.min(image.naturalWidth, image.naturalHeight)
    context.filter = 'blur(12px) saturate(1.2)'
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, -20, -20, 168, 168)
    previousTexture = texture
    texture = buffer
    textureChangedAt = performance.now()
    invalidate()
  }
  image.onerror = () => {
    if (generation !== imageGeneration) return
    previousTexture = texture
    texture = null
    textureChangedAt = performance.now()
    invalidate()
  }
  image.src = props.cover
}
const updateColors = () => {
  const next = props.palette.map(parseRgbTriple).filter(Boolean)
  fromColors = colors.map(c => [...c])
  targetColors = Array.from({ length: 4 }, (_, i) => next[i % Math.max(1, next.length)] ?? fallback[i])
  colorChangedAt = performance.now()
  invalidate()
}
const draw = (now) => {
  const el = canvas.value
  const ctx = el?.getContext('2d', { alpha: false })
  if (!ctx) return
  const { width: w, height: h } = el
  const progress = motionDisabled() ? 1 : Math.min(1, (now - colorChangedAt) / 1200)
  const t = progress * progress * (3 - 2 * progress)
  colors = targetColors.map((c, i) => mix(fromColors[i], c, t))
  // A colored base keeps dark covers vivid without globally flashing brightness.
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.fillStyle = rgb(mix([18, 22, 30], colors[0], 0.18))
  ctx.fillRect(0, 0, w, h)
  const scale = 1 + energy * 0.08
  const fields = [
    [0.20 + Math.sin(phase * 0.17) * 0.25, 0.30 + Math.cos(phase * 0.13) * 0.24, 0.86, 0.76],
    [0.80 + Math.cos(phase * 0.12) * 0.22, 0.65 + Math.sin(phase * 0.15) * 0.27, 0.82, 0.64],
    [0.55 + Math.sin(phase * 0.10 + 2) * 0.32, 0.14 + Math.cos(phase * 0.16) * 0.28, 0.72, 0.54],
    [0.30 + Math.cos(phase * 0.14 + 3) * 0.28, 0.85 + Math.sin(phase * 0.11) * 0.20, 0.65, 0.40],
  ]
  fields.forEach(([x, y, radius, alpha], i) => {
    const field = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, Math.max(w, h) * radius * scale)
    // Interpolate toward the source color instead of multiplying RGB to black.
    const color = mix([20, 24, 32], colors[i], 0.72)
    field.addColorStop(0, rgb(color, alpha))
    field.addColorStop(0.48, rgb(color, alpha * 0.58))
    field.addColorStop(1, rgb(color, 0))
    ctx.fillStyle = field
    ctx.fillRect(0, 0, w, h)
  })
  const textureMix = motionDisabled() ? 1 : Math.min(1, (now - textureChangedAt) / 1200)
  const paintTexture = (source, alpha) => {
    if (!source || alpha <= 0) return
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    ctx.globalAlpha = alpha * 0.38
    ctx.translate(w * 0.5, h * 0.5)
    ctx.rotate(phase * 0.018)
    const size = Math.hypot(w, h) * 1.22
    ctx.drawImage(source, -size / 2, -size / 2, size, size)
    ctx.restore()
  }
  paintTexture(previousTexture, 1 - textureMix)
  paintTexture(texture, textureMix)
  if (textureMix >= 1) previousTexture = null
  // Gentle edge depth, not a global dark scrim.
  const edge = ctx.createRadialGradient(w * 0.42, h * 0.36, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.65)
  edge.addColorStop(0, 'rgba(0,0,0,0)')
  edge.addColorStop(1, 'rgba(8,10,18,0.22)')
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, w, h)
}
const tick = (now) => {
  raf = 0
  const moving = canAnimate()
  if (document.hidden) { lastTime = 0; return }
  const dt = lastTime ? Math.min(0.1, (now - lastTime) / 1000) : 0
  lastTime = now
  if (moving) phase += dt
  if (now - lastDraw >= 1000 / 30 - 1) {
    lastDraw = now
    let level = 0
    if (moving && props.mode === 'rhythm') {
      analyser = getAnalyser()
      if (analyser) {
        if (bins?.length !== analyser.frequencyBinCount) bins = new Uint8Array(analyser.frequencyBinCount)
        analyser.getByteFrequencyData(bins)
        const count = Math.max(1, Math.floor(bins.length * 0.08))
        for (let i = 0; i < count; i++) level += bins[i] / (count * 255)
      }
    }
    energy += (level - energy) * (level > energy ? 0.16 : 0.06)
    draw(now)
  }
  const transitioning = now - Math.max(colorChangedAt, textureChangedAt) < 1250
  if (moving || (transitioning && !motionDisabled())) {
    raf = requestAnimationFrame(tick)
  } else { draw(now); lastTime = 0 }
}
function invalidate() {
  if (!canvas.value || document.hidden || raf) return
  lastTime = 0
  raf = requestAnimationFrame(tick)
}
const resize = () => {
  const el = canvas.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const scale = Math.min(1, 480 / Math.max(1, rect.width, rect.height))
  el.width = Math.max(1, Math.round(rect.width * scale))
  el.height = Math.max(1, Math.round(rect.height * scale))
  invalidate()
}
const visibility = () => {
  if (document.hidden) {
    cancelAnimationFrame(raf); raf = 0; lastTime = 0
  } else invalidate()
}
const preference = () => { reduced = motion.matches; invalidate() }
watch(() => props.cover, loadCover)
watch(() => props.palette, updateColors, { deep: true })
watch(() => [props.playing, props.mode], invalidate)
onMounted(() => {
  reduced = motion.matches
  observer = new ResizeObserver(resize)
  observer.observe(canvas.value)
  preferenceObserver = new MutationObserver(preference)
  preferenceObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  motion.addEventListener('change', preference)
  document.addEventListener('visibilitychange', visibility)
  resize()
  updateColors()
  loadCover()
})
onBeforeUnmount(() => {
  ++imageGeneration
  cancelAnimationFrame(raf)
  observer?.disconnect()
  preferenceObserver?.disconnect()
  motion.removeEventListener('change', preference)
  document.removeEventListener('visibilitychange', visibility)
  if (image) { image.onload = null; image.onerror = null }
  texture = previousTexture = image = bins = analyser = null
})
</script>

<style lang="less" module>
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -2;
  pointer-events: none;
}
</style>
