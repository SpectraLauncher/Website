<script setup lang="ts">
definePageMeta({ middleware: ['admin', 'decoration-creator'], layout: 'admin' })
useSeoMeta({ title: 'Decorations · Spectra administration' })
const { data, refresh } = await useFetch<{ items: { id: string, username: string, name: string, created: number }[] }>('/api/admin/decorations/creators')
const { data: catalog, refresh: refreshCatalog } = await useFetch('/api/catalog/decorations')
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

<template><div><UiPageHeader title="Decorations" description="Arrange the catalog, publish items and manage approved creators." /><UiPanel class="mb-8 p-6"><h2 class="text-lg font-semibold">Approved creators</h2><p class="mt-2 text-sm leading-relaxed text-muted">Administrators can publish automatically. Approve a creator to give them access to the creator studio.</p><form class="mt-5 flex max-w-lg flex-wrap gap-3" @submit.prevent="approve(username, true)"><UInput v-model="username" placeholder="Spectra username" aria-label="Creator username" class="min-w-0 flex-1" /><UButton type="submit" :loading="busy" :disabled="!username.trim()" label="Approve creator" /></form><p v-if="problem" class="mt-4 text-sm text-red-300" role="alert">{{ problem }}</p><div v-for="creator in data?.items" :key="creator.id" class="mt-4 flex items-center justify-between gap-4 border-t border-panel-line pt-4"><div><p class="text-sm font-semibold">{{ creator.username || creator.name }}</p><p class="mt-1 text-xs text-muted">Approved {{ new Date(Number(creator.created)).toLocaleDateString('en') }}</p></div><UButton color="neutral" variant="subtle" :disabled="busy" size="sm" label="Revoke access" @click="approve(creator.username, false)" /></div><p v-if="!data?.items.length" class="mt-5 text-sm text-muted">No creators have been approved yet.</p></UiPanel><DecorationsAdminBundles :decorations="catalog?.items ?? []" /><DecorationsAdminTags :decorations="catalog?.items ?? []" @changed="refreshCatalog()" /><DecorationsPublisher /></div></template>
