<script setup lang="ts">
const props = withDefaults(defineProps<{ count?: number, seed?: number }>(), { count: 60, seed: 7 })
const stars = computed(() => aeroStars(props.count, props.seed))
</script>

<template>
  <div class="aero-stars" aria-hidden="true">
    <i
      v-for="(star, index) in stars"
      :key="index"
      :class="{ big: star.big }"
      :style="{ left: `${star.left}%`, top: `${star.top}%`, '--o': star.opacity, animationDelay: `${star.delay}s` }"
    />
  </div>
</template>

<style scoped>
.aero-stars { position: absolute; inset: 0 0 35% 0; pointer-events: none; }
i { position: absolute; width: 3px; height: 3px; background: #fff; opacity: var(--o); animation: aero-twinkle 4s ease-in-out infinite; }
i.big { width: 4px; height: 4px; }
</style>
