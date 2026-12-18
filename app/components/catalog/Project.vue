<script setup lang="ts">
import type { CatalogProjectData, GalleryImage } from '~/types/catalog'

const props = defineProps<{
  project: CatalogProjectData
  backTo: string
  backLabel: string
  icon: string
  tab?: string
  /** Set by the address /<type>/<slug>/version/<id>. */
  versionId?: string
  gallery?: GalleryImage[]
}>()

const { t, locale } = useI18n()
const localePath = useLocalePath()
const session = useAuthSession()

const body = computed(() => renderMarkdown(props.project.description))
const count = (n: number) => new Intl.NumberFormat(locale.value).format(n)

// The settings area answers 404 to anybody with no rights on the project, so
// asking it is both the check and the answer.
//
// The session resolves after the first render, so this has to watch the account
// as well as the project: asked once while the session was still loading, it
// answered "not signed in" and never asked again, and the owner of the project
// never saw the button.
const account = computed(() => (session.value.data?.user as { id?: string } | undefined)?.id ?? '')

const request = useRequestFetch()

const { data: editor } = await useAsyncData(
  dataKeys.projectEditable(props.project.id),
  async () => {
    if (session.value.isPending || !account.value) return null

    try {
      return await request<{ permissions: string[] }>(
        `/api/catalog/project/${encodeURIComponent(props.project.slug)}/editor`)
    }
    catch { return null }
  },
  { watch: [() => props.project.id, account, () => session.value.isPending] },
)

const canEdit = computed(() => Boolean(editor.value?.permissions.length))

// The one file somebody actually wants. A project whose newest version has no
// primary file has nothing to offer behind a download button, so there is none.
const latest = computed(() => props.project.versions[0] ?? null)
const primaryFile = computed(() =>
  latest.value?.files.find(file => file.primary) ?? latest.value?.files[0] ?? null)

const gallery = computed(() => props.gallery ?? [])

// The version the address names, if it names one. An id nobody has falls back
// to the list rather than to an empty page.
const openVersion = computed(() =>
  props.project.versions.find(version => version.id === props.versionId) ?? null)

// To add a tab: one entry here and one branch in the body below. `shown` keeps a
// tab out of the row when it would open on nothing.
const TABS = [
  { id: 'description', shown: true },
  { id: 'gallery', shown: computed(() => gallery.value.length > 0) },
  { id: 'changelog', shown: computed(() => props.project.versions.some(v => v.changelog)) },
  { id: 'versions', shown: computed(() => props.project.versions.length > 0) },
  { id: 'moderation', shown: computed(() => canEdit.value) },
]

const tabs = computed(() => TABS
  .filter(tab => (typeof tab.shown === 'boolean' ? tab.shown : tab.shown.value))
  .map(tab => ({
    id: tab.id,
    path: localePath(tab.id === 'description'
      ? props.project.path
      : `${props.project.path}/${tab.id}`),
  })))

const current = computed(() => {
  const wanted = props.tab || 'description'
  return tabs.value.some(tab => tab.id === wanted) ? wanted : 'description'
})

const followCount = ref(props.project.follows)
const following = ref(Boolean(props.project.following))
const followBusy = ref(false)

watch(() => props.project.id, () => {
  followCount.value = props.project.follows
  following.value = Boolean(props.project.following)
})

async function toggleFollow() {
  if (!session.value.data) return await navigateTo(localePath('/auth/login'))

  const next = !following.value
  followBusy.value = true
  try {
    await $fetch(`/api/catalog/project/${encodeURIComponent(props.project.slug)}/follow`, {
      method: next ? 'POST' : 'DELETE',
    })
    following.value = next
    followCount.value += next ? 1 : -1
  }
  catch { /* the count is cosmetic; a failure leaves it as it was */ }
  finally { followBusy.value = false }
}
</script>

<template>
  <div>
    <NuxtLink
      :to="localePath(backTo)"
      class="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-highlighted"
    >
      <UIcon name="i-uil-arrow-left" class="size-4" />
      {{ backLabel }}
    </NuxtLink>

    <UiPanel class="mt-4 overflow-hidden">
      <ProjectBackdrop :banner="project.banner" />

      <header class="flex flex-wrap items-start gap-5 p-5 sm:p-6">
        <span class="grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl border border-raised-line bg-raised">
          <img v-if="project.icon" :src="project.icon" alt="" class="size-full object-cover">
          <UIcon v-else :name="icon" class="size-10 text-dimmed" />
        </span>

        <div class="min-w-0 flex-1 basis-72">
          <h1 class="text-3xl font-extrabold tracking-tight text-highlighted">{{ project.title }}</h1>
          <p class="mt-2 max-w-2xl text-pretty text-muted">{{ project.summary }}</p>

          <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-dimmed">
            <span class="inline-flex items-center gap-1.5">
              <UIcon name="i-uil-download-alt" class="size-4" />
              {{ t('catalog.downloads', { n: count(project.downloads) }) }}
            </span>
            <span class="inline-flex items-center gap-1.5">
              <UIcon name="i-uil-heart" class="size-4" />
              {{ t('catalog.follows', { n: count(followCount) }) }}
            </span>
            <ProjectReportButton item-type="project" :item-id="project.id" size="xs" />
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="project.type === 'addon'"
            size="lg"
            color="primary"
            icon="i-uil-download-alt"
            :label="t('catalog.installInSpectra')"
            :to="primaryFile ? addonInstallLink(project.slug) : undefined"
            :disabled="!primaryFile"
            external
          />
          <!-- A project that ships for several game versions or loaders offers
               the choice here rather than making somebody read the table. -->
          <ProjectDownloadPicker
            v-if="primaryFile"
            :versions="project.versions"
            :path="project.path"
            :fallback-file-id="primaryFile.id"
          />
          <UTooltip v-else :text="t('catalog.noReleaseYet')">
            <UButton
              size="lg"
              color="primary"
              variant="subtle"
              icon="i-uil-download-alt"
              :label="t('catalog.download')"
              disabled
            />
          </UTooltip>
          <UButton
            size="lg"
            :variant="following ? 'subtle' : 'outline'"
            :color="following ? 'primary' : 'neutral'"
            icon="i-uil-heart"
            :label="t(following ? 'catalog.following' : 'catalog.follow')"
            :loading="followBusy"
            :aria-pressed="following"
            @click="toggleFollow"
          />
          <UButton
            v-if="canEdit"
            size="lg"
            variant="subtle"
            color="neutral"
            icon="i-uil-edit"
            :label="t('catalog.editProject')"
            :to="localePath(`${project.path}/settings`)"
          />
        </div>
      </header>

      <nav class="flex gap-1 overflow-x-auto border-t border-raised-line px-3">
        <NuxtLink
          v-for="entry in tabs"
          :key="entry.id"
          :to="entry.path"
          class="shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-sm transition-colors"
          :class="current === entry.id
            ? 'border-primary font-bold text-highlighted'
            : 'border-transparent font-semibold text-muted hover:text-highlighted'"
        >
          {{ t(`catalog.tabs.${entry.id}`) }}
        </NuxtLink>
      </nav>
    </UiPanel>

    <div class="mt-5 grid gap-5 lg:grid-cols-[1fr_320px] lg:items-start">
      <div class="flex min-w-0 flex-col gap-5">
        <template v-if="current === 'description'">
          <slot name="lead" />

          <ProjectDisclosures :disclosures="project.disclosures" />

          <!-- eslint-disable-next-line vue/no-v-html -- markdown-it runs with html:false -->
          <UiPanel v-if="project.description">
            <article class="prose prose-invert max-w-none p-5 sm:p-6 prose-a:text-primary" v-html="body" />
          </UiPanel>
          <UiPanel v-else class="p-6 text-sm text-dimmed">
            {{ t('catalog.noDescription') }}
          </UiPanel>
        </template>

        <ProjectGallery v-else-if="current === 'gallery'" :gallery="gallery" />
        <ProjectChangelog v-else-if="current === 'changelog'" :versions="project.versions" />

        <template v-else-if="current === 'versions'">
          <ProjectVersionDetail
            v-if="openVersion"
            :version="openVersion"
            :path="project.path"
            :project-title="project.title"
            :environment="project.environment"
            :can-edit="canEdit"
          />
          <ProjectVersionList
            v-else
            :versions="project.versions"
            :path="project.path"
            :can-edit="canEdit"
          />
        </template>

        <template v-else-if="current === 'moderation'">
          <ProjectMembers :slug="project.slug" />
          <ProjectModeration :slug="project.slug" />
        </template>

        <ProjectComments v-if="current === 'description'" :slug="project.slug" />
      </div>

      <div class="flex min-w-0 flex-col gap-4">
        <slot name="sidebar" />
        <ProjectSidebar :project="project" />
        <ProjectDependents :dependents="project.dependents ?? []" />
      </div>
    </div>
  </div>
</template>
