<script setup lang="ts">
import { whiteReadsOn } from '~~/shared/utils/site-banner'

const { locale } = useI18n()

// Prerendered pages are built without the database, so they ask for it in the browser.
const { data: banner } = useFetch('/api/banner', { key: dataKeys.siteBanner(), server: !import.meta.prerender })

const text = computed(() => (locale.value === 'pl' && banner.value?.textPl) || banner.value?.text)
const ink = computed(() => whiteReadsOn(banner.value?.color ?? '') ? 'text-white' : 'text-black')
</script>

<template>
  <UBanner
    v-if="banner && text"
    class="site-banner sticky top-0"
    :title="text"
    :style="{ backgroundColor: banner.color }"
    :ui="{ container: 'justify-center', left: 'lg:hidden', right: 'hidden', title: ['text-xs sm:text-sm text-center whitespace-normal line-clamp-2', ink] }"
  />
</template>
