<script setup lang="ts">
const props = defineProps<{ to: string | Record<string, unknown>, title: string, items: string[], image?: string, tint?: string, badge?: string }>()
const tint = computed(() => aeroTint(props.tint))
</script>

<template>
  <li class="aero-set" :style="{ '--tint': tint }">
    <NuxtLink :to="to" :prefetch="false">
      <span class="stage">
        <AeroChip v-if="badge" class="badge">{{ badge }}</AeroChip>
        <slot name="image"><img v-if="image" :src="image" alt="" loading="lazy"></slot>
      </span>
      <span class="info"><b>{{ title }}</b><span>{{ items.join(' · ') }}</span></span>
    </NuxtLink>
  </li>
</template>

<style scoped>
a { display: grid; gap: 4px; height: 100%; padding: 10px 10px 18px; border: 1px solid var(--aero-line); border-radius: var(--aero-r-lg); background: var(--aero-panel); color: inherit; text-decoration: none; transition: transform .35s var(--aero-ease), border-color .25s; }
a:hover { transform: translateY(-4px); border-color: color-mix(in oklab, var(--tint) 55%, transparent); }
.stage { position: relative; display: grid; place-items: end center; aspect-ratio: 4 / 3; padding-top: 18px; overflow: hidden; border-radius: 12px; background: radial-gradient(60% 70% at 50% 72%, color-mix(in oklab, var(--tint) 38%, transparent), transparent 72%), linear-gradient(180deg, #0c1033, #1b1850); }
.stage > :deep(img), .stage > :deep(canvas) { width: auto; max-width: 92%; height: 94%; object-fit: contain; object-position: bottom; transition: transform .5s var(--aero-ease); }
a:hover .stage > :deep(img) { transform: scale(1.04) translateY(-2px); }
.badge { position: absolute; top: 12px; left: 12px; z-index: 1; padding: 3px 10px; font-size: .76rem; }
.info { display: grid; gap: 3px; padding: 10px 6px 0; }
.info b { font-size: 1.15rem; font-weight: 700; }
.info span { color: var(--aero-muted); font-size: .9rem; }
</style>
