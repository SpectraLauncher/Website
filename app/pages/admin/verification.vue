<script setup lang="ts">
definePageMeta({ middleware: 'admin', layout: 'admin' })
const { t } = useI18n()
useSeoMeta({ title: () => t('verification.queueTitle'), robots: 'noindex' })
</script>

<template>
  <div class="min-w-0">
    <UiPageHeader :title="t('verification.queueTitle')" />
    <AdminReviewQueue only="verification" />
  </div>
</template>
