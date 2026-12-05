<script setup lang="ts">
withDefaults(defineProps<{ width?: string }>(), { width: 'max-w-7xl' })
</script>

<template>
  <div class="relative isolate min-h-screen bg-page">
    <SiteNavbar />
    <AeroBand />

    <section class="container mx-auto px-4 pb-12 pt-24 lg:px-6 lg:pt-28" :class="width">
      <slot />
    </section>

    <slot name="after" />
  </div>
</template>
