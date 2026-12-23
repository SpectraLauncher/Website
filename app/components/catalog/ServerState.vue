<script setup lang="ts">
const props = defineProps<{ server: PublicServer }>()
const { t } = useI18n()
const { count } = useCatalogFormat()

const online = computed(() => Boolean(props.server.status?.online))
const label = computed(() => (online.value
  ? t('catalog.server.playersOnline', { n: count(props.server.status!.players) })
  : t(props.server.status ? 'catalog.server.offline' : 'catalog.server.unchecked')))
</script>

<template>
  <span class="inline-flex items-center gap-2" :title="label">
    <span class="size-2 shrink-0 rounded-full ring-4" :class="online ? 'bg-success ring-success/25' : server.status ? 'bg-error ring-error/25' : 'bg-zinc-500 ring-zinc-500/25'" aria-hidden="true" />
    <span class="sr-only">{{ label }}</span>
    <span class="tabular-nums" aria-hidden="true">{{ online ? count(server.status!.players) : label }}</span>
  </span>
</template>
