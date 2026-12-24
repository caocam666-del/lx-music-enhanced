<template>
  <canvas ref="canvas" data-detail-flow-canvas :class="[$style.canvas, { [$style.dynamic]: mode === 'dynamic' }]" aria-hidden="true" />
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { getAnalyser } from '@renderer/plugins/player'
import { parseRgbTriple } from '@renderer/utils/detailAccent'
import { getFlowFields, liftFieldColor, measureBands, smoothLevel, clamp01 } from './flowField'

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
let bass = 0
let body = 0
let disposed = false
let bins = null
let analyser = null
let observer
let visibilityObserver
let inViewport = true
let preferenceObserver
let reduced = false
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const rgb = (c, alpha = 1) => `rgba(${c.map(v => Math.round(v)).join(',')},${alpha})`
const motionDisabled = () => reduced || document.documentElement.classList.contains('disableAnimation')
const isRhythm = () => props.mode === 'rhythm' || props.mode === 'pulse'
const isDynamic = () => props.mode === 'dynamic'
const canAnimate = () => props.playing && props.mode !== 'static' && !document.hidden && inViewport && !motionDisabled()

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
  const immediate = props.mode === 'static' || motionDisabled() || !props.playing
  const progress = immediate ? 1 : Math.min(1, (now - colorChangedAt) / 1200)
  const t = progress * progress * (3 - 2 * progress)
  colors = targetColors.map((c, i) => mix(fromColors[i], c, t))
  const fieldColors = colors.map(c => liftFieldColor(c, isDynamic() ? 145 : 74))
  // Keep the actual cover hues in a luminous field rather than stacking four
  // translucent dark gradients over near-black. Local highlights move through
  // the field; the whole canvas never flashes to a different exposure.
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  // 静止态基底：律动模式 0.07（最暗，给鼓点留最大提亮空间）；
  // 动态流光没有鼓点增量，继续提亮：基底 0.34、色斑 ×3.4、暗封面提亮上限 145、
  // 中部高光与封面纹理同步提高；仍明显低于节奏律动的鼓点峰值（alpha 0.79 + 近白高光 + screen 闪光）。
  // 静态色场保持原值 0.11 不变。
  ctx.fillStyle = rgb(mix([8, 11, 18], fieldColors[0], isRhythm() ? 0.07 : isDynamic() ? 0.34 : 0.11))
  ctx.fillRect(0, 0, w, h)
  const fields = getFlowFields(phase, bass, energy)
  // 非律动模式没有音频增量：动态流光色斑 ×3.4（静态色场保持 ×1.25）
  const fieldGain = isRhythm() ? 1 : isDynamic() ? 3.4 : 1.25
  fields.forEach(({ x, y, radius, alpha, highlight }, i) => {
    const color = fieldColors[i % fieldColors.length]
    const field = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, Math.max(w, h) * radius)
    const a = Math.min(0.95, alpha * fieldGain)
    // 鼓点时色斑中心推向近白，形成明确"光斑"而非均匀色块
    field.addColorStop(0, rgb(mix(color, [255, 255, 255], highlight), a))
    field.addColorStop(0.2, rgb(mix(color, [240, 245, 255], highlight * 0.6), a * 0.9))
    field.addColorStop(0.55, rgb(color, a * 0.5))
    field.addColorStop(1, rgb(color, 0))
    ctx.fillStyle = field
    ctx.fillRect(0, 0, w, h)
  })
  // 鼓点闪光：只在强拍出现；降低 screen 叠加强度（0.4→0.22）压低曝光，
  // 但门限略降（0.34→0.28）让鼓点更容易触发，跳动更明显
  const flash = clamp01((bass - 0.28) / 0.72)
  if (flash > 0.01) {
    ctx.globalCompositeOperation = 'screen'
    const fx = (0.5 + Math.sin(phase * 0.21) * 0.12) * w
    const fy = (0.48 + Math.cos(phase * 0.17) * 0.1) * h
    const glow = ctx.createRadialGradient(fx, fy, 0, fx, fy, Math.max(w, h) * (0.28 + flash * 0.44))
    glow.addColorStop(0, rgb(mix(colors[0], [255, 250, 242], 0.5), flash * 0.22))
    glow.addColorStop(1, rgb(colors[0], 0))
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
  }
  // 中部高光：动态流光基底 0.19（静态底 0.02），主要靠 body/energy 驱动，鼓点更突出、整体更暗
  const lightX = (0.5 + Math.sin(phase * 0.29) * 0.30) * w
  const lightY = (0.45 + Math.cos(phase * 0.23) * 0.27) * h
  const light = ctx.createRadialGradient(lightX, lightY, 0, lightX, lightY, Math.max(w, h) * (0.3 + body * 0.26 + energy * 0.12))
  light.addColorStop(0, rgb(mix(colors[1], [255, 250, 255], 0.34 + energy * 0.26), Math.min(0.36, (isDynamic() ? 0.19 : 0.02) + body * 0.30 + energy * 0.22)))
  light.addColorStop(1, rgb(colors[1], 0))
  ctx.globalCompositeOperation = 'screen'
  ctx.fillStyle = light
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  const textureMix = immediate ? 1 : Math.min(1, (now - textureChangedAt) / 1200)
  const paintTexture = (source, alpha) => {
    if (!source || alpha <= 0) return
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    // 封面纹理叠加：静态/律动 0.16，动态流光 0.28
    // soft-light 会把封面亮度叠回背景，压低它是主要的"曝光"来源之一。
    ctx.globalAlpha = alpha * (isDynamic() ? 0.28 : 0.16)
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
  edge.addColorStop(1, 'rgba(8,10,18,0.12)')
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, w, h)
}
const tick = (now) => {
  raf = 0
  if (disposed || document.hidden || !inViewport) { lastTime = 0; return }
  const moving = canAnimate()
  const disabled = props.mode === 'static' || motionDisabled()
  // Measure elapsed time between rendered frames (not every 60/144Hz callback).
  // This keeps attack/release identical on different refresh-rate displays.
  if (now - lastDraw >= 1000 / 30 - 1) {
    const dt = lastTime ? Math.min(0.12, (now - lastTime) / 1000) : 1 / 30
    lastTime = now
    lastDraw = now
    if (moving) phase += dt * (1.15 + energy * 0.45 + bass * 0.25)
    let levels = { bass: 0, body: 0, energy: 0 }
    if (moving && isRhythm()) {
      try {
        analyser ??= getAnalyser()
        if (analyser) {
          // 默认 smoothingTimeConstant=0.8 会把鼓点抹平；降到 0.6 保留瞬态，
          // 再由 attack/release 平滑，既有"打击感"又不闪跳。
          analyser.smoothingTimeConstant = 0.6
          if (bins?.length !== analyser.frequencyBinCount) bins = new Uint8Array(analyser.frequencyBinCount)
          analyser.getByteFrequencyData(bins)
          levels = measureBands(bins, analyser.context.sampleRate)
        }
      } catch { analyser = null }
    } else { analyser = null; bins = null }
    energy = disabled ? 0 : smoothLevel(energy, levels.energy, dt, 0.06, 0.5)
    // bass 用更快的 attack（0.045）跟随鼓点，release（0.4）仍较缓避免过度闪烁
    bass = disabled ? 0 : smoothLevel(bass, levels.bass, dt, 0.045, 0.4)
    body = disabled ? 0 : smoothLevel(body, levels.body, dt, 0.09, 0.6)
    draw(now)
  }
  const releasing = !disabled && Math.max(energy, bass, body) > 0.001
  if (moving || releasing) raf = requestAnimationFrame(tick)
  else { lastTime = 0 }
}
function invalidate() {
  if (disposed || !canvas.value || document.hidden || !inViewport) return
  const disabled = props.mode === 'static' || motionDisabled()
  if (disabled) {
    cancelAnimationFrame(raf); raf = 0
    lastTime = 0
    energy = bass = body = 0
    analyser = bins = null
    draw(performance.now())
    return
  }
  if (raf) return
  lastTime = 0
  lastDraw = 0
  if (!canAnimate() && Math.max(energy, bass, body) === 0) draw(performance.now())
  else raf = requestAnimationFrame(tick)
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
  if (document.hidden || !inViewport) {
    cancelAnimationFrame(raf); raf = 0; lastTime = 0
    analyser = bins = null
    energy = bass = body = 0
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
  if (typeof IntersectionObserver !== 'undefined') {
    visibilityObserver = new IntersectionObserver(([entry]) => {
      inViewport = entry.isIntersecting
      visibility()
    })
    visibilityObserver.observe(canvas.value)
  }
  preferenceObserver = new MutationObserver(preference)
  preferenceObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  motion.addEventListener('change', preference)
  document.addEventListener('visibilitychange', visibility)
  resize()
  updateColors()
  loadCover()
})
onBeforeUnmount(() => {
  disposed = true
  ++imageGeneration
  cancelAnimationFrame(raf)
  raf = 0
  observer?.disconnect()
  visibilityObserver?.disconnect()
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
  // 统一的整体曝光压制：律动 .76；动态流光单独提亮到 1.0（仍低于律动鼓点峰值）
  filter: brightness(.76) saturate(1.04);
}
.dynamic {
  filter: brightness(1) saturate(1.1);
}
</style>
