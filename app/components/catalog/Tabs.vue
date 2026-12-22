<script setup lang="ts">
defineProps<{ current?: string, dependsOn?: string }>()

const { t } = useI18n()
const localePath = useLocalePath()
const tabs = [{ type: undefined, prefix: 'search', key: 'search', icon: 'i-uil-search' }, ...ACTIVE_CATALOG_TYPES]

// Plain links rather than a router-driven tab widget: switching type is a
// navigation, and treating it as one keeps every entry a real link that opens
// in a new tab and reads correctly to a crawler.
//
// The types themselves come from the registry the pages read, so a type added
// there appears here without being listed twice.
</script>

<template>
  <nav class="border-b border-panel-line">
    <ul class="flex flex-wrap gap-1.5 pb-4">
      <li v-for="tab in tabs" :key="tab.prefix">
        <NuxtLink
          :to="localePath({ path: `/${tab.prefix}`, query: { dep: tab.type !== 'cosmetic' ? dependsOn || undefined : undefined } })"
          :aria-current="tab.type === current ? 'page' : undefined"
          class="flex h-10 items-center gap-2 whitespace-nowrap rounded-xl border px-4 text-sm transition-colors"
          :class="tab.type === current
            ? 'border-primary/40 bg-primary/10 font-bold text-primary'
            : 'border-panel-line font-medium text-muted hover:border-zinc-600 hover:text-highlighted'"
        >
          <UIcon :name="tab.icon" class="size-4 shrink-0" />
          {{ tab.type ? t(`catalog.${tab.key}.title`) : t('catalog.searchTitle') }}
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
