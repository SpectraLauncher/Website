<script setup lang="ts">
import type { CatalogVersion } from '~/types/catalog'
import type { DropdownMenuItem } from '@nuxt/ui'

const props = defineProps<{
  versions: CatalogVersion[]
}>()

const { t } = useI18n()
const fallbackVersion = computed(() => props.versions.find(clientDownload))
const fallback = computed(() => clientDownload(fallbackVersion.value))
const compatibleClients = computed(() => versionPicks(props.versions.filter(clientDownload)))
const servers = computed(() => {
  const versions = props.versions.filter(serverDownload)
  const picks = versionPicks(versions).map(pick => pick.version)
  return [...new Set(picks.length ? picks : versions.slice(0, 1))]
})

const items = computed<DropdownMenuItem[][]>(() => {
  const client: DropdownMenuItem[] = compatibleClients.value.length > 1
    ? compatibleClients.value.map(({ version, gameVersion, loader }) => ({
        label: `${gameVersion} · ${t(`catalog.loaderNames.${loader}`, loader)}`,
        description: version.number,
        icon: 'i-uil-download-alt',
        to: `/api/catalog/download/${clientDownload(version)!.id}`,
        external: true,
      }))
    : fallback.value ? [{
        label: t('catalog.serverPack.client'),
        description: fallbackVersion.value?.number,
        icon: 'i-uil-desktop',
        to: `/api/catalog/download/${fallback.value.id}`,
        external: true,
      }] : []
  if (servers.value.length && client.length > 1) client.unshift({ type: 'label', label: t('catalog.serverPack.client') })

  const server: DropdownMenuItem[] = servers.value.map(version => ({
    label: servers.value.length === 1 ? t('catalog.serverPack.server') : version.name,
    description: servers.value.length === 1 ? version.number : version.gameVersions.join(', '),
    icon: 'i-uil-server',
    to: `/api/catalog/download/${serverDownload(version)!.id}`,
    external: true,
  }))
  if (server.length > 1) server.unshift({ type: 'label', label: t('catalog.serverPack.server') })
  return [client, server].filter(group => group.length)
})
</script>

<template>
  <UDropdownMenu v-if="servers.length || compatibleClients.length > 1" :items="items" :content="{ align: 'start' }">
    <UButton
      size="lg"
      color="primary"
      icon="i-uil-download-alt"
      trailing-icon="i-uil-angle-down"
      :label="t('catalog.download')"
    />
  </UDropdownMenu>

  <UButton
    v-else-if="fallback"
    size="lg"
    color="primary"
    icon="i-uil-download-alt"
    :label="t('catalog.download')"
    :to="`/api/catalog/download/${fallback.id}`"
    external
  />
</template>
