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
  // 鲜艳的封面色（通常取自详情页流光背景的调色板）应主导色相，
  // 让主界面强调色与流光背景观感一致；低饱和封面仍用较小的权重，
  // 保持与主题色的协调，不会突然整屏换色。
  const vivid = cs >= 0.34
  const weight = vivid
    ? (mode === 'strong' ? 0.88 : 0.66)
    : (mode === 'strong' ? 0.6 : 0.35)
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

/** 把封面色相以极低权重混入表面色，保持明暗观感不变（近白表面允许极小亮度下沉以便色相可见）。 */
export const tintSurface = (base: ColorTriple, accent: ColorTriple, weight: number): ColorTriple => {
  const [bh, bs, bl] = toHsl(base)
  const [ah, as] = toHsl(accent)
  const hueDelta = ((ah - bh + 1.5) % 1) - 0.5
  // 权重上限 0.12：只做色相倾向，不改变明暗观感
  const w = clamp(weight, 0, 0.12)
  const hue = (bh + hueDelta * w + 1) % 1
  // 饱和度轻微靠拢，避免灰卡片突然变鲜艳
  const saturation = clamp(bs + (clamp(as, 0, 0.7) - bs) * w * 2.2, 0, 0.7)
  // 近白表面（L>0.8）几乎没有色相空间：允许 ≤2% 的亮度下沉，肉眼仍视为同一亮度，
  // 但足以让卡片出现可辨识的封面色调。深色/中灰表面亮度严格不变。
  const headroom = bl > 0.8 ? Math.min(0.02, w * 0.22) : 0
  return fromHsl([hue, saturation, bl - headroom]).map(Math.round) as ColorTriple
}

/** 半透明前景叠加到不透明底色上的结果（用于对比度兜底计算）。 */
export const blendOver = (foreground: ColorTriple, background: ColorTriple, alpha: number): ColorTriple =>
  foreground.map((value, index) => value * clamp(alpha, 0, 1) + background[index] * (1 - clamp(alpha, 0, 1))) as ColorTriple

export const contrastRatio = (first: ColorTriple, second: ColorTriple) => contrast(first, second)

/**
 * 详情页右上角按钮表面色：以详情页实际背景色为基底，无限趋近背景，
 * 但通过轻微压暗 + 封面色相微调保持可辨识色差，并保证图标对比度 >= 3。
 * @param accent 当前强调色（用于色相微调）
 * @param background 详情页背景色（流光基底色）
 */
export const windowControlSurfaceNearBackground = (accent: ColorTriple | null, background: ColorTriple | null) => {
  const white: ColorTriple = [255, 255, 255]
  const base: ColorTriple = background ?? WINDOW_CONTROL_BASE
  // 无限趋近背景：只做 8% 压暗和极轻封面色相偏移，保留可辨识色差。
  const tinted = accent ? tintSurface(base, accent, 0.06) : base
  const surface = tinted.map(v => Math.round(v * 0.92)) as ColorTriple
  // 图标色：与表面对比度 >= 3 且尽量高对比
  const whiteContrast = contrast(white, surface)
  const darkContrast = contrast([17, 19, 24], surface)
  const ink = whiteContrast >= darkContrast ? white : [17, 19, 24]
  const ratio = Math.max(whiteContrast, darkContrast)
  return {
    tinted: !!accent,
    // 透明磨砂玻璃：低不透明度让真实背景透出，颜色只做轻微倾向
    surface: `rgb(${surface.join(' ')} / .34)`,
    stroke: `rgb(${ink.join(' ')} / .12)`,
    ink: ink === white ? '#ffffff' : '#111318',
    contrast: ratio,
    deltaFromBackground: contrast(surface, base),
  }
}

const WINDOW_CONTROL_BASE: ColorTriple = [17, 23, 34]
const WINDOW_CONTROL_ALPHA = 0.68
const MIN_ICON_CONTRAST = 4.5

/**
 * 详情页右上角窗口按钮的表面色。
 *
 * 封面色只以 12% 混入深色底，保持"深色半透明玻璃"观感；如果叠加到最坏情况
 * （纯白封面）后白色图标对比度仍不足 4.5:1，则回退为纯深色并提高不透明度。
 */
export const windowControlSurface = (accent: ColorTriple | null) => {
  const white: ColorTriple = [255, 255, 255]
  const attempt = (weight: number, alpha: number) => {
    const surface = accent ? tintSurface(WINDOW_CONTROL_BASE, accent, weight) : WINDOW_CONTROL_BASE
    // 最坏情况：半透明表面叠在纯白背景上（浅色封面/浅色壁纸）
    const composited = blendOver(surface, white, alpha)
    return { surface, alpha, contrast: contrast(white, composited) }
  }
  // 没有封面色时不带任何色相
  if (!accent) {
    const plain = attempt(0, WINDOW_CONTROL_ALPHA)
    return {
      tinted: false,
      surface: `rgb(${plain.surface.join(' ')} / ${plain.alpha})`,
      stroke: 'rgb(255 255 255 / .25)',
      contrast: plain.contrast,
    }
  }
  const tinted = attempt(0.12, WINDOW_CONTROL_ALPHA)
  if (tinted.contrast >= MIN_ICON_CONTRAST) {
    return {
      tinted: true,
      surface: `rgb(${tinted.surface.join(' ')} / ${tinted.alpha})`,
      stroke: 'rgb(255 255 255 / .25)',
      contrast: tinted.contrast,
    }
  }
  // 回退：不再带色相，并加深表面，确保图标始终清晰
  const fallback = attempt(0, 0.86)
  return {
    tinted: false,
    surface: `rgb(${fallback.surface.join(' ')} / ${fallback.alpha})`,
    stroke: 'rgb(255 255 255 / .3)',
    contrast: fallback.contrast,
  }
}

export const buildCoverProperties = (accent: ColorTriple, mode: CoverColorMode, dark: boolean, surface?: ColorTriple | null): ThemeProperties => {
  // Only accent ramps: createThemeColors also builds body-ink ramps, which must
  // never replace readable theme text or custom lyric/desktop colors.
  const generated = createThemeColors(rgb(accent), undefined, dark, false) as ThemeProperties
  const properties = Object.fromEntries(Object.entries(generated).filter(([key]) => key.startsWith('--color-primary') || key === '--color-theme'))
  const ink = contrast(accent, [255, 255, 255]) >= contrast(accent, [17, 19, 24]) ? '#ffffff' : '#111318'
  properties['--color-primary-font'] = ink
  properties['--color-on-primary'] = ink
  properties['--global-cover-accent'] = rgb(accent)
  properties['--global-cover-glow'] = `rgba(${accent.join(', ')}, ${mode === 'strong' ? '0.13' : '0.07'})`
  // 卡片表面只做极轻色相偏移（亮度严格保持），否则会破坏明暗主题的层次感。
  // hover / 选中背景按 soft/strong 分级混入封面主色，确保侧栏导航与「全局封面取色」设置同步；
  // 之前两者写死 7%/13% 且末尾被无条件覆盖，导致 soft/strong 档位看不出区别。
  if (surface) {
    const weight = mode === 'strong' ? 0.09 : 0.045
    const tinted = rgb(tintSurface(surface, accent, weight))
    const elevated = rgb(tintSurface(surface, accent, weight * 1.5))
    const hoverWeight = mode === 'strong' ? 22 : 13
    const selectedWeight = mode === 'strong' ? 24 : 16
    Object.assign(properties, {
      '--ui-surface': tinted,
      '--ui-panel': `color-mix(in srgb, ${tinted} 84%, transparent)`,
      '--ui-elevated': `color-mix(in srgb, ${elevated} 96%, var(--color-font) 4%)`,
      '--ui-muted': `color-mix(in srgb, var(--color-font) 68%, ${tinted})`,
      '--ui-hover': `color-mix(in srgb, var(--color-primary) ${hoverWeight}%, color-mix(in srgb, var(--color-font) 6%, transparent))`,
      '--ui-selected': `color-mix(in srgb, var(--color-primary) ${selectedWeight}%, ${tinted})`,
    })
  }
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
  readBase: () => { primary: string, dark: boolean, surface?: string }
  requestFrame: (callback: FrameRequestCallback) => number
  cancelFrame: (id: number) => void
  now: () => number
  reducedMotion: () => boolean
  /** 自定义色源解析：传入时接管 mixCoverAccent，用于全局取色与详情页同源 */
  resolveAccent?: (base: ColorTriple, source: ColorTriple, mode: CoverColorMode) => ColorTriple
}

/**
 * 详情页 accent 已知是最终强调色时，用它作为唯一真源。
 * 只按用途微调亮度（强/柔），色相与饱和度原样保留 —— 保证主界面按钮/字体/卡片/
 * 播放栏与详情页背景/歌词高亮色相饱和度完全一致（用户反馈此前不一致）。
 */
export const accentFromDetail = (base: ColorTriple, detail: ColorTriple, mode: CoverColorMode): ColorTriple => {
  const [dh, ds, dl] = toHsl(detail)
  const [bh, bs, bl] = toHsl(base)
  // 中性色（灰度封面）没有可靠色相，回退到主题色相，避免造出色偏。
  const hue = ds < 0.08 ? bh : dh
  const saturation = ds < 0.08 ? Math.min(bs, 0.12) : clamp(ds, 0.10, 0.85)
  // 强模式更接近详情页亮度，柔模式略向主题亮度靠拢；两者色相/饱和度一致。
  const light = clamp(mode === 'strong' ? dl : dl * 0.85 + bl * 0.15, 0.2, 0.9)
  return fromHsl([hue, saturation, light]).map(Math.round) as ColorTriple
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
    const target = options.resolveAccent
      ? options.resolveAccent(primary, cover, mode)
      : mixCoverAccent(primary, cover, mode)
    const from = visibleAccent ?? primary
    const commit = () => {
      visibleAccent = target
      layer.apply(buildCoverProperties(target, mode, base.dark, parseThemeRgb(base.surface ?? '')))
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
