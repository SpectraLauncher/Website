<script setup lang="ts">
withDefaults(defineProps<{ nav?: boolean }>(), { nav: true })
</script>

<template>
  <div class="aero-page">
    <SiteNavbar v-if="nav" />
    <slot />
  </div>
</template>
