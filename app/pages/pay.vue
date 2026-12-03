<script setup lang="ts">
// Paddle's default payment link. Paddle.js opens the checkout named by ?_ptxn= itself.
definePageMeta({ middleware: 'decorations' })
useSeoMeta({ title: 'Checkout · Spectra', robots: 'noindex' })
const route = useRoute()
const localePath = useLocalePath()
const { available, load } = usePaddleCheckout()
const failed = ref(false)
onMounted(() => { if (available && route.query._ptxn) load().catch(() => { failed.value = true }) })
</script>

<template>
  <UiPageShell width="max-w-xl">
    <h1 class="text-2xl font-semibold">Checkout</h1>
    <p class="mt-3 text-sm leading-relaxed text-muted" role="status">
      {{ failed ? 'The checkout could not load. Check your connection and reload this page.' : route.query._ptxn && available ? 'Opening the secure checkout…' : 'There is nothing to pay here.' }}
    </p>
    <NuxtLink :to="localePath('/decorations')" class="mt-6 inline-block text-sm text-primary underline">Back to decorations</NuxtLink>
  </UiPageShell>
</template>
