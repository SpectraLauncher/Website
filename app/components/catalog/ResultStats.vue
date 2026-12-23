<script setup lang="ts">
defineProps<{ hit: CatalogHit }>()
const { t } = useI18n()
const { count, when } = useCatalogFormat()
</script>

<template>
  <span class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
    <span v-if="!hit.server" class="inline-flex items-center gap-1.5" :title="t('catalog.downloads', { n: count(hit.downloads) })">
      <UIcon name="i-uil-download-alt" class="size-4 shrink-0" aria-hidden="true" />
      <span class="sr-only">{{ t('catalog.downloads', { n: count(hit.downloads) }) }}</span>
      <span class="tabular-nums" aria-hidden="true">{{ count(hit.downloads) }}</span>
    </span>
    <span class="inline-flex items-center gap-1.5" :title="t('catalog.follows', { n: count(hit.follows) })">
      <UIcon name="i-uil-heart" class="size-4 shrink-0" aria-hidden="true" />
      <span class="sr-only">{{ t('catalog.follows', { n: count(hit.follows) }) }}</span>
      <span class="tabular-nums" aria-hidden="true">{{ count(hit.follows) }}</span>
    </span>
    <span class="inline-flex items-center gap-1.5" :title="t('catalog.updated')">
      <UIcon name="i-uil-clock" class="size-4 shrink-0" aria-hidden="true" />
      <span class="sr-only">{{ t('catalog.updated') }}</span>
      {{ when(hit.updated) }}
    </span>
  </span>
</template>
