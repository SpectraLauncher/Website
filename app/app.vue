<script setup lang="ts">
const { t, locale, locales } = useI18n()
const switchLocalePath = useSwitchLocalePath()
const { data: release } = useLauncherVersion()
const route = useRoute()
const inPanel = computed(() => ['account', 'admin'].includes(String(route.meta.layout)))
const workspace = computed(() => String(route.name || '').split('___')[0] !== 'index')

const siteUrl = String(useRuntimeConfig().public.siteUrl).replace(/\/$/, '')

const localeUrl = (code: string) => `${siteUrl}${switchLocalePath(code as 'en' | 'pl') || '/'}`
const canonical = computed(() => localeUrl(locale.value))
const ogLocale = computed(() =>
  (locales.value as { code: string, language: string }[])
    .find(l => l.code === locale.value)?.language.replace('-', '_') || 'en_US'
)

// Falling snow and snow caps from December until Epiphany. Decided once on the
// server so the client hydrates the same classes.
const snowSeason = useState('snow-season', () => {
  const now = new Date()
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6)
})

useHead(() => ({
  htmlAttrs: {
    lang: locale.value,
    class: [workspace.value ? 'dark spectra-workspace' : 'dark', inPanel.value ? 'spectra-panels' : snowSeason.value ? 'snow-season' : ''].join(' ').trim()
  },
  link: [
    { rel: 'canonical', href: canonical.value },
    ...(locales.value as { code: string, language: string }[]).map(l => ({
      rel: 'alternate' as const,
      hreflang: l.language,
      href: localeUrl(l.code)
    })),
    { rel: 'alternate', hreflang: 'x-default', href: localeUrl('en') }
  ]
}))

// The fallback card for pages without their own. og:title and og:description
// are left to inference: setting them here pinned every page that only set a
// title to the home page's text.
defineOgImage('Spectra', {
  title: () => t('meta.title').split(' — ')[0],
  description: () => t('meta.title').split(' — ')[1] ?? t('meta.description')
})

useSeoMeta({
  title: () => t('meta.title'),
  description: () => t('meta.description'),
  ogType: 'website',
  ogSiteName: 'Spectra Launcher',
  ogUrl: () => canonical.value,
  ogLocale: () => ogLocale.value
})

</script>

<style>
.layout-enter-active,
.layout-leave-active {
  transition: opacity 0.16s ease-out;
}
.layout-enter-from,
.layout-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .layout-enter-active, .layout-leave-active { transition: none; }
}
</style>

<template>
  <UApp>
    <!-- min-h-screen alone only stops the page being shorter than the viewport;
         it does not stop the footer sitting wherever the content ended. The
         column plus flex-1 is what pushes it down on a short page, which is most
         of the account pages. Same shape as error.vue. -->
    <div class="overflow-x-clip relative flex min-h-screen flex-col">
      <SiteBanner />
      <div class="flex-1">
        <NuxtLayout>
          <NuxtPage />
        </NuxtLayout>
      </div>

      <SiteFooter />
      <CreateOrganization />
      <CreateCollection />
      <UiConfirmDialog />
      <SiteCookieNotice />
      <SiteAnalytics />
      <SiteSnow v-if="snowSeason && !inPanel" />
    </div>
  </UApp>
</template>
