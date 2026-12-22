<script setup lang="ts">
definePageMeta({ middleware: 'catalog' })

const { t } = useI18n()
</script>

<template>
  <CatalogBrowse
    prefix="search"
    icon="i-uil-search"
    :title="t('catalog.searchTitle')"
    :sub="t('catalog.searchDescription')"
  />
</template>
