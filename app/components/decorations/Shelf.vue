<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { Decoration } from '~~/shared/utils/decorations'

defineProps<{ title: string, summary?: string, items: Decoration[], to: RouteLocationRaw }>()
const id = useId()
const track = ref<HTMLElement | null>(null)
const atStart = ref(true)
const atEnd = ref(true)
function measure() {
  const el = track.value
  if (!el) return
  atStart.value = el.scrollLeft <= 1
  atEnd.value = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
}
function page(direction: 1 | -1) {
  const el = track.value
  if (!el) return
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollBy({ left: direction * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' })
}
onMounted(() => { measure(); window.addEventListener('resize', measure) })
onBeforeUnmount(() => window.removeEventListener('resize', measure))
</script>

<template>
  <section class="decoration-shelf" :aria-labelledby="id">
    <div class="shelf-heading">
      <div class="min-w-0">
        <h2 :id="id">{{ title }} <span>{{ items.length }}</span></h2>
        <p v-if="summary">{{ summary }}</p>
      </div>
      <div class="shelf-tools">
        <NuxtLink :to="to" class="view-all">View all <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></NuxtLink>
        <template v-if="!atStart || !atEnd">
          <button type="button" class="shelf-page" :disabled="atStart" :aria-label="`Previous ${title}`" @click="page(-1)"><UIcon name="i-pixelarticons-chevron-left" aria-hidden="true" /></button>
          <button type="button" class="shelf-page" :disabled="atEnd" :aria-label="`Next ${title}`" @click="page(1)"><UIcon name="i-pixelarticons-chevron-right" aria-hidden="true" /></button>
        </template>
      </div>
    </div>
    <div ref="track" class="shelf-track" @scroll.passive="measure">
      <DecorationsProductCard v-for="item in items" :key="item.id" :item="item" />
    </div>
  </section>
</template>

<style scoped>
.decoration-shelf { margin-top: 28px; }
.shelf-heading { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 12px; }
h2 { font-size: 18px; font-weight: 600; letter-spacing: -.02em; }
h2 > span { margin-left: 6px; font-size: 12px; font-weight: 400; color: var(--ui-text-dimmed); }
p { margin-top: 4px; color: var(--ui-text-muted); font-size: 13px; }
.shelf-tools { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.view-all { display: inline-flex; align-items: center; gap: 6px; margin-right: 6px; font-size: 12px; color: #55d3ed; white-space: nowrap; }
.shelf-page { display: grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--color-panel-line); border-radius: 6px; background: var(--color-panel); color: var(--ui-text-highlighted); transition: border-color .16s ease, color .16s ease; }
.shelf-page:hover:not(:disabled) { border-color: #52717d; }
.shelf-page:disabled { color: var(--ui-text-dimmed); cursor: default; }
/* Six cards a page, a little of the next one showing on narrow screens so it reads as something to swipe. */
.shelf-track { --per-page: 6; display: grid; grid-auto-flow: column; grid-auto-columns: calc((100% - (var(--per-page) - 1) * 12px) / var(--per-page)); gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: none; }
.shelf-track::-webkit-scrollbar { display: none; }
.shelf-track > * { scroll-snap-align: start; }
@media (max-width: 1100px) { .shelf-track { --per-page: 4; } }
@media (max-width: 820px) { .shelf-track { --per-page: 3.2; } }
@media (max-width: 540px) { .shelf-track { --per-page: 2.2; gap: 10px; } p { display: none; } }
@media (pointer: coarse) { .shelf-page { display: none; } .view-all { min-height: 44px; } }
</style>
