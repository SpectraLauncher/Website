<script setup lang="ts">
withDefaults(defineProps<{ src: string, x?: string, y?: string, width?: string, depth?: number, delay?: number }>(), { x: '0%', y: '0%', width: '300px', depth: 1, delay: 0 })
</script>

<template>
  <img class="aero-flyer" :class="{ far: depth < 0.5 }" :src="src" alt="" aria-hidden="true" decoding="async" :style="{ '--x': x, '--y': y, '--w': width, '--z': depth, '--i': delay }">
</template>

<style scoped>
.aero-flyer { position: absolute; left: var(--x); top: var(--y); width: var(--w); height: auto; filter: drop-shadow(0 30px 34px rgb(9 8 30 / calc(var(--z) * 60%))) brightness(calc(.86 + var(--z) * .2)) saturate(1.05); animation: aero-bob 6s calc(var(--i) * -1.4s) ease-in-out infinite alternate; pointer-events: none; }
.far { filter: blur(1px) brightness(.7) saturate(.8); }
</style>
