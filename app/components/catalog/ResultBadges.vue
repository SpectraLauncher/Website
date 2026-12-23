<script setup lang="ts">
withDefaults(defineProps<{ hit: CatalogHit, categoryLimit?: number }>(), { categoryLimit: 5 })
const { t } = useI18n()
</script>

<template>
  <span v-if="hit.server" class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
    <CatalogServerDetails :server="hit.server">
      <span v-for="category in hit.categories.slice(0, categoryLimit)" :key="category"
        class="inline-flex items-center gap-1.5 rounded-md border border-raised-line bg-raised px-2 py-0.5 text-xs font-semibold text-muted">
        <IconCategory :name="category" />
        {{ t(`catalog.categoryNames.${category}`) }}
      </span>
    </CatalogServerDetails>
  </span>
  <span v-else-if="hit.loaders.length || hit.categories.length" class="flex flex-wrap gap-1.5">
    <span v-for="loader in hit.loaders" :key="loader"
      class="inline-flex items-center gap-1.5 rounded-md border border-raised-line bg-raised px-2 py-0.5 text-xs font-semibold text-muted"
      :style="{ color: CATALOG_LOADER_COLORS[loader] }">
      <IconLoader :name="loader" />
      {{ t(`catalog.loaderNames.${loader}`, loader) }}
    </span>
    <span v-for="category in hit.categories.slice(0, categoryLimit)" :key="category"
      class="inline-flex items-center gap-1.5 rounded-md border border-raised-line bg-raised px-2 py-0.5 text-xs font-semibold text-muted">
      <IconCategory :name="category" />
      {{ t(`catalog.categoryNames.${category}`) }}
    </span>
  </span>
</template>
