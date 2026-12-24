<script setup lang="ts">
const { t, locale } = useI18n()
const localePath = useLocalePath()
const roadmap = useRuntimeConfig().public.roadmapUrl

const { data } = await useFetch('/api/launcher/changelog')
const releases = computed(() => (data.value ?? []).map(release => ({ ...release, html: renderMarkdown(release.body) })))

const when = (date: string | null) => date
  ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date))
  : ''

useSeoMeta({ title: () => t('changelog.title'), description: () => t('changelog.lead') })
defineOgImage('Spectra', { title: () => t('changelog.title'), description: () => t('changelog.lead') })
useSchemaOrg([
  defineBreadcrumb({
    itemListElement: [
      { name: 'Spectra', item: localePath('/') },
      { name: t('nav.launcher'), item: localePath('/launcher') },
      { name: t('changelog.title') },
    ],
  }),
])
</script>

<template>
  <UiPageShell width="max-w-5xl">
    <UiPageHeader :title="t('changelog.title')" :description="t('changelog.lead')">
      <UButton v-if="roadmap" :to="localePath('/roadmap')" color="neutral" variant="ghost" icon="i-uil-map" :label="t('roadmap.title')" />
      <UButton :to="localePath('/launcher')" color="neutral" variant="subtle" icon="i-uil-download-alt" :label="t('changelog.download')" />
    </UiPageHeader>

    <article
      v-for="(release, i) in releases"
      :id="`v${release.version}`"
      :key="release.version"
      class="grid scroll-mt-24 gap-x-10 gap-y-4 border-t border-default py-10 md:grid-cols-[180px_minmax(0,1fr)]"
    >
      <header class="self-start md:sticky md:top-below-nav">
        <h2 class="flex items-center gap-2 text-xl font-bold tracking-tight text-highlighted">
          <a :href="`#v${release.version}`" class="hover:text-primary">{{ release.version }}</a>
          <UBadge v-if="!i" variant="subtle" :label="t('changelog.latest')" />
        </h2>
        <time v-if="release.date" :datetime="release.date" class="mt-1 block text-sm text-muted">{{ when(release.date) }}</time>
      </header>
      <!-- eslint-disable-next-line vue/no-v-html -- cleaned in renderMarkdown -->
      <div class="prose max-w-[75ch]" lang="en" v-html="release.html" />
    </article>

    <p v-if="!releases.length" class="border-t border-default py-10 text-muted">{{ t('changelog.failed') }}</p>

    <UButton :to="`${GITHUB_REPO}/releases`" target="_blank" color="neutral" variant="link" icon="i-simple-icons-github" class="px-0" :label="t('changelog.github')" />
  </UiPageShell>
</template>
