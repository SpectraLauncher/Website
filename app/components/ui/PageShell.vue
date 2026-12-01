<script setup lang="ts">
withDefaults(defineProps<{ width?: string }>(), { width: 'max-w-7xl' })
</script>

<template>
  <div class="min-h-screen bg-page">
    <SiteNavbar />

    <section class="container mx-auto px-5 pb-20 pt-28 lg:px-7 lg:pt-34" :class="width">
      <slot />
    </section>

    <slot name="after" />
  </div>
</template>
