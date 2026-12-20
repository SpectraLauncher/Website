<script setup lang="ts">
import type { Decoration } from '~~/shared/utils/decorations'
definePageMeta({ middleware: ['admin', 'decoration-creator'], layout: 'admin' })
useSeoMeta({ title: 'Decorations · Spectra administration' })
const route = useRoute()
const router = useRouter()
const tabs = [
  { value: 'list', label: 'Decorations', icon: 'i-uil-web-grid' },
  { value: 'review', label: 'Review', icon: 'i-uil-check-circle' },
  { value: 'import', label: 'Add', icon: 'i-uil-upload' },
  { value: 'bundles', label: 'Bundles', icon: 'i-uil-archive' },
  { value: 'codes', label: 'Codes', icon: 'i-uil-gift' },
  { value: 'creators', label: 'Creators', icon: 'i-uil-users-alt' },
]
const tab = ref(tabs.some(entry => entry.value === route.query.tab) ? String(route.query.tab) : 'list')
const { data: catalog, refresh: refreshCatalog } = await useFetch<{ items: Decoration[] }>('/api/admin/decorations')
const { data, refresh } = await useFetch<{ items: { id: string, username: string, name: string, created: number }[] }>('/api/admin/decorations/creators')
const decorations = computed(() => catalog.value?.items ?? [])
watch(tab, (value) => {
  router.replace({ query: { ...route.query, tab: value === 'list' ? undefined : value } })
  if (value === 'list') refreshCatalog()
})
const username = ref('')
const busy = ref(false)
const problem = ref('')
async function approve(name: string, approved: boolean) {
  busy.value = true; problem.value = ''
  try { await $fetch('/api/admin/decorations/creators', { method: 'POST', body: { username: name, approved } }); username.value = ''; await refresh() }
  catch (error: any) { problem.value = error.data?.statusMessage || 'The creator approval could not be updated.' }
  finally { busy.value = false }
}
</script>

<template>
  <div>
    <UiPageHeader title="Decorations" description="Publish decorations, set prices and tags, group them into bundles, make promo codes and choose who can create them." />
    <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="mb-6" />

    <DecorationsAdminCatalog v-if="tab === 'list'" :decorations="decorations" @changed="refreshCatalog()" />

    <div v-else-if="tab === 'review'" class="grid gap-8">
      <section>
        <h2 class="mb-1 text-lg font-semibold">Reports about decorations</h2>
        <p class="mb-4 text-sm text-muted">Only decorations land here; reports about catalog projects stay in the catalog queue.</p>
        <AdminReviewQueue only="reports" scope="decorations" />
      </section>
      <DecorationsAdminCatalog :decorations="decorations" initial-status="draft" @changed="refreshCatalog()" />
    </div>

    <div v-else-if="tab === 'import'" class="grid gap-8">
      <DecorationsAdminImport :existing="decorations.map(item => item.slug)" @changed="refreshCatalog()" />
      <section>
        <h2 class="mb-4 text-lg font-semibold">One decoration from exported files</h2>
        <DecorationsPublisher hide-list />
      </section>
    </div>

    <DecorationsAdminBundles v-else-if="tab === 'bundles'" :decorations="decorations" />

    <DecorationsAdminPromos v-else-if="tab === 'codes'" />

    <UiPanel v-else class="p-6">
      <h2 class="text-lg font-semibold">Approved creators</h2>
      <p class="mt-2 text-sm leading-relaxed text-muted">Administrators can always publish. An approved creator gets the creator studio and can publish their own decorations.</p>
      <form class="mt-5 flex max-w-lg flex-wrap gap-3" @submit.prevent="approve(username, true)">
        <AccountUserInput v-model="username" placeholder="Spectra username" aria-label="Creator username" class="min-w-0 flex-1" :disabled="busy" />
        <UButton type="submit" :loading="busy" :disabled="!username.trim()" label="Approve creator" />
      </form>
      <p v-if="problem" class="mt-4 text-sm text-red-300" role="alert">{{ problem }}</p>
      <div v-for="creator in data?.items" :key="creator.id" class="mt-4 flex items-center justify-between gap-4 border-t border-panel-line pt-4">
        <div>
          <p class="text-sm font-semibold">{{ creator.username || creator.name }}</p>
          <p class="mt-1 text-xs text-muted">Approved {{ new Date(Number(creator.created)).toLocaleDateString('en') }}</p>
        </div>
        <UButton color="neutral" variant="subtle" :disabled="busy" size="sm" label="Revoke access" @click="approve(creator.username, false)" />
      </div>
      <p v-if="!data?.items.length" class="mt-5 text-sm text-muted">No creators have been approved yet.</p>
    </UiPanel>
  </div>
</template>
