<script setup lang="ts">
definePageMeta({ middleware: 'catalog', layout: 'account' })

const { t } = useI18n()

useSeoMeta({ title: () => t('nav.account.analytics'), robots: 'noindex' })
</script>

<template>
  <div>
    <UiPageHeader :title="t('nav.account.analytics')" :description="t('account.analyticsIntro')" />
    <CatalogAnalytics class="mt-3" />
  </div>
</template>
