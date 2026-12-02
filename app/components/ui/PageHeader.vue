<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<template>
  <div class="flex flex-wrap items-end gap-x-6 gap-y-3 pb-5">
    <div class="min-w-0 flex-1 basis-72">
      <h1 class="text-2xl font-semibold tracking-tight text-highlighted">{{ title }}</h1>
      <p v-if="description" class="mt-1.5 max-w-xl text-pretty text-sm leading-relaxed text-muted">{{ description }}</p>
    </div>

    <slot />
  </div>
</template>
