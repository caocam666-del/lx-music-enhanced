import { createThemeColors } from '@common/theme/utils'

export type CoverColorMode = 'off' | 'soft' | 'strong'
export type ColorTriple = [number, number, number]
export type ThemeProperties = Record<string, string>
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value))

export const parseThemeRgb = (value: string): ColorTriple | null => {
  const hex = value.trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i)
  if (hex) {
    const full = hex[1].length === 3 ? hex[1].split('').map(char => char + char).join('') : hex[1]
    return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16)) as ColorTriple
  }
  const channels = value.match(/[\d.]+/g)?.map(Number)
  if (!channels || channels.length < 3 || channels.slice(0, 3).some(channel => !Number.isFinite(channel))) return null
  return channels.slice(0, 3).map(channel => clamp(channel, 0, 255)) as ColorTriple
}
const rgb = (channels: ColorTriple) => `rgb(${channels.map(channel => Math.round(channel)).join(', ')})`
const toHsl = ([r, g, b]: ColorTriple): ColorTriple => {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b); const min = Math.min(r, g, b)
  const light = (max + min) / 2; const delta = max - min
  if (!delta) return [0, 0, light]
  let hue = max === r ? (g - b) / delta + (g < b ? 6 : 0) : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4
  hue /= 6
  return [hue, delta / (1 - Math.abs(2 * light - 1)), light]
}
const fromHsl = ([hue, saturation, light]: ColorTriple): ColorTriple => {
  const a = saturation * Math.min(light, 1 - light)
  const channel = (offset: number) => {
    const k = (offset + hue * 12) % 12
    return (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255
  }
  return [channel(0), channel(8), channel(4)]
}
export const mixCoverAccent = (base: ColorTriple, cover: ColorTriple, mode: CoverColorMode): ColorTriple => {
  const [bh, bs, bl] = toHsl(base); const [ch, cs, cl] = toHsl(cover)
  if (mode === 'off' || cs < 0.12) return [...base]
  const weight = mode === 'strong' ? 0.6 : 0.35
  // Shortest hue arc avoids muddy RGB interpolation between distant hues.
  const hueDelta = ((ch - bh + 1.5) % 1) - 0.5
  const hue = (bh + hueDelta * weight + 1) % 1
  const saturation = clamp(bs * (1 - weight) + Math.min(cs, 0.64) * weight, 0.16, Math.max(bs, 0.64))
  const light = clamp(bl * (1 - weight) + clamp(cl, Math.max(0.12, bl - 0.08), Math.min(0.84, bl + 0.08)) * weight, 0.12, 0.84)
  return fromHsl([hue, saturation, light]).map(Math.round) as ColorTriple
}
const luminance = (channels: ColorTriple) => channels.map(value => {
  const channel = value / 255
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0)
const contrast = (first: ColorTriple, second: ColorTriple) => {
  const a = luminance(first); const b = luminance(second)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

export const buildCoverProperties = (accent: ColorTriple, mode: CoverColorMode, dark: boolean): ThemeProperties => {
  // Only accent ramps: createThemeColors also builds body-ink ramps, which must
  // never replace readable theme text or custom lyric/desktop colors.
  const generated = createThemeColors(rgb(accent), undefined, dark, false) as ThemeProperties
  const properties = Object.fromEntries(Object.entries(generated).filter(([key]) => key.startsWith('--color-primary') || key === '--color-theme'))
  const ink = contrast(accent, [255, 255, 255]) >= contrast(accent, [17, 19, 24]) ? '#ffffff' : '#111318'
  properties['--color-primary-font'] = ink
  properties['--color-on-primary'] = ink
  properties['--global-cover-accent'] = rgb(accent)
  properties['--global-cover-glow'] = `rgba(${accent.join(', ')}, ${mode === 'strong' ? '0.13' : '0.07'})`
  // Root aliases are computed where declared. Rebind accent-only aliases here
  // so descendants do not inherit the already-resolved original root hue.
  Object.assign(properties, {
    '--color-nav-font': 'var(--color-primary)',
    '--color-badge-primary': 'var(--color-primary)',
    '--color-primary-background': 'var(--color-primary-light-400-alpha-700)',
    '--color-primary-background-hover': 'var(--color-primary-light-300-alpha-800)',
    '--color-primary-background-active': 'var(--color-primary-light-100-alpha-800)',
    '--color-button-font': 'var(--color-primary-alpha-100)',
    '--color-button-font-selected': 'var(--color-primary-dark-100-alpha-100)',
    '--color-button-background': 'var(--color-primary-light-400-alpha-700)',
    '--color-button-background-selected': 'var(--color-primary-alpha-600)',
    '--color-button-background-hover': 'var(--color-primary-light-300-alpha-600)',
    '--color-button-background-active': 'var(--color-primary-light-100-alpha-600)',
    '--ui-selected': 'color-mix(in srgb, var(--color-primary) 13%, var(--ui-surface))',
  })
  return properties
}

/** Exact reversible inline layer. Root theme values are never used as a mutable
 * base or rewritten. This layer is attached only to the main application pane. */
export const createCoverPropertyLayer = (style: CSSStyleDeclaration) => {
  const original = new Map<string, { value: string, priority: string }>()
  const apply = (properties: ThemeProperties) => {
    for (const [key, value] of Object.entries(properties)) {
      if (!original.has(key)) original.set(key, { value: style.getPropertyValue(key), priority: style.getPropertyPriority(key) })
      style.setProperty(key, value)
    }
  }
  const restore = () => {
    for (const [key, entry] of original) {
      if (entry.value) style.setProperty(key, entry.value, entry.priority)
      else style.removeProperty(key)
    }
    original.clear()
  }
  return { apply, restore }
}

interface CoverThemeOptions {
  target: HTMLElement
  readBase: () => { primary: string, dark: boolean }
  requestFrame: (callback: FrameRequestCallback) => number
  cancelFrame: (id: number) => void
  now: () => number
  reducedMotion: () => boolean
}
export const createCoverThemeController = (options: CoverThemeOptions) => {
  const layer = createCoverPropertyLayer(options.target.style)
  let frame = 0
  let visibleAccent: ColorTriple | null = null
  let disposed = false
  let generation = 0
  const stop = () => { if (frame) options.cancelFrame(frame); frame = 0 }
  const update = (mode: CoverColorMode, coverValue: string) => {
    stop()
    const revision = ++generation
    if (disposed) return
    const base = options.readBase()
    const primary = parseThemeRgb(base.primary)
    const cover = parseThemeRgb(coverValue)
    if (mode === 'off' || !primary || !cover) {
      layer.restore(); options.target.removeAttribute('data-cover-tint'); visibleAccent = null
      return
    }
    const target = mixCoverAccent(primary, cover, mode)
    const from = visibleAccent ?? primary
    const commit = () => {
      visibleAccent = target
      layer.apply(buildCoverProperties(target, mode, base.dark))
      options.target.setAttribute('data-cover-tint', mode)
    }
    if (options.reducedMotion()) { commit(); return }
    const start = options.now()
    const tick: FrameRequestCallback = time => {
      frame = 0
      if (disposed || revision !== generation) return
      const progress = clamp((time - start) / 220)
      const ease = 1 - (1 - progress) ** 3
      visibleAccent = from.map((value, index) => value + (target[index] - value) * ease) as ColorTriple
      // A few perceptually important values only; the full ramp is generated
      // exactly once at completion, never on a permanent animation/timer.
      layer.apply({ '--color-primary': rgb(visibleAccent), '--global-cover-accent': rgb(visibleAccent), '--color-theme': rgb(visibleAccent) })
      if (progress < 1) frame = options.requestFrame(tick)
      else commit()
    }
    frame = options.requestFrame(tick)
  }
  const dispose = () => { disposed = true; ++generation; stop(); layer.restore(); options.target.removeAttribute('data-cover-tint') }
  return { update, dispose }
}
