<script setup lang="ts">
definePageMeta({ layout: 'account', middleware: 'creator-messages' })
const { t } = useI18n()
useSeoMeta({ title: () => t('nav.account.messages'), robots: 'noindex' })
</script>

<template>
  <div class="space-y-4">
    <UiPageHeader :title="t('nav.account.messages')" :description="t('creators.messages.description')" />
    <CreatorsConversation endpoint="/api/me/creator-messages" />
  </div>
</template>
