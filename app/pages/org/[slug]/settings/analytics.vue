<script setup lang="ts">
const route = useRoute()
const { t } = useI18n()
</script>

<template>
  <CatalogAnalytics :org="String(route.params.slug ?? '')">
    <h2 class="text-xl font-semibold text-highlighted">{{ t('catalog.org.tabs.analytics') }}</h2>
  </CatalogAnalytics>
</template>
