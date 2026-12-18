<script setup lang="ts">
const props = defineProps<{
  series: { label: string, value: number }[]
  overview: { dau: number, wau: number, mau: number, totalInstalls: number }
  updated: number
}>()
const { t, locale } = useI18n()
const days = ref(30)
const points = computed(() => props.series.slice(-days.value))
const peak = computed(() => Math.max(1, Math.ceil(Math.max(0, ...points.value.map(p => p.value)) / 2) * 2))
const ticks = computed(() => {
  const end = points.value.length - 1
  const steps = points.value.length === 7 ? 6 : 4
  return new Set(Array.from({ length: steps + 1 }, (_, i) => Math.round(i * end / steps)))
})
const fmt = (n: number) => n.toLocaleString(locale.value)
const date = (key: string) => new Date(key + 'T00:00:00Z').toLocaleDateString(locale.value, {
  day: 'numeric', month: 'short', timeZone: 'UTC',
})
const metrics = computed(() => [
  [t('workspace.daily'), fmt(props.overview.dau)],
  [t('workspace.weekly'), fmt(props.overview.wau)],
  [t('workspace.monthly'), fmt(props.overview.mau)],
  [t('workspace.installs'), fmt(props.overview.totalInstalls)],
])
function step(event: KeyboardEvent, index: number) {
  const buttons = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll('button')
  if (!buttons) return
  const next = event.key === 'ArrowLeft' ? index - 1 : index + 1
  buttons[next]?.focus()
}
</script>

<template>
  <section class="workspace-panel mb-5">
    <div class="workspace-row">
      <h2>{{ t('workspace.activity') }}</h2>
      <div class="workspace-tabs">
        <button v-for="period in [7, 30]" :key="period" type="button" :aria-pressed="days === period" @click="days = period">{{ t('workspace.days', { n: period }) }}</button>
      </div>
    </div>

    <div v-if="points.length" class="plot">
      <div class="scale" aria-hidden="true"><span>{{ fmt(peak) }}</span><span>{{ fmt(peak / 2) }}</span><span>0</span></div>
      <div class="bars" :class="{ week: days === 7 }" role="group" :aria-label="t('workspace.dateHint')">
        <button
          v-for="(point, index) in points"
          :key="point.label"
          type="button"
          :tabindex="index === points.length - 1 ? 0 : -1"
          :aria-label="`${date(point.label)} · ${fmt(point.value)}`"
          @keydown.left.prevent="step($event, index)"
          @keydown.right.prevent="step($event, index)"
          @click="($event.currentTarget as HTMLElement).focus()"
        >
          <span class="column" :style="{ height: `${100 * point.value / peak}%` }" />
          <span class="tooltip" aria-hidden="true">{{ date(point.label) }} · {{ fmt(point.value) }}</span>
          <span
            v-if="ticks.has(index)"
            class="date"
            :class="{ midpoint: index === Math.round((points.length - 1) / 2) }"
            aria-hidden="true"
          >{{ date(point.label) }}</span>
        </button>
      </div>
    </div>
    <p v-else class="my-6 text-sm text-dimmed">{{ t('workspace.noStats') }}</p>
    <dl class="grid grid-cols-2 gap-4 border-t border-panel-line pt-4 sm:grid-cols-4">
      <div v-for="[label, value] in metrics" :key="label">
        <dt class="text-sm text-dimmed">{{ label }}</dt>
        <dd class="mt-1 text-xl font-semibold tracking-tight text-highlighted">{{ value }}</dd>
      </div>
    </dl>
    <p class="mt-3 text-xs text-dimmed">{{ t('workspace.updated', { time: new Date(updated).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) }) }}</p>
  </section>
</template>

<style scoped>
.plot { margin: 22px 0 42px; display: flex; gap: 12px; height: 108px; font-size: .75rem; color: var(--ui-text-dimmed); }
.scale { display: flex; flex-direction: column; justify-content: space-between; line-height: 1; text-align: right; margin-block: -6px; }
.bars { position: relative; display: flex; flex: 1; min-width: 0; border-block: 1px solid #383e47; }
.bars::before { content: ''; position: absolute; inset: 50% 0 auto; border-top: 1px solid #383e47; }
.bars button { position: relative; display: flex; justify-content: center; align-items: flex-end; flex: 1; min-width: 0; cursor: pointer; }
.column { width: 76%; max-width: 53px; border-radius: 4px 4px 0 0; background: #418da4; }
button:last-child .column, button:is(:hover, :focus) .column { background: var(--ui-primary); }
.date, .tooltip { position: absolute; white-space: nowrap; top: calc(100% + 6px); }
.bars:not(.week) button:first-child .date { left: 0; }
.bars:not(.week) button:last-child .date { right: 0; }
.tooltip { display: none; top: auto; bottom: 102%; z-index: 1; background: #364350; color: white; border-radius: 7px; padding: 6px 10px; }
button:is(:hover, :focus) .tooltip { display: block; }
.bars:has(button:hover) button:not(:hover) .tooltip { display: none; }
.bars:not(.week) button:nth-child(-n+8) .tooltip, .week button:nth-child(-n+3) .tooltip { left: 0; }
.bars:not(.week) button:nth-last-child(-n+8) .tooltip, .week button:nth-last-child(-n+3) .tooltip { right: 0; }
@media (max-width: 640px) {
  .plot { font-size: .6875rem; gap: 6px; }
  .column { border-radius: 2px 2px 0 0; }
  button:not(:first-child, :last-child) .date:not(.midpoint) { display: none; }
}
</style>
