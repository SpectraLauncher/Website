<script setup lang="ts">
definePageMeta({ middleware: 'catalog-author' })
</script>

<template>
  <UiPageShell width="max-w-3xl">
    <CreateProject server />
  </UiPageShell>
</template>
