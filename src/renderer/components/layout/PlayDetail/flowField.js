// Deterministic field motion and audio envelopes, independent of canvas/Vue.
export const clamp01 = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))

/** 与 DetailFlowBackground 一致的背景基底色（画布底色）。 */
export const backgroundBaseColor = (paletteRgb) => {
  const first = paletteRgb?.[0]
  const lifted = first ? liftFieldColor(first) : [74, 104, 169]
  return [26, 30, 44].map((v, i) => Math.round(v * 0.45 + lifted[i] * 0.55))
}
export const liftFieldColor = (color, lift = 74) => {
  const peak = Math.max(...color)
  if (peak >= lift) return color
  // Lift dark covers without multiplying them toward black. Preserve hue ratios
  // whenever any chroma exists; a genuinely black cover gets neutral charcoal.
  // 律动/静态用 74（整体曝光更低，鼓点增量才显得突出）；
  // 动态流光没有鼓点增量，调用方传更高的 lift（见 DetailFlowBackground）保证可见度。
  return peak < 4 ? [42, 44, 50] : color.map(channel => Math.min(255, channel * lift / peak))
}
export const smoothLevel = (current, target, dt, attack = 0.05, release = 0.42) => {
  const seconds = Math.max(0, Math.min(0.12, dt))
  const tau = target > current ? attack : release
  const value = current + (target - current) * (1 - Math.exp(-seconds / tau))
  return value < 0.001 && target === 0 ? 0 : clamp01(value)
}

/**
 * 把 analyser 的频谱转成 bass/body/energy。
 *
 * 之前用 `(value - 0.035) / 0.82) ** 0.78`：普通流行乐的低频 RMS 约 0.5~0.9，
 * 映射后几乎恒为 1（饱和），鼓点与非鼓点没有差别 —— 这是"肉眼不可见"的根因。
 * 现在把有效区间放宽到 0.12~1.0 并用略陡的 gamma，让 0.3 / 0.5 / 0.95 分别
 * 落在 0.18 / 0.40 / 0.94，保留足够动态范围供 beat² 放大。
 */
export const measureBands = (bins, sampleRate = 48000) => {
  if (!bins?.length) return { bass: 0, body: 0, energy: 0 }
  const binHz = sampleRate / (bins.length * 2)
  const mean = (low, high) => {
    const start = Math.max(1, Math.floor(low / binHz))
    const end = Math.min(bins.length - 1, Math.max(start + 1, Math.ceil(high / binHz)))
    let sum = 0
    for (let i = start; i <= end; i++) sum += (bins[i] / 255) ** 2
    return Math.sqrt(sum / (end - start + 1))
  }
  const response = value => clamp01((value - 0.12) / 0.88) ** 1.1
  return {
    bass: response(mean(30, 500)),
    body: response(mean(500, 2600)),
    energy: response(mean(30, 6000)),
  }
}

/**
 * 生成 6 个流光色斑。
 *
 * 关键：静止态要"暗、小、淡"，鼓点态要"亮、大、锐"——
 * 只有拉开两端差距，律动才肉眼可见。之前半径基数 0.48 + beat*0.30、
 * alpha 0.64 起步，静止时已经接近满亮度，beat 几乎没有变化空间。
 */
export const getFlowFields = (phase, bass = 0, energy = 0) => {
  const fields = []
  const beat = clamp01(bass)
  const punch = beat * beat // 平方强化鼓点峰值、压低中段噪声
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3
    const orbit = phase * (0.22 + i * 0.019) + angle
    const direction = i % 2 ? -1 : 1
    fields.push({
      // 静止幅度 0.24/0.22，鼓点额外外扩 0.26/0.22（相对变化 >100%）
      x: 0.5 + Math.cos(orbit) * (0.24 + punch * 0.26) + Math.sin(phase * 0.31 + angle) * 0.06,
      y: 0.5 + Math.sin(orbit * direction + angle * 0.35) * (0.22 + punch * 0.22),
      // 静止半径 0.30~0.40，鼓点放大到 0.70~0.88
      radius: 0.30 + (i % 3) * 0.05 + punch * 0.42 + clamp01(energy) * 0.16,
      // 静止 alpha 0.07（原 0.14→0.11）：6 个色斑叠加后仍偏亮，再压低静态底；
      // 鼓点增量 0.56 保持，峰谷差更大 → 律动更明显且整体更暗
      alpha: Math.min(0.95, 0.07 + clamp01(energy) * 0.16 + punch * 0.56),
      // 静止几乎无高光（0.02），鼓点增量略增到 0.7，强化"跳动"
      highlight: Math.min(0.88, 0.02 + clamp01(energy) * 0.12 + punch * 0.70),
    })
  }
  return fields
}
