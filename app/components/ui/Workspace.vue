<script setup lang="ts">
const props = defineProps<{ items: SideNavItem[], current: string, admin?: boolean }>()
const { t } = useI18n()
const route = useRoute()
const session = useAuthSession()
const me = computed(() => (session.value.data?.user as { id?: string } | undefined)?.id)
const open = ref(false)
const { refresh } = useNotifications()
const currentLabel = computed(() => props.items.find(item => item.id === props.current)?.label)

watch(() => route.fullPath, () => { open.value = false })
watch([me, () => route.path], ([id, path], [previous]) => {
  if (import.meta.client && id && (id !== previous || /\/dashboard(?:\/notifications)?\/?$/.test(path))) refresh()
}, { immediate: true })
</script>

<template>
  <div class="workspace" :class="admin ? 'admin-workspace' : 'account-workspace'">
    <SiteNavbar />
    <div class="workspace-wrap workspace-content">
      <aside class="workspace-sidebar">
        <UiWorkspaceMenu :items="items" :current="current" />
      </aside>
      <main class="min-w-0">
        <USlideover v-model:open="open" side="left" :title="t('workspace.navigation')" :description="t(admin ? 'workspace.admin' : 'workspace.dashboard')">
          <UButton class="workspace-toggle" color="neutral" variant="subtle" icon="i-uil-bars" :label="currentLabel || t('workspace.navigation')" trailing-icon="i-uil-angle-down" />
          <template #body>
            <UiWorkspaceMenu :items="items" :current="current" @select="open = false" />
          </template>
        </USlideover>
        <slot />
      </main>
    </div>
  </div>
</template>

<style src="../../assets/css/workspace.css"></style>
