<script setup lang="ts">
const props = defineProps<{ items: SideNavItem[], current: string }>()
const { t } = useI18n()
const groups = computed(() => groupSideNav(props.items))
defineEmits<{ select: [] }>()
</script>

<template>
  <nav class="workspace-menu" :aria-label="t('workspace.navigation')">
    <div v-for="group in groups" :key="group.title">
      <h2 v-if="group.title">{{ group.title }}</h2>
      <NuxtLink
        v-for="item in group.items"
        :key="item.id"
        :to="item.to"
        :aria-current="item.id === current ? 'page' : 'false'"
        :class="{ selected: item.id === current }"
        @click="$emit('select')"
      >
        <UIcon :name="item.icon" class="size-5 shrink-0" />
        <span>{{ item.label }}</span>
        <span v-if="item.badge" class="workspace-count">{{ item.badge }}</span>
      </NuxtLink>
    </div>
  </nav>
</template>

<style scoped>
.workspace-menu { font-size: .925rem; font-weight: 550; color: var(--ui-text-muted); }
.workspace-menu > div + div { border-top: 1px solid var(--ui-border); margin-top: 15px; padding-top: 10px; }
h2 { color: var(--ui-text-dimmed); font-size: .875rem; font-weight: 650; margin: 10px 12px; }
a { display: flex; align-items: center; gap: 12px; padding: 10px 12px; min-height: 43px; border-radius: 8px; margin-block: 2px; overflow-wrap: anywhere; transition: background .16s, color .16s; }
a:hover { background: var(--color-raised); color: var(--ui-text-highlighted); }
a.selected { background: #1d3842; color: #64dcf8; }
.workspace-count { margin-left: auto; }
</style>
