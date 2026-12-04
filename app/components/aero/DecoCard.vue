<script setup lang="ts">
const props = defineProps<{ to: string | Record<string, unknown>, title: string, subtitle?: string, image?: string, tint?: string, current?: boolean }>()
const tint = computed(() => aeroTint(props.tint))
</script>

<template>
  <li class="aero-deco" :style="{ '--tint': tint }">
    <NuxtLink :to="to" :prefetch="false" :aria-current="current ? 'true' : undefined">
      <span class="stage">
        <slot name="image"><img v-if="image" :src="image" alt="" loading="lazy"></slot>
        <span v-if="$slots.badge" class="badge"><slot name="badge" /></span>
      </span>
      <span class="info"><b>{{ title }}</b><span v-if="subtitle">{{ subtitle }}</span></span>
    </NuxtLink>
  </li>
</template>

<style scoped>
a { position: relative; display: grid; gap: 4px; height: 100%; padding: 10px 10px 16px; border: 1px solid var(--aero-line); border-radius: var(--aero-r-lg); background: var(--aero-panel); color: inherit; text-decoration: none; transition: transform .35s var(--aero-ease), border-color .25s, background .25s; }
a:hover { transform: translateY(-4px); border-color: color-mix(in oklab, var(--tint) 55%, transparent); }
a[aria-current=true] { border-color: var(--aero-accent); background: #152230; }
.stage { position: relative; display: grid; place-items: center; aspect-ratio: 1; overflow: hidden; border-radius: 12px; background: radial-gradient(70% 60% at 50% 62%, color-mix(in oklab, var(--tint) 34%, transparent), transparent 70%), var(--aero-well); }
.stage > :deep(img), .stage > :deep(canvas) { width: 84%; height: 84%; object-fit: contain; transition: transform .5s var(--aero-ease); }
a:hover .stage > :deep(img) { transform: scale(1.06) translateY(-2px); }
.badge { position: absolute; top: 8px; left: 8px; right: 8px; display: flex; flex-wrap: wrap; gap: 4px; }
.badge > :deep(*) { background-color: rgb(16 18 24 / 88%); }
.info { display: grid; gap: 2px; padding: 8px 6px 0; }
.info b { font-weight: 650; }
.info span { color: var(--aero-muted); font-size: .88rem; }
</style>
