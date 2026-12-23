<script setup lang="ts">
const props = defineProps<{ server?: boolean }>()

const { t } = useI18n()
const localePath = useLocalePath()
const session = useAuthSession()

const FILE_TYPES = PROJECT_CATALOG_TYPES.filter(hasVersions)
const type = ref<string>(props.server ? 'server' : FILE_TYPES[0]!)
const draft = ref(serverDraft())
const words = (key: string) => t(`create.${props.server ? 'server' : 'project'}.${key}`)
const title = ref('')
const slug = ref('')
const slugField = useTemplateRef('slugField')
const owner = ref('me')
const visibility = ref<string>('public')
const summary = ref('')
const authorship = ref(false)

const icon = ref<File | null>(null)
const iconPreview = ref<string | null>(null)

const busy = ref(false)
const problem = ref('')

watch(title, value => slugField.value?.follow(value))

watch(icon, (file, _old, onCleanup) => {
  iconPreview.value = file ? URL.createObjectURL(file) : null
  const url = iconPreview.value
  onCleanup(() => { if (url) URL.revokeObjectURL(url) })
})

const organizations = ref<Array<{ id: string, name: string, logo?: string | null }>>([])
onMounted(async () => {
  try {
    organizations.value = (await $fetch<{ organizations: typeof organizations.value }>('/api/org/mine')).organizations
  }
  catch { organizations.value = [] }
})

const types = computed(() => FILE_TYPES.map(value => ({
  value,
  icon: CATALOG_TYPES.find(entry => entry.type === value)?.icon ?? 'i-uil-box',
  label: t(`catalog.admin.types.${value}`),
})))

const me = computed(() => session.value.data?.user as { name?: string, username?: string, image?: string | null } | undefined)

// Every owner shows the face it will have on the project page: the account's
// avatar, or the organization's logo. A letter stands in when there is none.
const ownerOptions = computed(() => [
  {
    value: 'me',
    label: me.value?.username || me.value?.name || t('create.project.ownerSelf'),
    suffix: t('create.project.ownerSelf'),
    avatar: { src: me.value?.image || undefined, alt: me.value?.username || me.value?.name || '' },
  },
  ...organizations.value.map(org => ({
    value: org.id,
    label: org.name,
    suffix: t('create.project.ownerOrg'),
    avatar: { src: org.logo || undefined, alt: org.name },
  })),
])
const chosenOwner = computed(() => ownerOptions.value.find(option => option.value === owner.value))

const visibilityOptions = computed(() => VISIBILITIES.map(value => ({ value, label: t(`create.visibility.${value}`) })))

const ready = computed(() =>
  Boolean(title.value.trim()) && Boolean(slug.value) && !slugProblem(slug.value) && authorship.value
  && (!props.server || !serverProblem(serverBody(draft.value) as Partial<ServerInfo>)))

function pickIcon(event: Event) {
  const input = event.target as HTMLInputElement
  icon.value = input.files?.[0] ?? null
  input.value = ''
}

async function create() {
  if (!ready.value || busy.value) return
  busy.value = true
  problem.value = ''

  try {
    const { project } = await $fetch<{ project: { slug: string, path: string } }>('/api/catalog/projects', {
      method: 'POST',
      body: {
        type: type.value,
        title: title.value.trim(),
        slug: slug.value,
        orgId: owner.value === 'me' ? undefined : owner.value,
        visibility: visibility.value,
        summary: summary.value.trim(),
        authorship: true,
        server: props.server ? serverBody(draft.value) : undefined,
      },
    })

    // The project exists from here on; a refused icon is something to fix in its
    // settings, not a reason to keep the author on a form that already worked.
    if (icon.value) {
      await $fetch(`/api/catalog/project/${encodeURIComponent(project.slug)}/icon`, {
        method: 'POST',
        body: await icon.value.arrayBuffer(),
        headers: { 'content-type': icon.value.type },
      }).catch(() => {})
    }

    await navigateTo(localePath(`${project.path}/settings`))
  }
  catch (e: any) {
    problem.value = e?.data?.statusMessage || t('auth.genericError')
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <UiPageHeader :title="words('title')" :description="words('lead')" />

    <form class="flex flex-col gap-7 rounded-2xl border border-panel-line bg-panel p-5 sm:p-7" @submit.prevent="create">
      <UAlert
        v-if="problem"
        color="error"
        variant="subtle"
        class="rounded-xl"
        icon="i-uil-exclamation-triangle"
        :description="problem"
      />

      <fieldset v-if="!server" class="flex flex-col gap-2.5">
        <legend class="mb-2.5 text-sm font-medium text-default">{{ t('create.project.type') }}</legend>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label
            v-for="option in types"
            :key="option.value"
            class="flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/60"
            :class="type === option.value
              ? 'border-primary/50 bg-primary/10 text-highlighted'
              : 'border-raised-line bg-raised text-muted hover:border-white/20 hover:text-default'"
          >
            <input v-model="type" type="radio" name="type" :value="option.value" class="sr-only">
            <UIcon :name="option.icon" class="size-5 shrink-0" :class="type === option.value ? 'text-primary' : 'text-dimmed'" />
            <span class="truncate">{{ option.label }}</span>
          </label>
        </div>
      </fieldset>

      <div class="flex flex-col gap-5 sm:flex-row sm:items-start">
        <div class="flex shrink-0 flex-col items-center gap-2 self-start">
        <label class="group flex cursor-pointer flex-col items-center gap-2">
          <span class="text-sm font-medium text-default sm:sr-only">{{ t('create.project.icon') }}</span>
          <span
            class="relative grid size-24 place-items-center overflow-hidden rounded-2xl border border-dashed border-raised-line bg-raised transition-colors group-hover:border-primary/60 group-has-[:focus-visible]:ring-2 group-has-[:focus-visible]:ring-primary/60"
            :class="iconPreview && 'border-solid'"
          >
            <img v-if="iconPreview" :src="iconPreview" alt="" class="size-full object-cover">
            <span v-else class="flex flex-col items-center gap-1 text-dimmed transition-colors group-hover:text-default">
              <UIcon name="i-uil-image-plus" class="size-6" />
              <span class="text-[11px] font-semibold">{{ t('create.project.icon') }}</span>
            </span>
          </span>
          <input type="file" :accept="acceptAttribute(MOVING_IMAGE_TYPES)" class="sr-only" @change="pickIcon">
        </label>
        <UButton
          v-if="icon"
          size="xs"
          color="neutral"
          variant="ghost"
          :label="t('create.project.iconRemove')"
          @click="icon = null"
        />
        </div>

        <div class="flex min-w-0 flex-1 flex-col gap-4">
          <UFormField :label="t('create.project.name')" required>
            <UInput
              v-model="title"
              size="lg"
              :maxlength="64"
              :placeholder="t('create.project.namePlaceholder')"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>
          <UiSlugField
            ref="slugField"
            v-model="slug"
            :label="t('create.project.url')"
            :prefix="`usespectra.app/${TYPE_PREFIX[type as ProjectType]}/`"
          />
          <UiUploadHint id="projectIcon" />
        </div>
      </div>

      <div class="grid gap-5 sm:grid-cols-2">
        <UFormField :label="words('owner')" :help="words('ownerHint')">
          <USelectMenu
            v-model="owner"
            :items="ownerOptions"
            value-key="value"
            :avatar="chosenOwner?.avatar"
            :search-input="false"
            size="lg"
            class="w-full"
          >
            <template #item-trailing="{ item }">
              <span class="text-xs text-dimmed">{{ item.suffix }}</span>
            </template>
          </USelectMenu>
        </UFormField>

        <UFormField :label="t('create.project.visibility')" :help="t(`create.visibilityHint.${visibility}`)">
          <UiChoiceRow v-model="visibility" :options="visibilityOptions" />
        </UFormField>
      </div>

      <UFormField :label="t('create.project.summary')" :help="t('create.project.summaryHint')">
        <UTextarea
          v-model="summary"
          autoresize
          :rows="2"
          :maxlength="256"
          :placeholder="words('summaryPlaceholder')"
          class="w-full"
        />
      </UFormField>

      <div v-if="server" class="border-t border-panel-line pt-5">
        <h2 class="mb-1 text-lg font-semibold">{{ t('catalog.projectTabs.server') }}</h2>
        <p class="mb-5 text-sm text-muted">{{ t('catalog.settingsHint.server') }}</p>
        <ProjectServerForm v-model="draft" />
      </div>

      <div class="flex flex-col gap-4 border-t border-panel-line pt-5">
        <p v-if="!server" class="flex items-start gap-2 text-sm text-muted">
          <UIcon name="i-uil-shield-question" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {{ t('catalog.modgradeReview.newProject') }}
        </p>

        <label class="flex cursor-pointer items-start gap-3">
          <input v-model="authorship" type="checkbox" class="mt-0.5 size-4 shrink-0 accent-primary">
          <span class="text-sm/relaxed text-muted">{{ words('authorship') }}</span>
        </label>

        <div class="flex flex-wrap items-center gap-3">
          <p class="min-w-0 flex-1 basis-60 text-xs text-dimmed">{{ words('laterHint') }}</p>
          <UButton
            type="submit"
            size="lg"
            icon="i-uil-plus"
            :disabled="!ready"
            :loading="busy"
            :label="words('submit')"
          />
        </div>
      </div>
    </form>
  </div>
</template>
