<script setup lang="ts">
const props = defineProps<{ slug: string }>()
const emit = defineEmits<{ linked: [] }>()

const { t } = useI18n()

interface Match { id: string, title: string, icon: string | null, url: string, fills: string[] }

const match = ref<Match | null>(null)
const busy = ref(false)
const done = ref<string[] | null>(null)
const problem = ref('')
const dismissed = ref(false)

const api = computed(() => `/api/catalog/project/${encodeURIComponent(props.slug)}/modrinth`)

// Asked from the browser only: it reaches Modrinth, and a page render should not wait on that.
onMounted(async () => {
  match.value = (await $fetch<{ match: Match | null }>(api.value).catch(() => null))?.match ?? null
})

async function connect() {
  busy.value = true
  problem.value = ''
  try {
    const res = await $fetch<{ filled: string[] }>(api.value, { method: 'POST', body: { id: match.value!.id } })
    done.value = res.filled
    emit('linked')
  }
  catch (e: any) { problem.value = e?.data?.statusMessage || t('auth.genericError') }
  finally { busy.value = false }
}

const fieldList = (fields: string[]) => fields.map(field => t(`catalog.modrinthMatch.fields.${field}`)).join(', ')
</script>

<template>
  <UAlert
    v-if="done"
    color="success"
    variant="subtle"
    icon="i-simple-icons-modrinth"
    :title="t('catalog.modrinthMatch.linked')"
    :description="done.length ? t('catalog.modrinthMatch.filled', { fields: fieldList(done) }) : undefined"
  />
  <UAlert
    v-else-if="match && !dismissed"
    color="neutral"
    variant="subtle"
    :avatar="match.icon ? { src: match.icon } : undefined"
    :icon="match.icon ? undefined : 'i-simple-icons-modrinth'"
    :title="t('catalog.modrinthMatch.title', { title: match.title })"
    :description="[
      t('catalog.modrinthMatch.hint'),
      match.fills.length ? t('catalog.modrinthMatch.willFill', { fields: fieldList(match.fills) }) : t('catalog.modrinthMatch.nothingToFill'),
      problem,
    ].filter(Boolean).join(' ')"
    :actions="[
      { label: t('catalog.modrinthMatch.link'), icon: 'i-uil-link', loading: busy, onClick: connect },
      { label: t('catalog.modrinthMatch.view'), color: 'neutral', variant: 'ghost', to: match.url, target: '_blank' },
      { label: t('catalog.modrinthMatch.dismiss'), color: 'neutral', variant: 'ghost', onClick: () => { dismissed = true } },
    ]"
  />
</template>
