<script setup lang="ts">
const { t } = useI18n()
const localePath = useLocalePath()
const session = useAuthSession()
const catalogOpen = useCatalogOpen()
const userId = computed(() => session.value.data?.user?.id)
const signIn = { path: localePath('/auth/login'), query: { next: `${localePath('/creators')}#apply` } }
const projects = localePath('/dashboard/projects')
const steps = ['connect', 'import', 'publish'] as const

const projectUrl = ref('')
const note = ref('')
const sending = ref(false)
const problem = ref('')
const { data, status, error, execute, clear } = useFetch('/api/me/creator-application', {
  server: false,
  immediate: false,
})

watch(userId, (id) => {
  clear()
  if (id) void execute()
}, { immediate: true })

async function submit() {
  const applicant = userId.value
  if (!applicant || sending.value) return
  sending.value = true
  problem.value = ''
  try {
    const application = await $fetch('/api/me/creator-application', {
      method: 'POST',
      body: { projectUrl: projectUrl.value, note: note.value },
    })
    if (userId.value === applicant) data.value = application
  }
  catch (failure) {
    const issue = failure as { statusCode?: number, data?: { data?: { field?: string } } }
    if (issue.statusCode === 401) return await navigateTo(signIn)
    const field = issue.data?.data?.field
    problem.value = field === 'projectUrl' ? 'invalidUrl'
      : field === 'note' ? 'invalidNote'
        : issue.statusCode === 429 ? 'rateLimit' : 'error'
  }
  finally {
    sending.value = false
  }
}

useSeoMeta({
  title: () => t('creators.metaTitle'),
  description: () => t('creators.metaDescription'),
})
defineOgImage('Spectra', { title: () => t('creators.metaTitle'), description: () => t('creators.metaDescription') })
useSchemaOrg([defineWebPage(), defineBreadcrumb({
  itemListElement: [{ name: 'Spectra', item: localePath('/') }, { name: t('creators.nav') }],
})])
</script>

<template>
  <AeroPage>
    <main>
      <AeroSky tag="section" tone="night" :stars="42" class="creator-hero" aria-labelledby="creator-title">
        <div class="aero-wrap hero-inner">
          <div class="hero-copy">
            <h1 id="creator-title" class="aero-display">{{ t('creators.title') }}</h1>
            <p class="aero-lede">{{ t('creators.intro') }}</p>
            <div class="hero-actions">
              <AeroButton href="#apply" variant="primary" icon="i-uil-arrow-right">{{ t('creators.apply.cta') }}</AeroButton>
              <AeroButton href="#import" variant="ghost" icon="i-simple-icons-modrinth">{{ t('creators.import.cta') }}</AeroButton>
            </div>
          </div>
          <img class="hero-image" src="/catalog-scenes/redwood-canopy.webp" alt="" width="1200" height="675" fetchpriority="high">
        </div>
      </AeroSky>

      <div class="aero-wrap creator-content">
        <section id="import" class="import-section" aria-labelledby="creator-import-title">
          <h2 id="creator-import-title" class="aero-headline">{{ t('creators.import.title') }}</h2>
          <p class="aero-lede">{{ t('creators.import.intro') }}</p>
          <ol class="steps">
            <li v-for="(step, index) in steps" :key="step">
              <span class="step-number" aria-hidden="true">{{ index + 1 }}</span>
              <div>
                <h3>{{ t(`creators.import.steps.${step}.title`) }}</h3>
                <p>{{ t(`creators.import.steps.${step}.body`) }}</p>
              </div>
            </li>
          </ol>
          <AeroButton v-if="catalogOpen" :to="projects" variant="ghost" icon="i-uil-arrow-right">{{ t('creators.import.openProjects') }}</AeroButton>
        </section>

        <AeroPanel id="apply" tag="section" pad="lg" aria-labelledby="creator-application-title">
          <h2 id="creator-application-title" class="aero-title">{{ t('creators.apply.title') }}</h2>
          <p class="aero-muted application-intro">{{ t('creators.apply.intro') }}</p>
          <ClientOnly>
            <p v-if="data?.submitted" class="application-status" role="status">{{ t('creators.apply.received') }}</p>
            <p v-else-if="session.isPending || (userId && status === 'pending')" class="aero-muted" role="status">{{ t('creators.apply.loading') }}</p>
            <template v-else-if="!userId">
              <p class="aero-muted">{{ t('creators.apply.account') }}</p>
              <AeroButton :to="signIn" variant="violet" icon="i-uil-sign-in-alt">{{ t('creators.apply.signIn') }}</AeroButton>
            </template>
            <form v-else class="application-form" @submit.prevent="submit">
              <UFormField :label="t('creators.apply.projectUrl')" :hint="t('creators.apply.projectHint')" required>
                <UInput v-model="projectUrl" class="w-full" type="url" name="projectUrl" placeholder="https://…" maxlength="500" required />
              </UFormField>
              <UFormField :label="t('creators.apply.note')">
                <UTextarea v-model="note" class="w-full" name="note" :rows="3" :maxlength="1000" :placeholder="t('creators.apply.noteHint')" />
              </UFormField>
              <p v-if="problem || error" class="text-sm text-error" role="alert">{{ t(`creators.apply.${problem || 'statusError'}`) }}</p>
              <p class="aero-muted privacy-note">
                {{ t('creators.apply.privacyNote') }} <NuxtLink :to="localePath('/privacy')" class="underline">{{ t('privacy.title') }}</NuxtLink>
              </p>
              <AeroButton type="submit" variant="violet" :disabled="sending || !projectUrl.trim()">{{ t(sending ? 'creators.apply.sending' : 'creators.apply.submit') }}</AeroButton>
            </form>
            <template #fallback>
              <AeroButton :to="signIn" variant="violet" icon="i-uil-sign-in-alt">{{ t('creators.apply.signIn') }}</AeroButton>
            </template>
          </ClientOnly>
        </AeroPanel>
      </div>
    </main>
  </AeroPage>
</template>

<style scoped>
.creator-hero { padding-block: clamp(7rem, 13vw, 11rem) clamp(2.5rem, 7vw, 5rem); }
.hero-inner { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); align-items: center; gap: clamp(1.75rem, 5vw, 4rem); }
.hero-copy { display: grid; gap: 1.25rem; }
.hero-copy .aero-display { font-size: clamp(2.55rem, 5.2vw, 4.65rem); }
.hero-actions { display: flex; flex-wrap: wrap; gap: 0.65rem; }
.hero-actions :deep(.aero-btn) { white-space: normal; }
.hero-image { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border: 1px solid var(--aero-line); border-radius: var(--aero-r-xl); box-shadow: 0 24px 60px -28px #000; }
.creator-content { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); align-items: start; gap: clamp(1.75rem, 5vw, 4rem); padding-block: 3rem 5rem; }
.import-section, #apply { scroll-margin-top: 6rem; min-width: 0; }
.import-section { display: grid; justify-items: start; gap: 1rem; }
.steps { display: grid; gap: 1rem; padding: 0; margin: 0.5rem 0; list-style: none; }
.steps li { display: grid; grid-template-columns: 2rem 1fr; gap: 0.8rem; align-items: start; }
.step-number { display: grid; place-items: center; width: 2rem; height: 2rem; border: 1px solid var(--aero-line); border-radius: 0.6rem; color: var(--aero-accent); font-weight: 650; }
.steps h3 { margin: 0 0 0.2rem; font-weight: 700; }
.steps p { margin: 0; color: var(--aero-muted); }
.application-intro { margin: 0.6rem 0 1.1rem; }
.application-form { display: grid; gap: 1rem; }
.privacy-note { font-size: 0.875rem; }
.application-status { color: #8ff0bd; }
@media (max-width: 760px) {
  .hero-inner, .creator-content { grid-template-columns: minmax(0, 1fr); }
  .hero-image { aspect-ratio: 16 / 9; }
}
</style>
