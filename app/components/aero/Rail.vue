<script setup lang="ts">
withDefaults(defineProps<{ title?: string, lede?: string, columns?: number }>(), { columns: 5 })
const { t } = useI18n()
const list = ref<HTMLElement>()
const state = reactive({ scrollable: false, atStart: true, atEnd: false })
const sync = () => { if (list.value) Object.assign(state, aeroRailState(list.value.scrollLeft, list.value.scrollWidth, list.value.clientWidth)) }
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const go = (dir: number) => list.value?.scrollBy({ left: dir * list.value.clientWidth * 0.8, behavior: reduced() ? 'auto' : 'smooth' })
let observer: ResizeObserver | undefined
onMounted(() => { sync(); observer = new ResizeObserver(sync); if (list.value) observer.observe(list.value) })
onBeforeUnmount(() => observer?.disconnect())
onUpdated(sync)
</script>

<template>
  <section class="aero-rail">
    <div class="head">
      <div v-if="title || $slots.title">
        <h2 class="aero-title"><slot name="title">{{ title }}</slot></h2>
        <p v-if="lede" class="lede">{{ lede }}</p>
      </div>
      <div class="controls">
        <slot name="more" />
        <template v-if="state.scrollable">
          <AeroButton variant="ghost" size="sm" icon="i-pixelarticons-arrow-left" :disabled="state.atStart" :aria-label="t('aero.rail.back')" @click="go(-1)" />
          <AeroButton variant="ghost" size="sm" icon="i-pixelarticons-arrow-right" :disabled="state.atEnd" :aria-label="t('aero.rail.forward')" @click="go(1)" />
        </template>
      </div>
    </div>
    <ul ref="list" class="list" :style="{ '--cols': columns }" @scroll.passive="sync"><slot /></ul>
  </section>
</template>

<style scoped>
.aero-rail { min-width: 0; }
.head { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin-bottom: 18px; }
.lede { margin-top: 4px; color: var(--aero-muted); font-size: .95rem; }
.controls { display: flex; flex: none; align-items: center; gap: 8px; }
.list { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(220px, 1fr); gap: 16px; margin: -8px -8px 0; padding: 8px 8px 12px; list-style: none; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-inline: 8px; scrollbar-width: none; overscroll-behavior-x: contain; }
.list::-webkit-scrollbar { display: none; }
.list > :deep(*) { scroll-snap-align: start; }
@media (min-width: 1100px) { .list { grid-auto-columns: calc((100% - (var(--cols) - 1) * 16px) / var(--cols)); } }
@media (max-width: 560px) { .list { grid-auto-columns: 72%; } }
</style>
