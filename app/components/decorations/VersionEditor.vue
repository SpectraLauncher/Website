<script setup lang="ts">
import type { Decoration } from '~~/shared/utils/decorations'
import type { DecorationVersionInput, DecorationVersionPreview, DecorationVersionBundle } from '~~/shared/utils/decoration-version'
import { DEFAULT_DECORATION_PLAYER } from '~~/shared/utils/decoration-player'
import { authoredSide } from '~/lib/decorations/bedrock'
import { readVersionUpload } from '~/lib/decorations/versionUpload'

const props = defineProps<{ item: Decoration }>()
const emit = defineEmits<{ saved: [], busy: [value: boolean] }>()
interface Current { sha512: string, number: string, nextNumber: string, bundle: DecorationVersionBundle, versions: { number: string, changelog: string, created: number, sha512: string }[] }
const current = shallowRef<Current | null>(null)
const selected = shallowRef<File[]>([])
const upload = shallowRef<Awaited<ReturnType<typeof readVersionUpload>>>({})
const ready = shallowRef<DecorationVersionPreview | null>(null)
const removed = ref<string[]>([])
const number = ref(''), changelog = ref(''), authorship = ref(false), outline = ref(false)
const loading = ref(true), busy = ref(false), reading = ref(false), readFailed = ref(false), problem = ref('')
const reloadNeeded = ref(false)
const endpoint = computed(() => `/api/catalog/decorations/${props.item.projectId || props.item.id}/versions`)
const bundleUrl = computed(() => current.value ? `/api/catalog/decorations/files/${current.value.sha512}/bundle.spectra-cosmetic` : '')
const player = computed(() => props.item.previewPlayer || DEFAULT_DECORATION_PLAYER)
const preview = computed(() => ready.value ? { ...props.item, previewBundle: ready.value, allowOutline: ready.value.bundle.allowOutline, channels: ready.value.bundle.files['channels.json'] ?? [], variants: ready.value.bundle.files['variants.json'] ?? [], side: ready.value.bundle.files['geometry.json'] ? authoredSide(ready.value.bundle.files['geometry.json']) : undefined } : null)
const fileNames = computed(() => [...new Set([...Object.keys(current.value?.bundle.files ?? {}), ...Object.keys(upload.value.bundle?.files ?? upload.value.files ?? {})])])
const replaced = (name: string) => Object.hasOwn(upload.value.bundle?.files ?? upload.value.files ?? {}, name)
const absent = (name: string) => removed.value.includes(name) || Boolean(upload.value.bundle && !replaced(name))
const required = computed(() => props.item.slot === 'particles' ? ['particle.json','particle.png'] : props.item.slot === 'cloak' ? ['texture.png'] : ['geometry.json','texture.png'])
const flatModel = computed(() => {
  const file = upload.value.bundle ? upload.value.bundle.files['geometry.json'] : upload.value.files?.['geometry.json'] ?? current.value?.bundle.files['geometry.json']
  const bones = (file as any)?.['minecraft:geometry']?.[0]?.bones
  if (!Array.isArray(bones)) return false
  const cubes = bones.filter(bone => !bone?.name?.startsWith('ref_')).flatMap(bone => Array.isArray(bone?.cubes) ? bone.cubes : [])
  return cubes.length > 0 && cubes.every(cube => Array.isArray(cube?.size) && cube.size.some((size: unknown) => size === 0))
})
watch(flatModel, flat => { if (flat) outline.value = false })
const changed = computed(() => selected.value.length > 0 || removed.value.length > 0 || outline.value !== (current.value?.bundle.allowOutline ?? true))
watch(busy, value => emit('busy', value), { flush: 'sync' })
watch([removed, outline], () => { ready.value = null }, { deep: true })
let generation = 0
onBeforeUnmount(() => { generation++ })
async function loadCurrent() {
  loading.value = true; problem.value = ''; reloadNeeded.value = false
  try {
    current.value = await $fetch<Current>(endpoint.value)
    number.value = current.value.nextNumber
    outline.value = current.value.bundle.allowOutline ?? true
    ready.value = null; removed.value = []; selected.value = []; upload.value = {}
  } catch (error: any) { problem.value = error.data?.statusMessage || 'The current files could not load.' }
  finally { loading.value = false }
}
onMounted(loadCurrent)
async function pickFiles(value: File[] | File | null) {
  selected.value = Array.isArray(value) ? value : value ? [value] : []
  const attempt = ++generation
  reading.value = true; readFailed.value = false; problem.value = ''; ready.value = null; upload.value = {}
  try {
    const parsed = selected.value.length ? await readVersionUpload(selected.value) : {}
    if (attempt === generation) { upload.value = parsed; if (parsed.bundle?.allowOutline !== undefined) outline.value = parsed.bundle.allowOutline }
  } catch (error: any) { if (attempt === generation) { readFailed.value = true; problem.value = error.message || 'The files could not be read.' } }
  finally { if (attempt === generation) reading.value = false }
}
function toggleFile(name: string) { removed.value = removed.value.includes(name) ? removed.value.filter(file => file !== name) : [...removed.value, name] }
const input = (): DecorationVersionInput => ({ baseSha512: current.value!.sha512, number: number.value.trim(), changelog: changelog.value, authorship: authorship.value, ...upload.value, removeFiles: removed.value, allowOutline: outline.value })
async function submit(action: 'preview' | 'publish') {
  busy.value = true; problem.value = ''; reloadNeeded.value = false
  try {
    const result = await $fetch<DecorationVersionPreview>(endpoint.value, { method: 'POST', body: { ...input(), action } })
    if (action === 'preview') ready.value = result
    else emit('saved')
  } catch (error: any) { problem.value = error.data?.statusMessage || 'The new version could not be saved.'; reloadNeeded.value = error.statusCode === 409 || error.data?.statusCode === 409 }
  finally { busy.value = false }
}
</script>

<template>
  <div v-if="loading" class="py-10 text-center text-sm text-muted" role="status">Loading current files…</div>
  <div v-else-if="!current" class="space-y-3"><p role="alert" class="text-sm text-error">{{ problem }}</p><UButton color="neutral" variant="subtle" label="Try again" @click="loadCurrent" /></div>
  <div v-else class="grid gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
    <form class="min-w-0 space-y-4" @submit.prevent="submit(ready ? 'publish' : 'preview')">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted"><span>Current version <strong class="text-default">{{ current.number }}</strong></span><a :href="bundleUrl" :download="`${item.slug}-${current.number}.spectra-cosmetic`" class="text-primary hover:underline">Download current bundle</a></div>
      <UFileUpload :model-value="selected" multiple accept=".json,.png,.spectra-cosmetic" label="Drop corrected files here" description="One .spectra-cosmetic bundle, or exported JSON and PNG files." icon="i-lucide-upload" layout="list" :disabled="busy" @update:model-value="pickFiles" />
      <p class="text-xs leading-relaxed text-muted">Individual files replace their matching files. Everything else is kept. A bundle replaces the complete set of files.</p>
      <details class="rounded-lg border border-default px-3 py-2"><summary class="cursor-pointer text-xs font-medium">Files in this version · {{ fileNames.length }}</summary><ul class="mt-2 space-y-1"><li v-for="name in fileNames" :key="name" class="flex items-center justify-between gap-2 py-1 text-xs"><span class="min-w-0 truncate" :class="{ 'line-through text-muted': absent(name) }">{{ name }}</span><div class="flex shrink-0 items-center gap-1"><UBadge size="xs" variant="subtle" :color="absent(name) ? 'neutral' : replaced(name) ? 'primary' : 'neutral'" :label="absent(name) ? 'Removed' : replaced(name) ? 'Replaced' : 'Kept'" /><UButton v-if="!required.includes(name) && !upload.bundle" size="xs" color="neutral" variant="ghost" :icon="removed.includes(name) ? 'i-lucide-undo-2' : 'i-lucide-x'" :aria-label="`${removed.includes(name) ? 'Restore' : 'Remove'} ${name}`" :disabled="busy" @click="toggleFile(name)" /></div></li></ul></details>
      <UFormField label="Version number" required><UInput v-model="number" maxlength="64" class="w-full" :disabled="busy" /></UFormField>
      <UFormField label="What changed?" hint="Optional"><UTextarea v-model="changelog" :rows="2" maxlength="10000" placeholder="Fixed wing attachment and updated the texture." class="w-full" :disabled="busy" /></UFormField>
      <USwitch v-if="!['particles','cloak'].includes(item.slot)" v-model="outline" label="Allow outline" :description="flatModel ? 'Flat models cannot use outlines.' : 'Let players add an outline to this decoration.'" :disabled="busy || flatModel" />
      <UCheckbox v-model="authorship" label="I created these files or have permission to publish them on Spectra." :disabled="busy" />
      <p v-if="problem" role="alert" class="text-sm text-error">{{ problem }}</p>
      <UButton v-if="reloadNeeded" color="neutral" variant="subtle" label="Reload current version" :disabled="busy" @click="loadCurrent" />
      <div class="flex flex-wrap gap-2"><UButton v-if="!ready" type="submit" label="Validate & preview" icon="i-lucide-scan" :loading="busy || reading" :disabled="!changed || !number.trim() || !authorship || reading || readFailed" /><template v-else><UButton type="submit" :label="item.status === 'published' ? 'Publish new version' : 'Save draft version'" icon="i-lucide-upload" :loading="busy" :disabled="!authorship || !number.trim()" /><UButton color="neutral" variant="subtle" label="Back to editing" :disabled="busy" @click="ready = null" /></template></div>
    </form>
    <div class="min-w-0"><div class="h-80 overflow-hidden rounded-xl border border-default bg-elevated"><ClientOnly><DecorationsPreview :key="ready?.sha512 || current.sha512" :cosmetics="preview ? [preview] : [item]" :skin-url="player.skin" :player-name="player.name" :model="player.model" :yaw="['back','tail','cape','cloak'].includes(item.slot) ? 155 : -25" fit /></ClientOnly></div><p class="mt-3 text-xs leading-relaxed text-muted" role="status">{{ ready ? 'Validated replacement. Drag to rotate and review the animation before saving.' : 'Current version. Your replacement appears here after validation.' }}</p><p class="mt-3 text-xs leading-relaxed text-muted">{{ item.status === 'published' ? 'Publishing updates this decoration for everyone who owns or wears it.' : 'The new version stays private until you publish the decoration.' }} Its address, price and owners stay the same.</p><details class="mt-5 border-t border-default pt-3"><summary class="cursor-pointer text-xs font-medium">Version history · {{ current.versions.length }}</summary><ul class="mt-2 space-y-3"><li v-for="version in current.versions" :key="version.sha512 + version.number" class="text-xs"><span class="font-medium">{{ version.number }}</span><p v-if="version.changelog" class="mt-1 whitespace-pre-line text-muted">{{ version.changelog }}</p></li></ul></details></div>
  </div>
</template>
