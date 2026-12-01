<script setup lang="ts">
definePageMeta({ middleware: 'decoration-creator', layout: 'account' })
useSeoMeta({ title: 'Publish decorations · Spectra' })
</script>

<template><div><UiPageHeader title="Creator studio" description="Bring your character ideas to Spectra." /><DecorationsPublisher /></div></template>
