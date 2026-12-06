<script setup lang="ts">

const config = useRuntimeConfig().public

const src = String(config.umamiSrc || '')
const id = String(config.umamiId || '')

useHead(() => ({
  script: src && id
    ? [{ src, defer: true, 'data-website-id': id, key: 'umami' }]
    : []
}))

// Google Tag Manager, only after the visitor accepts analytics cookies.
const gtm = String(config.gtmId || '')
const { choice } = useCookieConsent()
watch(choice, (value) => {
  const w = window as unknown as { dataLayer?: unknown[] }
  if (value !== 'granted' || !gtm || w.dataLayer) return
  w.dataLayer = []
  // Google's tags expect the arguments object itself, not an array.
  function gtag(..._args: unknown[]) { w.dataLayer!.push(arguments) } // eslint-disable-line prefer-rest-params
  gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' })
  gtag('js', new Date())
  w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`
  document.head.appendChild(script)
}, { immediate: true })
</script>

<template>
  <div class="hidden" />
</template>
