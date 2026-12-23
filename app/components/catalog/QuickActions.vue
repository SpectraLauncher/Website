<script setup lang="ts">
const props = defineProps<{ hit: CatalogHit }>()
const emit = defineEmits<{ follow: [following: boolean] }>()
const { t } = useI18n()
const localePath = useLocalePath()
const session = useAuthSession()
const origin = useRequestURL().origin
const toast = useToast()
const { copy: copyAddress } = useCopyAddress()
const busy = ref(false)
const followLabel = computed(() => t(props.hit.following ? 'catalog.projectActions.unfollow' : 'catalog.follow'))

async function follow() {
  if (!session.value.data) return navigateTo(localePath('/auth/login'))
  if (busy.value) return
  busy.value = true
  try {
    const result = await $fetch<{ following: boolean }>(`/api/catalog/project/${encodeURIComponent(props.hit.id)}/follow`, {
      method: props.hit.following ? 'DELETE' : 'POST',
    })
    emit('follow', result.following)
  }
  catch { toast.add({ title: t('auth.genericError'), color: 'error' }) }
  finally { busy.value = false }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(new URL(localePath(props.hit.path), origin).href)
    toast.add({ title: t('catalog.projectActions.copied'), icon: 'i-uil-check' })
  }
  catch { toast.add({ title: t('auth.genericError'), color: 'error' }) }
}
</script>

<template>
  <div class="relative z-10 flex shrink-0 items-center gap-1.5">
    <UTooltip v-if="hit.modgradeUrl" :text="t('catalog.insights.viewModgrade')">
      <UButton size="sm" color="success" variant="subtle" icon="i-uil-shield-check"
        :to="hit.modgradeUrl" target="_blank" rel="noopener noreferrer"
        :aria-label="t('catalog.insights.viewModgrade')" />
    </UTooltip>
    <UButton v-if="hit.server" size="sm" color="primary" icon="i-uil-play" :label="t('catalog.server.playShort')" :to="serverPlayLink(hit.slug)" external />
    <UTooltip v-if="hit.server" :text="t('catalog.server.copy', { address: hit.server.address })">
      <UButton size="sm" color="neutral" variant="outline" icon="i-uil-copy"
        :aria-label="t('catalog.server.copy', { address: hit.server.address })" @click="copyAddress(hit.server.address)" />
    </UTooltip>
    <UTooltip v-else :text="t(hit.download ? 'catalog.projectActions.downloadLatest' : 'catalog.noVersions')">
      <span class="inline-flex">
        <UButton size="sm" color="neutral" variant="outline" icon="i-uil-download-alt"
          :to="hit.download ?? undefined" :disabled="!hit.download" external no-prefetch
          :aria-label="t('catalog.projectActions.downloadLatest')" />
      </span>
    </UTooltip>
    <UTooltip :text="followLabel">
      <UButton size="sm" icon="i-uil-heart" :color="hit.following ? 'primary' : 'neutral'"
        :variant="hit.following ? 'subtle' : 'outline'" :aria-label="followLabel" :aria-pressed="Boolean(hit.following)"
        :loading="busy" @click="follow" />
    </UTooltip>
    <ProjectCollectionPicker :project="hit" size="sm" />
    <UTooltip :text="t('catalog.projectActions.copyLink')">
      <UButton size="sm" color="neutral" variant="outline" icon="i-uil-link"
        :aria-label="t('catalog.projectActions.copyLink')" @click="copy" />
    </UTooltip>
  </div>
</template>
