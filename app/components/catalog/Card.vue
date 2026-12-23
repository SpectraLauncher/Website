<script setup lang="ts">
defineProps<{ hit: CatalogHit, fallbackIcon: string }>()
defineEmits<{ follow: [following: boolean] }>()
const { t } = useI18n()
const localePath = useLocalePath()
</script>

<template>
  <UiPanel class="flex h-full flex-col overflow-hidden p-4 hover:border-zinc-600 sm:p-5">
    <img v-if="hit.server && hit.banner" :src="hit.banner" alt="" loading="lazy"
      class="-mx-4 -mt-4 mb-4 aspect-[2/1] w-[calc(100%+2rem)] max-w-none border-b border-raised-line object-cover sm:-mx-5 sm:-mt-5 sm:w-[calc(100%+2.5rem)]">
    <NuxtLink :to="localePath(hit.path)"
      class="flex flex-1 flex-col rounded-lg focus-visible:outline-2 focus-visible:outline-primary">
      <span class="flex items-start gap-3">
        <CatalogThumb :src="hit.icon" :fallback="fallbackIcon" class="size-14 shrink-0" />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-bold text-highlighted">{{ hit.title }}</span>
          <span class="mt-0.5 block text-xs text-dimmed">{{ t(`catalog.admin.types.${hit.type}`) }}</span>
        </span>
      </span>
      <span class="mt-3 line-clamp-2 text-pretty text-sm text-muted">{{ hit.summary }}</span>
      <CatalogResultBadges :hit="hit" :category-limit="3" class="mt-3" />
      <CatalogResultStats :hit="hit" class="mt-auto pt-3" />
    </NuxtLink>
    <CatalogQuickActions :hit="hit" class="mt-3 justify-end border-t border-raised-line pt-3" @follow="$emit('follow', $event)" />
  </UiPanel>
</template>
