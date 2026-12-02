<script setup lang="ts">
import { DECORATION_COLLECTIONS, filterDecorations, type Decoration } from '~~/shared/utils/decorations'
import DecorationsRender from './Render.vue'

type Collection = typeof DECORATION_COLLECTIONS[number]
const props = defineProps<{ collection: Collection, items: Decoration[] }>()
const localePath = useLocalePath()
const members = computed(() => filterDecorations(props.items, { collection: props.collection.id }))
const subjects: Record<string, readonly string[]> = {
  christmas: ['santa-hat'],
  arcana: ['runic-sigil'],
  'crystal-and-glow': ['crystal_crown', 'moth_wings'],
  stardust: ['stardust_trail'],
  'wild-side': ['fox_tail', 'wisp'],
} as const
const art = computed(() => (subjects[props.collection.id] ?? []).map(id => members.value.find(item => (item.builtinId || item.id) === id || item.slug === id)).filter((item): item is Decoration => Boolean(item)))
</script>

<template>
  <NuxtLink :to="{ path: localePath('/decorations'), query: { collection: collection.id } }" :prefetch="false" class="collection-card" :class="`collection-${collection.id}`" :aria-label="`${collection.title}: explore ${members.length} decorations`">
    <div class="collection-art" aria-hidden="true">
      <DecorationsRender v-for="(item, index) in art" :key="item.id" :item="item" decorative class="collection-character" :class="index ? 'character-secondary' : 'character-primary'" />
    </div>
    <div class="collection-copy">
      <h3>{{ collection.title }}</h3>
      <p>{{ collection.summary }}</p>
      <span class="collection-action">Explore {{ members.length }} decorations <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></span>
    </div>
  </NuxtLink>
</template>

<style scoped>
.collection-card { --collection-ground: #1b2d35; --collection-text: #c5dce3; --collection-accent: #8de4f2; position: relative; isolation: isolate; display: flex; align-items: center; min-width: 0; min-height: 200px; overflow: hidden; border: 1px solid #354950; border-radius: 12px; background: var(--collection-ground); transition: border-color .16s ease; }
.collection-card::before, .collection-card::after { content: ''; position: absolute; inset: 0; pointer-events: none; }
.collection-card::after { background: linear-gradient(90deg, var(--collection-ground) 5%, transparent 90%); }
.collection-copy { position: relative; z-index: 2; width: 57%; padding: 20px; }
h3 { font-size: 18px; font-weight: 600; line-height: 1.25; letter-spacing: -.025em; color: var(--ui-text-highlighted); }
p { margin: 8px 0 18px; font-size: 13px; line-height: 1.6; color: var(--collection-text); }
.collection-action { display: inline-flex; align-items: center; gap: 8px; color: var(--collection-accent); font-size: 12px; font-weight: 600; line-height: 1.5; }
.collection-action > :last-child { flex-shrink: 0; transition: transform .16s ease; }
.collection-art { position: absolute; z-index: 1; inset: 0 0 0 47%; pointer-events: none; }
.collection-art .collection-character { position: absolute; width: 174px; height: 194px; right: -9px; bottom: 1px; }
.collection-art .character-secondary { z-index: -1; width: 136px; height: 162px; right: 68px; bottom: 0; }
.collection-stardust { --collection-ground: #272036; --collection-text: #d7cbe9; --collection-accent: #d4b8ff; border-color: #514266; }
.collection-christmas { --collection-ground: #183229; --collection-text: #d6e5d6; --collection-accent: #f0d7a1; border-color: #3d5c4d; }
.collection-christmas::before { background: url('/bg-day.webp') center 50% / cover; opacity: .25; }
.collection-arcana { --collection-ground: #30243d; --collection-text: #e2d5ed; --collection-accent: #edcc87; border-color: #594368; }
.collection-stardust::before { background: url('/bg.webp') center 40% / cover; opacity: .8; }
.collection-stardust .character-primary { width: 236px; height: 194px; right: -26px; bottom: -2px; }
.collection-wild-side { --collection-ground: #282b20; --collection-text: #e0d9c7; --collection-accent: #f0d7a1; border-color: #51513b; }
.collection-wild-side::before { background: linear-gradient(0deg, rgb(29 36 22 / 35%), rgb(29 36 22 / 35%)), url('/bg-day.webp') center 78% / cover; opacity: .65; }
.collection-wild-side .character-primary { right: 35px; bottom: -4px; }
.collection-wild-side .character-secondary { z-index: 1; width: 118px; height: 144px; right: -8px; bottom: 8px; }
.collection-card:hover { border-color: var(--collection-accent); }
.collection-card:hover .collection-action > :last-child { transform: translateX(3px); }
.collection-card:focus-visible { outline: 2px solid var(--collection-accent); outline-offset: 3px; }
@media (min-width: 821px) and (max-width: 1100px) { .collection-copy { width: 62%; padding: 16px; }h3 { font-size: 16px; }.collection-art { left: 52%; }.collection-art .character-secondary { display: none; }.collection-wild-side .character-primary { right: -18px; } }
@media (max-width: 820px) { .collection-card { min-height: 172px; }.collection-copy { width: 57%; }.collection-art .character-primary { width: 180px; height: 168px; right: 12px; }.collection-art .character-secondary { height: 144px; right: 94px; }.collection-stardust .character-primary { width: 224px; right: -8px; }.collection-wild-side .character-secondary { right: -8px; height: 124px; }.collection-wild-side .character-primary { right: 32px; } }
@media (max-width: 540px) { .collection-crystal-and-glow .character-secondary { display: none; } }
@media (prefers-reduced-motion: reduce) { .collection-card, .collection-action > :last-child { transition: none; } }
</style>
