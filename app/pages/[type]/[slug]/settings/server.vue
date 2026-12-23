<script setup lang="ts">
const route = useRoute()
const { t } = useI18n()

const slug = computed(() => String(route.params.slug ?? ''))
const { project, refresh } = useProjectEditor(slug)

const form = ref(serverDraft())
watch(project, (value) => {
  if (value) form.value = serverDraft(value.meta?.server as ServerInfo | undefined, value.gameVersions)
}, { immediate: true })

const busy = ref(false)
const saved = ref(false)
const problem = ref('')

async function save() {
  busy.value = true
  problem.value = ''
  try {
    await $fetch(`/api/catalog/project/${encodeURIComponent(project.value!.slug)}`, {
      method: 'PATCH',
      body: { server: serverBody(form.value) },
    })
    await refresh()
    saved.value = true
    setTimeout(() => (saved.value = false), 4000)
  }
  catch (e: any) { problem.value = e?.data?.statusMessage || t('auth.genericError') }
  finally { busy.value = false }
}
</script>

<template>
  <div class="rounded-2xl border border-panel-line bg-panel p-6">
    <h2 class="mb-1 text-lg font-semibold">{{ t('catalog.projectTabs.server') }}</h2>
    <p class="mb-5 text-sm text-muted">{{ t('catalog.settingsHint.server') }}</p>

    <UAlert v-if="problem" color="error" variant="subtle" class="mb-4 rounded-2xl"
      icon="i-uil-exclamation-triangle" :description="problem" />

    <ProjectServerForm v-model="form" />

    <div class="mt-6 flex items-center gap-3">
      <UButton class="rounded-xl" :label="t('account.save')" :loading="busy" @click="save" />
      <span v-if="saved" class="text-sm text-primary">{{ t('account.saved') }}</span>
    </div>
  </div>
</template>
