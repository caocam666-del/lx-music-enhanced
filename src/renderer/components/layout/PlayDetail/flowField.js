// Deterministic field motion and audio envelopes, independent of canvas/Vue.
export const clamp01 = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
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
    fields.push({
      x: 0.5 + Math.cos(orbit) * (0.36 + bass * 0.09) + Math.sin(phase * 0.31 + angle) * 0.09,
      y: 0.5 + Math.sin(orbit * direction + angle * 0.35) * (0.33 + bass * 0.07),
      radius: 0.48 + (i % 3) * 0.075 + bass * 0.18 + energy * 0.08,
      alpha: 0.68 + energy * 0.15,
      highlight: 0.10 + energy * 0.16 + bass * (i % 2 ? 0.08 : 0.03),
    })
  }
  return fields
}
