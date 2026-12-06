<template>
  <div :class="$style.chart">
    <svg viewBox="0 0 620 200" role="img" :aria-label="label" preserveAspectRatio="none">
      <defs><linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="currentColor" stop-opacity=".27" /><stop offset="100%" stop-color="currentColor" stop-opacity="0" /></linearGradient></defs>
      <path v-for="y in [30, 75, 120, 165]" :key="y" :d="`M20 ${y}H600`" :class="$style.grid" />
      <template v-if="bars">
        <rect v-for="(point, index) in points" :key="index" :x="point.x - barWidth / 2" :y="point.y" :width="barWidth" :height="Math.max(2, 165 - point.y)" rx="3" :opacity="index === peak ? 1 : .48">
          <title>{{ items[index].label }} · {{ formatValue(items[index].value) }}</title>
        </rect>
      </template>
      <template v-else>
        <path v-if="points.length" :d="area" :fill="`url(#${gradientId})`" />
        <path v-if="points.length" :d="line" :class="$style.line" />
        <circle v-for="(point, index) in points" :key="index" :cx="point.x" :cy="point.y" r="3">
          <title>{{ items[index].label }} · {{ formatValue(items[index].value) }}</title>
        </circle>
      </template>
      <text v-for="(point, index) in points" v-show="showLabel(index)" :key="`label-${index}`" :x="point.x" y="190" text-anchor="middle" :class="$style.axis">{{ items[index].label }}</text>
    </svg>
    <p v-if="!items.some(item => item.value > 0)" :class="$style.empty">{{ $t('ui_statistics_empty') }}</p>
  </div>
</template>

<script setup>
import { computed } from '@common/utils/vueTools'
const props = defineProps({
  items: { type: Array, default: () => [] },
  label: { type: String, default: '' },
  bars: { type: Boolean, default: false },
  gradientId: { type: String, default: 'chart-gradient' },
})
const peak = computed(() => props.items.findIndex(item => item.value === Math.max(...props.items.map(row => row.value))))
const maximum = computed(() => Math.max(1, ...props.items.map(item => item.value)))
const barWidth = computed(() => Math.max(2, Math.min(16, 480 / Math.max(1, props.items.length))))
const points = computed(() => props.items.map((item, index) => ({ x: 20 + (props.items.length === 1 ? 290 : index / (props.items.length - 1) * 580), y: 165 - item.value / maximum.value * 135 })))
const line = computed(() => points.value.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join(' '))
const area = computed(() => `${line.value} L${points.value.at(-1)?.x ?? 600} 165 L${points.value[0]?.x ?? 20} 165Z`)
const showLabel = (index) => props.items.length <= 8 || index % Math.ceil(props.items.length / 6) === 0 || index === props.items.length - 1
const formatValue = (seconds) => `${Math.round(seconds / 60 * 10) / 10} min`
</script>

<style lang="less" module>
.chart { position: relative; width: 100%; color: var(--color-primary); svg { width: 100%; height: 200px; display: block; overflow: visible; } rect, circle { fill: currentColor; } }
.grid { stroke: var(--ui-border); stroke-width: 1; fill: none; }
.line { stroke: currentColor; stroke-width: 2.5; fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.axis { fill: var(--ui-muted); font-size: 10px; }
.empty { position: absolute; inset: 45% 0 auto; margin: 0; text-align: center; color: var(--ui-muted); font-size: 12px; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .chart * { transition: none; } }
</style>
