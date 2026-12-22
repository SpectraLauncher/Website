<script setup lang="ts">
defineProps<{ hit: CatalogHit, fallbackIcon: string }>()
defineEmits<{ follow: [following: boolean] }>()
const localePath = useLocalePath()
</script>

<template>
  <UiPanel class="relative flex flex-wrap items-start gap-4 p-4 hover:border-zinc-600 sm:p-5">
    <NuxtLink :to="localePath(hit.path)"
      class="flex min-w-0 flex-1 basis-60 items-start gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-primary sm:gap-5">
      <CatalogThumb :src="hit.icon" :fallback="fallbackIcon" class="size-16 shrink-0 sm:size-20" />
      <span class="min-w-0 flex-1">
        <span class="block text-lg font-bold tracking-tight text-highlighted">{{ hit.title }}</span>
        <span class="mt-1.5 block text-pretty text-sm text-muted">{{ hit.summary }}</span>
        <CatalogResultBadges :hit="hit" class="mt-3" />
        <CatalogResultStats :hit="hit" class="mt-3" />
      </span>
    </NuxtLink>
    <CatalogQuickActions :hit="hit" class="ml-auto" @follow="$emit('follow', $event)" />
  </UiPanel>
</template>
