// 验证封面取色：灰白封面不被小面积杂色带偏，彩色封面取主色，全灰封面中性
const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('typescript')

// 用 ts 转译 ESM → CJS（coverPalette.js 顶部只有 export，无 import）
const paletteSrc = fs.readFileSync('src/renderer/utils/coverPalette.js', 'utf8')
const paletteMod = { exports: {} }
new Function('exports', ts.transpileModule(paletteSrc, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(paletteMod.exports)
const { selectAccent } = paletteMod.exports

// 用动态 import 加载 detailAccent.js（ESM）
const detailSrc = fs.readFileSync('src/renderer/utils/detailAccent.js', 'utf8')
const detailMod = { exports: {} }
new Function('exports', ts.transpileModule(detailSrc, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(detailMod.exports)
const { computeDetailAccent, parseRgbTriple, pickFlowAccent } = detailMod.exports

const cluster = (l, a, b, rgb, weight) => ({ lab: [l, a, b], rgb, weight })
const chroma = rgb => {
  // 粗略判断色相：RGB 最大最小通道差
  return Math.max(...rgb) - Math.min(...rgb)
}

;(async () => {
  // 场景 A：灰白黑封面 + 10% 紫色噪点 —— 不应取紫色
  const grayCover = [
    cluster(90, 0, 0, [230, 230, 230], 0.6),   // 大面积近白（主色）
    cluster(30, 0, 0, [40, 40, 40], 0.3),      // 大面积近黑
    cluster(55, -20, -40, [90, 70, 140], 0.1), // 10% 紫色噪点
  ]
  const a = selectAccent(grayCover)
  console.log('A 灰白+紫噪点 accent =', a.rgb, 'neutral =', a.neutral)
  assert.equal(a.neutral, true, '灰白封面应判定为中性，不让 10% 紫色胜出')
  assert.ok(chroma(a.rgb) < 40, '不应取紫色（RGB 通道差应很小）')
  assert.ok(Math.abs(a.rgb[0] - a.rgb[2]) < 30, '中性色 R/B 应接近，不带明显紫偏')

  // 场景 B：明确彩色封面（蓝色大面积）→ 取蓝色
  const blueCover = [
    cluster(50, 10, -60, [60, 120, 220], 0.7),
    cluster(70, 0, 0, [200, 200, 200], 0.3),
  ]
  const b = selectAccent(blueCover)
  console.log('B 蓝色封面 accent =', b.rgb, 'neutral =', b.neutral)
  assert.equal(b.neutral, false, '彩色封面应取彩度色')
  assert.ok(b.rgb[2] > b.rgb[0] && b.rgb[2] > b.rgb[1], '应取蓝色（B 通道最高）')

  // 场景 C：全灰封面 → 中性，不报错
  const allGray = [
    cluster(80, 0, 0, [200, 200, 200], 0.7),
    cluster(40, 0, 0, [80, 80, 80], 0.3),
  ]
  const c = selectAccent(allGray)
  console.log('C 全灰封面 accent =', c.rgb, 'neutral =', c.neutral)
  assert.equal(c.neutral, true)
  assert.ok(chroma(c.rgb) < 40)

  // 场景 D：空簇兜底
  const d = selectAccent([])
  assert.ok(Array.isArray(d.rgb) && d.rgb.length === 3)

  // 场景 E：中性 accent 经 computeDetailAccent 后仍协调（可读亮度、不过饱和）
  const accentStr = `${a.rgb.join(', ')}`
  const detail = computeDetailAccent({ coverAccent: accentStr, backgroundMode: 'cover', uiAccent: 'cover' })
  const outRgb = parseRgbTriple(detail.accentBright)
  console.log('E 可读 accent =', outRgb)
  assert.ok(outRgb, '应产出可读强调色')
  const outLum = (outRgb[0] * 299 + outRgb[1] * 587 + outRgb[2] * 114) / 1000
  assert.ok(outLum > 120 && outLum < 250, '可读强调色应落在中高亮度区')
  assert.ok(chroma(outRgb) < 60, '灰封面的可读色不应变成高饱和杂色')

  // 场景 F：强调色与「流光背景调色板」同源 —— 鲜艳、色相接近、详情页与播放栏一致
  const palette = ['60, 120, 220', '30, 60, 120', '120, 90, 160', '40, 40, 48']
  const picked = pickFlowAccent(palette)
  console.log('F 从调色板选出的强调色 =', picked)
  assert.ok(picked, '应从调色板选出强调色')
  // 应选彩度最高的那一色（蓝 60,120,220）
  assert.ok(picked[2] > picked[0] && picked[2] > picked[1], '应选蓝色系（与流光背景一致）')

  const withPalette = computeDetailAccent({ coverAccent: '197, 197, 197', palette, backgroundMode: 'cover', uiAccent: 'cover' })
  const vivid = parseRgbTriple(withPalette.accentBright)
  console.log('F 同源强调色 =', vivid)
  assert.ok(vivid[2] > vivid[0] && vivid[2] > vivid[1], '强调色应保持流光背景的蓝色相')
  const vividLum = (vivid[0] * 299 + vivid[1] * 587 + vivid[2] * 114) / 1000
  assert.ok(vividLum > 110, '强调色需足够亮，保证歌词与控件清晰')
  assert.ok(chroma(vivid) > 70, '强调色应是强对比的鲜艳色，而非淡灰')

  // 详情页与播放栏传入同一 palette + 同一设置时，结果必须完全一致（同源）
  const detailAccent = computeDetailAccent({ coverAccent: '197, 197, 197', palette, backgroundMode: 'cover', uiAccent: 'cover' })
  const barAccent = computeDetailAccent({ coverAccent: '197, 197, 197', palette, backgroundMode: 'cover', uiAccent: 'cover' })
  assert.equal(detailAccent.accentBright, barAccent.accentBright, '详情页与播放栏强调色必须同源一致')

  // 场景 G：灰白封面的调色板（全灰）仍应保持中性，不凭空造色
  const grayPalette = ['200, 200, 200', '120, 120, 120', '60, 60, 62', '30, 30, 30']
  const grayAccent = computeDetailAccent({ coverAccent: '197, 197, 197', palette: grayPalette, backgroundMode: 'cover', uiAccent: 'cover' })
  const grayOut = parseRgbTriple(grayAccent.accentBright)
  console.log('G 灰调色板强调色 =', grayOut)
  assert.ok(chroma(grayOut) < 60, '灰白封面不应被造出鲜艳色调')

  console.log('PASS: 灰白封面不再取紫色、彩色封面取主色、全灰中性、可读色协调、强调色与流光背景同源')
})().catch(e => { console.error(e); process.exitCode = 1 })
