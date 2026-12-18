<script setup lang="ts">
const route = useRoute()
const entries = useAccountNav()
const items = computed(() => entries.value.filter(item => item.id !== 'profile'))
const current = computed(() => items.value.find(item => item.to === route.path.replace(/\/$/, ''))?.id ?? '')
</script>

<template>
  <UiWorkspace :items="items" :current="current">
    <slot />
  </UiWorkspace>
</template>
