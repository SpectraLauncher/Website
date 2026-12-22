<script setup lang="ts">
import type { CollectionSummary } from '~/composables/useProjectCollections'

const props = withDefaults(defineProps<{ project: { id: string, slug: string }, size?: 'sm' | 'lg' }>(), { size: 'lg' })
const { t } = useI18n()
const session = useAuthSession()
const localePath = useLocalePath()
const { collections, holding, loaded, load, setMembership, createAndAdd } = useProjectCollections(toRef(props, 'project'))
const open = ref(false)
const busy = ref(false)
const error = ref(false)
const search = ref('')
const title = ref('')
const creating = ref(false)
const label = (item: CollectionSummary) => item.kind === 'favourites' ? t('collections.favourites') : item.title
const choices = computed(() => collections.value.filter(item => item.kind !== 'followed'
  && label(item).toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase())))

async function run(action: () => Promise<unknown>) {
  busy.value = true
  error.value = false
  try { await action() }
  catch { error.value = true }
  finally { busy.value = false }
}

watch(open, (value) => {
  if (!value) return
  search.value = ''
  title.value = ''
  creating.value = false
  void run(load)
})

async function create() {
  await run(async () => {
    if (await createAndAdd(title.value)) {
      creating.value = false
      search.value = ''
    }
  })
}
</script>

<template>
  <UTooltip v-if="!session.data" :text="t('catalog.projectActions.save')">
    <UButton :to="localePath('/auth/login')" :size="size" color="neutral" variant="outline"
      icon="i-uil-bookmark" :aria-label="t('catalog.projectActions.save')" />
  </UTooltip>
  <UPopover v-else v-model:open="open" :content="{ align: 'end', sideOffset: 8 }">
    <UButton :size="size" :color="holding.length ? 'primary' : 'neutral'" :variant="holding.length ? 'subtle' : 'outline'"
      icon="i-uil-bookmark" :aria-label="t('catalog.projectActions.save')" :title="t('catalog.projectActions.save')" />
    <template #content>
      <div class="w-72 max-w-[calc(100vw-2rem)] space-y-3 p-3">
        <UInput v-model="search" autofocus icon="i-uil-search" :aria-label="t('catalog.projectActions.searchCollections')"
          :placeholder="t('catalog.projectActions.searchCollections')" class="w-full" />
        <p v-if="error" role="alert" class="px-1 text-sm text-error">{{ t('auth.genericError') }}</p>
        <p v-if="!loaded && busy" role="status" class="px-1 text-sm text-muted">{{ t('catalog.loading') }}</p>
        <ul v-else-if="choices.length" class="max-h-52 space-y-1 overflow-y-auto">
          <li v-for="item in choices" :key="item.id" class="rounded-lg px-2 py-1.5 hover:bg-raised">
            <UCheckbox :model-value="holding.includes(item.id)" :label="label(item)" :disabled="busy"
              @update:model-value="value => run(() => setMembership(item.id, value === true))" />
          </li>
        </ul>
        <p v-else-if="!error" class="px-1 text-sm text-muted">{{ t('catalog.projectActions.noCollections') }}</p>
        <form v-if="creating" class="flex flex-wrap gap-2" @submit.prevent="create">
          <UInput v-model="title" autofocus :maxlength="80" :aria-label="t('catalog.projectActions.collectionName')"
            :placeholder="t('catalog.projectActions.collectionName')" class="min-w-0 flex-1" />
          <UButton type="submit" :disabled="!title.trim()" :loading="busy" :label="t('catalog.projectActions.create')" />
        </form>
        <UButton v-else variant="subtle" color="neutral" icon="i-uil-plus" :disabled="busy"
          :label="t('catalog.projectActions.createCollection')" @click="creating = true" />
      </div>
    </template>
  </UPopover>
</template>
