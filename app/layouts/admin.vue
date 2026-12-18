<script setup lang="ts">
import { adminTab } from '~/utils/adminNav'
const route = useRoute()
const localePath = useLocalePath()
const { t } = useI18n()
const { data: staff } = await useFetch('/api/admin/session')
const role = computed(() => staff.value?.role ?? null)
provide('workspace-role', role)
const current = computed(() => route.path.replace(/\/$/, '').endsWith('/admin')
  ? adminTab(role.value, route.query.tab)
  : adminNavCurrent(route.path, route.query))
const queueTotal = ref<number>()
provide('workspace-queue-total', queueTotal)
const items = computed<SideNavItem[]>(() => ADMIN_NAV
  .filter(entry => atLeast({ role: role.value }, entry.need))
  .map(entry => ({
    id: entry.id,
    icon: entry.icon,
    badge: entry.id === 'queue' ? queueTotal.value : undefined,
    label: t(entry.label),
    group: t(entry.group),
    to: localePath(entry.to ?? (entry.id === 'overview' ? '/admin' : `/admin?tab=${entry.id}`)),
  })))
</script>

<template>
  <UiWorkspace admin :items="items" :current="current" :wide="['users', 'catalog', 'posts', 'newsletter', 'decorations', 'audit'].includes(current)">
    <slot />
  </UiWorkspace>
</template>
