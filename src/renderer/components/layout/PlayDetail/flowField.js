// Deterministic field motion and audio envelopes, independent of canvas/Vue.
export const clamp01 = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))

/** 与 DetailFlowBackground 一致的背景基底色（画布底色）。 */
export const backgroundBaseColor = (paletteRgb) => {
  const first = paletteRgb?.[0]
  const lifted = first ? liftFieldColor(first) : [74, 104, 169]
  return [26, 30, 44].map((v, i) => Math.round(v * 0.45 + lifted[i] * 0.55))
}
export const liftFieldColor = color => {
  const peak = Math.max(...color)
  if (peak >= 96) return color
  // Lift dark covers without multiplying them toward black. Preserve hue ratios
  // whenever any chroma exists; a genuinely black cover gets neutral charcoal.
  return peak < 4 ? [54, 56, 62] : color.map(channel => Math.min(255, channel * 96 / peak))
}
export const smoothLevel = (current, target, dt, attack = 0.085, release = 0.48) => {
  const seconds = Math.max(0, Math.min(0.12, dt))
  const tau = target > current ? attack : release
  const value = current + (target - current) * (1 - Math.exp(-seconds / tau))
  return value < 0.001 && target === 0 ? 0 : clamp01(value)
}
export const measureBands = (bins, sampleRate = 48000) => {
  if (!bins?.length) return { bass: 0, body: 0, energy: 0 }
  const binHz = sampleRate / (bins.length * 2)
  const mean = (low, high) => {
    const start = Math.max(1, Math.floor(low / binHz))
    const end = Math.min(bins.length, Math.max(start + 1, Math.ceil(high / binHz)))
    let sum = 0
    for (let i = start; i < end; i++) sum += (bins[i] / 255) ** 2
    return end > start ? Math.sqrt(sum / (end - start)) : 0
  }
  // Noise gate excludes near-silence. Gamma lifts genuine quiet passages, not
  // a synthetic beat: zero analyser input always produces zero motion energy.
  const response = value => clamp01((value - 0.035) / 0.82) ** 0.78
  return { bass: response(mean(35, 320)), body: response(mean(320, 2600)), energy: response(mean(35, 6500)) }
}
export const getFlowFields = (phase, bass = 0, energy = 0) => {
  const fields = []
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3
    const orbit = phase * (0.22 + i * 0.019) + angle
    const direction = i % 2 ? -1 : 1
    // 律动增强：位移/半径/亮度对 bass 更敏感（原 0.09/0.18/0.15 → 0.15/0.30/0.24）
    const beat = bass * bass // 让鼓点更"跳"，同时抑制中段噪声
    fields.push({
      x: 0.5 + Math.cos(orbit) * (0.36 + beat * 0.15) + Math.sin(phase * 0.31 + angle) * 0.09,
      y: 0.5 + Math.sin(orbit * direction + angle * 0.35) * (0.33 + beat * 0.12),
      radius: 0.48 + (i % 3) * 0.075 + beat * 0.30 + energy * 0.14,
      alpha: Math.min(0.95, 0.64 + energy * 0.24),
      highlight: Math.min(0.62, 0.08 + energy * 0.26 + beat * (i % 2 ? 0.15 : 0.07)),
    })
  }
  return fields
}
