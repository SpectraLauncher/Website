<script setup lang="ts">
import { usePublishMenu } from '~/composables/usePublishMenu'
const props = defineProps<{ items: SideNavItem[], current: string, admin?: boolean, wide?: boolean }>()
const { t } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const auth = useAuthClient()
const session = useAuthSession()
const me = computed(() => session.value.data?.user as {
  id: string, username?: string, image?: string, name?: string, role?: string
} | undefined)
const catalogOpen = useCatalogOpen()
const visible = computed(() => props.admin || catalogOpen || canModerate(me.value))
const open = ref(false)
const { unread, refresh } = useNotifications()
const publishMenu = usePublishMenu()

watch(() => route.fullPath, () => { open.value = false })
watch([() => me.value?.id, () => route.path], ([id, path], [previous]) => {
  if (import.meta.client && id && (id !== previous || /\/dashboard(?:\/notifications)?\/?$/.test(path))) refresh()
}, { immediate: true })

const explore = computed(() => [
  ...(visible.value ? [{ label: t('nav.decorations'), to: localePath('/decorations') }] : []),
  { label: t('nav.launcher'), to: localePath('/launcher') },
  { label: t('nav.tools'), to: localePath('/tools') },
])
const community = computed(() => [
  ...(visible.value ? [{ label: 'Launcher addons', to: localePath('/addon'), icon: 'i-pixelarticons-add-box' }] : []),
  { label: t('badges.title'), to: localePath('/badges'), icon: 'i-pixelarticons-trophy' },
  { label: 'GitHub', to: 'https://github.com/SpectraLauncher', target: '_blank', icon: 'i-simple-icons-github' },
  { label: 'Discord', to: DISCORD_INVITE, target: '_blank', icon: 'i-simple-icons-discord' },
])
const account = computed(() => [
  [
    ...(me.value?.username ? [{ label: t('nav.account.profile'), icon: 'i-pixelarticons-user', to: localePath(`/u/${me.value.username}`) }] : []),
    { label: t('nav.account.notifications'), icon: 'i-pixelarticons-bell', to: localePath('/dashboard/notifications') },
    { label: t('nav.account.settings'), icon: 'i-pixelarticons-gear', to: localePath('/dashboard/settings') },
  ],
  ...(visible.value ? [publishMenu.value] : []),
  [{ label: t('nav.account.signOut'), icon: 'i-pixelarticons-logout', onSelect: async () => {
    await auth.signOut()
    await navigateTo(localePath('/'))
  } }],
])
</script>

<template>
  <div class="workspace" :class="[admin ? 'admin-workspace' : 'account-workspace', { wide }]">
    <header class="workspace-header">
      <div class="workspace-wrap">
        <USlideover v-model:open="open" side="left" :title="t('workspace.navigation')" :description="t(admin ? 'workspace.admin' : 'workspace.dashboard')">
          <UButton class="workspace-toggle" color="neutral" variant="ghost" size="lg" icon="i-pixelarticons-menu" :aria-label="t('nav.menu')" />
          <template #body>
            <UiWorkspaceMenu :items="items" :current="current" @select="open = false" />
            <nav class="mt-4 grid gap-1 border-t border-default pt-4" :aria-label="t('workspace.site')">
              <NuxtLink v-for="entry in [...explore, ...community]" :key="entry.to" :to="entry.to" :target="'target' in entry ? entry.target : undefined" class="rounded-lg px-3 py-2.5 text-sm hover:bg-raised" @click="open = false">{{ entry.label }}</NuxtLink>
            </nav>
          </template>
        </USlideover>
        <NuxtLink class="workspace-brand" :to="localePath('/')" aria-label="Spectra">
          <img src="/logo-transparent.png" alt="" width="35" height="37">
          <span>Spectra</span>
        </NuxtLink>
        <nav class="workspace-public" :aria-label="t('workspace.site')">
          <NuxtLink v-for="entry in explore" :key="entry.to" :to="entry.to">{{ entry.label }}</NuxtLink>
          <UDropdownMenu :items="community">
            <button type="button">{{ t('nav.community') }} <UIcon name="i-pixelarticons-chevron-down" class="size-4" /></button>
          </UDropdownMenu>
        </nav>
        <nav class="workspace-switch" :aria-label="t('workspace.account')">
          <NuxtLink :class="{ chosen: !admin }" :to="localePath(visible ? '/dashboard' : '/dashboard/settings')">
            <UIcon name="i-pixelarticons-dashboard" />{{ t('workspace.dashboard') }}
          </NuxtLink>
          <NuxtLink v-if="admin || isStaff(me)" :class="{ chosen: admin }" :to="localePath('/admin')">
            <UIcon name="i-pixelarticons-shield" />{{ t('workspace.admin') }}
          </NuxtLink>
        </nav>
        <UDropdownMenu v-if="me" :items="account" :content="{ align: 'end' }" :ui="{ content: 'w-60' }">
          <button type="button" class="workspace-avatar" :aria-label="t('workspace.account')">
            <UAvatar :src="me.image || undefined" :alt="me.name || me.username || t('workspace.account')" size="lg" class="rounded-xl" />
            <span v-if="unread" class="unread" :aria-label="t('workspace.unread')" />
          </button>
        </UDropdownMenu>
      </div>
    </header>
    <div class="workspace-wrap workspace-content">
      <aside class="workspace-sidebar">
        <UiWorkspaceMenu :items="items" :current="current" />
      </aside>
      <main class="min-w-0"><slot /></main>
    </div>
  </div>
</template>

<style src="../../assets/css/workspace.css"></style>
