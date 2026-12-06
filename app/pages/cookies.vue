<script setup lang="ts">
const { t } = useI18n()
const { ask } = useCookieConsent()
const gtm = Boolean(useRuntimeConfig().public.gtmId)

const COOKIES = [
  { name: 'better-auth.session_token', kind: 'essential', life: 'cookies.life.session' },
  { name: 'spectra_lang', kind: 'functional', life: 'cookies.life.year' },
  { name: 'cf_clearance', kind: 'security', life: 'cookies.life.cloudflare' },
  { name: 'better-auth.two_factor', kind: 'essential', life: 'cookies.life.minutes' },
  ...(gtm
    ? [
        { name: '_ga', kind: 'analytics', life: 'cookies.life.twoYears' },
        { name: '_ga_<ID>', kind: 'analytics', life: 'cookies.life.twoYears' }
      ]
    : [])
]

const STORAGE = [
  { name: 'spectra_cookie_consent', key: 'cookies.storage.consent' }
]

const cleared = ref(false)
const changed = ref(false)

function change() {
  ask()
  cleared.value = false
  changed.value = true
}

function clearLocal() {
  try {
    document.cookie = 'spectra_lang=; Max-Age=0; path=/'
    ask()
    changed.value = false
    cleared.value = true
  }
  catch { /* nie ma czego czyscic */ }
}
</script>

<template>
  <LegalPage section="cookies">
    <section class="mt-10">
      <h2 class="mb-3 text-xl font-semibold tracking-tight">{{ t('cookies.tableTitle') }}</h2>

      <div class="overflow-x-auto rounded-2xl border border-white/10 bg-black/20">
        <table class="w-full min-w-[560px] text-left text-sm">
          <thead class="text-xs text-dimmed">
            <tr class="border-b border-white/10">
              <th class="px-4 py-3 font-medium">{{ t('cookies.colName') }}</th>
              <th class="px-4 py-3 font-medium">{{ t('cookies.colKind') }}</th>
              <th class="px-4 py-3 font-medium">{{ t('cookies.colLife') }}</th>
              <th class="px-4 py-3 font-medium">{{ t('cookies.colWhy') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in COOKIES" :key="row.name" class="border-b border-white/5 last:border-0 align-top">
              <td class="px-4 py-3 font-mono text-xs">{{ row.name }}</td>
              <td class="px-4 py-3 text-xs">{{ t(`cookies.kind.${row.kind}`) }}</td>
              <td class="px-4 py-3 text-xs text-muted">{{ t(row.life) }}</td>
              <td class="px-4 py-3 text-xs/relaxed text-muted">{{ t(`cookies.why.${row.name.replace(/[^a-z0-9]/gi, '_')}`) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 class="mb-3 mt-8 text-xl font-semibold tracking-tight">{{ t('cookies.storageTitle') }}</h2>
      <p v-for="row in STORAGE" :key="row.name" class="text-sm/relaxed text-muted">
        <code class="font-mono text-xs">{{ row.name }}</code> — {{ t(row.key) }}
      </p>

      <div class="mt-8 rounded-2xl border border-white/10 bg-black/20 p-5">
        <h2 class="mb-2 text-lg font-semibold tracking-tight">{{ t('cookies.manageTitle') }}</h2>
        <p class="mb-4 text-sm/relaxed text-muted">{{ t('cookies.manageBody') }}</p>

        <div class="flex flex-wrap items-center gap-3">
          <UButton v-if="gtm" size="sm" color="neutral" variant="subtle" class="rounded-xl" icon="i-pixelarticons-sliders" :label="t('cookies.change')" @click="change" />
          <UButton size="sm" color="neutral" variant="subtle" class="rounded-xl" icon="i-pixelarticons-eraser" :label="t('cookies.clear')" @click="clearLocal" />
          <span v-if="cleared || changed" class="text-sm text-primary" role="status">{{ t(cleared ? 'cookies.cleared' : 'cookies.changed') }}</span>
        </div>
      </div>
    </section>
  </LegalPage>
</template>
