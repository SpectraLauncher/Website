<script setup lang="ts">
const { t } = useI18n()
const board = useRuntimeConfig().public.roadmapUrl

// An empty address in the deployment turns the page off.
if (!board) throw createError({ statusCode: 404, fatal: true })

useSeoMeta({ title: () => t('roadmap.title'), description: () => t('roadmap.lead') })
defineOgImage('Spectra', { title: () => t('roadmap.title'), description: () => t('roadmap.lead') })
</script>

<template>
  <UiPageShell width="max-w-[1600px]">
    <UiPageHeader :title="t('roadmap.title')" :description="t('roadmap.lead')">
      <UButton :to="board" target="_blank" color="neutral" variant="subtle" icon="i-uil-external-link-alt" :label="t('roadmap.open')" />
    </UiPageHeader>
    <iframe
      :src="board"
      :title="t('roadmap.frame')"
      width="100%"
      height="600"
      style="border:0;border-radius:12px"
      loading="lazy"
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerpolicy="strict-origin-when-cross-origin"
    />
    <p class="mt-3 text-sm text-muted">{{ t('roadmap.source') }}</p>
  </UiPageShell>
</template>
