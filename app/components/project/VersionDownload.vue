<script setup lang="ts">
import type { CatalogVersion } from '~/types/catalog'
import type { DropdownMenuItem } from '@nuxt/ui'

const props = defineProps<{ version: CatalogVersion, compact?: boolean }>()
const { t } = useI18n()
const client = computed(() => clientDownload(props.version))
const server = computed(() => serverDownload(props.version))
const items = computed<DropdownMenuItem[]>(() => [
  ...(client.value ? [{
    label: t('catalog.serverPack.client'), icon: 'i-uil-desktop',
    to: `/api/catalog/download/${client.value.id}`, external: true,
  }] : []),
  ...(server.value ? [{
    label: t('catalog.serverPack.server'), icon: 'i-uil-server',
    to: `/api/catalog/download/${server.value.id}`, external: true,
  }] : []),
])
</script>

<template>
  <UDropdownMenu v-if="server" :items="items" :content="{ align: 'end' }">
    <UButton :size="compact ? 'sm' : 'lg'" :variant="compact ? 'ghost' : 'solid'" color="primary"
      icon="i-uil-download-alt" trailing-icon="i-uil-angle-down" :label="compact ? undefined : t('catalog.download')"
      :aria-label="t('catalog.download')" />
  </UDropdownMenu>
  <UButton v-else-if="client" :size="compact ? 'sm' : 'lg'" :variant="compact ? 'ghost' : 'solid'" color="primary"
    icon="i-uil-download-alt" :label="compact ? undefined : t('catalog.download')" :aria-label="t('catalog.download')"
    :to="`/api/catalog/download/${client.id}`" external />
</template>
