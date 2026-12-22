<script setup lang="ts">
const route = useRoute()
const { t } = useI18n()

const slug = computed(() => String(route.params.slug ?? ''))
const { project, refresh } = useProjectEditor(slug)

const busy = ref(false)
const saved = ref(false)
const problem = ref('')

async function save(body: Record<string, unknown>) {
  busy.value = true
  problem.value = ''
  try {
    await $fetch(`/api/catalog/project/${encodeURIComponent(project.value!.slug)}`, {
      method: 'PATCH',
      body,
    })
    await refresh()
    saved.value = true
    setTimeout(() => (saved.value = false), 4000)
  }
  catch (e: any) {
    problem.value = e?.data?.statusMessage || t('auth.genericError')
  }
  finally { busy.value = false }
}

const license = ref<string | null>(null)
const licenseUrl = ref('')
const source = ref('')

watchEffect(() => {
  if (!project.value) return
  license.value = project.value.license
  licenseUrl.value = project.value.licenseUrl ?? ''
  source.value = project.value.links?.source ?? ''
})

const links = computed(() => ({ ...project.value?.links, source: source.value.trim() }))
const rule = computed(() => licenseProblem({ license: license.value, licenseUrl: licenseUrl.value, links: links.value }))

const editionPairs = Object.entries(LICENSE_LATER_EDITIONS)
const selectedLicense = computed({
  get: () => editionPairs.find(([, later]) => later === license.value)?.[0] ?? license.value,
  set: (value: string | null) => { license.value = value },
})
const laterEdition = computed(() => editionPairs.find(([base]) => base === selectedLicense.value)?.[1] ?? null)
const licenseOptions = LICENSES.map(value => ({ value, label: value.replace(/-only$/, '') }))
</script>

<template>
  <div class="rounded-2xl border border-panel-line bg-panel p-6">
    <h2 class="mb-1 text-lg font-semibold">{{ t('catalog.projectTabs.license') }}</h2>
    <i18n-t keypath="catalog.settingsHint.license" tag="p" scope="global" class="mb-5 max-w-prose text-sm leading-relaxed text-muted">
      <template #guide>
        <NuxtLink
          to="https://usespectra.app/news/choosing-a-license-for-your-minecraft-project"
          external
          class="font-medium text-primary underline underline-offset-2"
        >{{ t('catalog.settingsHint.licenseGuide') }}</NuxtLink>
      </template>
    </i18n-t>

    <UAlert
      v-if="problem"
      color="error"
      variant="subtle"
      class="mb-4 rounded-2xl"
      icon="i-uil-exclamation-triangle"
      :description="problem"
    />

    <div class="space-y-4">
      <UFormField :label="t('catalog.license')">
        <USelect
          v-model="selectedLicense"
          :items="licenseOptions"
          value-key="value"
          :placeholder="t('catalog.admin.license')"
          class="w-full"
        />
      </UFormField>

      <fieldset v-if="laterEdition">
        <legend class="mb-2 text-sm font-medium">{{ t('catalog.laterEditions.title') }}</legend>
        <UCheckbox
          :model-value="license === laterEdition"
          :label="t('catalog.laterEditions.allow')"
          :description="t('catalog.laterEditions.description')"
          @update:model-value="license = $event === true ? laterEdition : selectedLicense"
        />
      </fieldset>

      <UFormField :label="t('catalog.licenseUrl')" :help="t('catalog.settingsHint.licenseUrl')">
        <UInput v-model="licenseUrl" class="w-full" placeholder="https://" />
      </UFormField>

      <UFormField v-if="needsSource(license)" :label="t('catalog.sourceCode')" :help="t('catalog.settingsHint.sourceCode')">
        <UInput v-model="source" class="w-full" placeholder="https://github.com/you/project" />
      </UFormField>

      <p v-if="rule" class="text-sm text-warning">{{ t(`catalog.licenseProblems.${rule}`) }}</p>
    </div>

    <div class="mt-5 flex items-center gap-3">
      <UButton
        class="rounded-xl"
        :label="t('account.save')"
        :loading="busy"
        :disabled="Boolean(rule)"
        @click="save({ license, licenseUrl, links })"
      />
      <span v-if="saved" class="text-sm text-primary">{{ t('account.saved') }}</span>
    </div>
  </div>
</template>
