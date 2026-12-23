<script setup lang="ts">
defineProps<{ server: PublicServer }>()
const { t } = useI18n()
const { count } = useCatalogFormat()
const TAG = 'inline-flex items-center gap-1.5 rounded-md border border-raised-line bg-raised px-2 py-0.5 text-xs font-semibold text-muted'
</script>

<template>
  <CatalogServerState :server="server" class="text-sm font-semibold text-default" />
  <span class="inline-flex items-center gap-1.5 text-sm font-semibold text-default" :title="t('catalog.server.plays', { n: count(server.plays) })">
    <UIcon name="i-uil-play" class="size-4 shrink-0" aria-hidden="true" />
    <span class="sr-only">{{ t('catalog.server.plays', { n: count(server.plays) }) }}</span>
    <span class="tabular-nums" aria-hidden="true">{{ count(server.plays) }}</span>
  </span>
  <span v-if="server.region" :class="TAG" :title="t('catalog.server.hostedIn', { region: t(`catalog.server.regions.${server.region}`) })">
    {{ t(`catalog.server.regions.${server.region}`) }}
  </span>
  <slot />
  <span v-if="server.pack" class="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium text-muted" :title="server.pack.title">
    <CatalogThumb :src="server.pack.icon" fallback="i-uil-archive" class="size-6 shrink-0" />
    <span class="max-w-48 truncate">{{ server.pack.title }}</span>
  </span>
</template>
