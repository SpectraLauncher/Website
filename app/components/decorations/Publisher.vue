<script setup lang="ts">
import { DECORATION_SLOTS, DECORATION_CATEGORIES, type Decoration } from '~~/shared/utils/decorations'
import { DEFAULT_DECORATION_PLAYER } from '~~/shared/utils/decoration-player'
const props = defineProps<{ hideList?: boolean }>()
const localePath = useLocalePath()
const { data, refresh } = await useFetch('/api/catalog/decorations/creator')
const form = reactive({ title: '', slug: '', summary: '', slot: 'head', authorship: false, allowOutline: true })
const flatModel = ref(false)
const previewPlayer = ref({ ...DEFAULT_DECORATION_PLAYER })
const playerPending = ref(false)
const files = shallowRef<File[]>([])
const busy = ref(false)
const problem = ref('')
const result = ref<{ id: string, slug: string, status: string, sha512: string, previewPlayer: Decoration['previewPlayer'], allowOutline?: boolean, cape?: Decoration['cape'] } | null>(null)
const channels = shallowRef<Decoration['channels']>()
const variants = shallowRef<Decoration['variants']>()
const updating = ref<Decoration | null>(null)
const versionBusy = ref(false)
const preview = computed<Decoration | null>(() => result.value ? { id: result.value.id, slug: result.value.slug, title: form.title, summary: form.summary, slot: form.slot as Decoration['slot'], priceMinor: 0, currency: 'EUR', assetUrl: `/api/catalog/decorations/files/${result.value.sha512}/bundle.spectra-cosmetic`, assetFiles: files.value.map(file => file.name), channels: channels.value, variants: variants.value, cape: result.value.cape, allowOutline: result.value.allowOutline ?? (form.allowOutline && !flatModel.value && form.slot !== 'particles') } : null)
let selection = 0
async function selectFiles(event: Event) {
  files.value = [...((event.target as HTMLInputElement).files || [])]; result.value = null; problem.value = ''; flatModel.value = false
  const current = ++selection, geometry = files.value.find(file => file.name === 'geometry.json')
  if (!geometry) return
  try {
    const file = JSON.parse(await geometry.text())
    const cubes = (file['minecraft:geometry']?.[0]?.bones || []).filter((bone: any) => !bone.name?.startsWith('ref_')).flatMap((bone: any) => bone.cubes || [])
    if (current !== selection) return
    flatModel.value = cubes.length > 0 && cubes.every((cube: any) => Array.isArray(cube.size) && cube.size.some((size: number) => size === 0))
    if (flatModel.value) form.allowOutline = false
  } catch {}
}
function followTitle() { if (!result.value) form.slug = form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) }
async function saveDraft() {
  if (playerPending.value) return
  busy.value = true; problem.value = ''
  try {
    const assets: Record<string, unknown> = {}
    for (const file of files.value) {
      if (file.size > (form.slot === 'cloak' ? 4_194_304 : 525_000) || assets[file.name]) throw new Error(form.slot === 'cloak' ? 'Each cape file must be unique and smaller than 4 MB.' : 'Each file must be unique and smaller than 512 KB.')
      if (file.name.endsWith('.json')) assets[file.name] = JSON.parse(await file.text())
      else if (file.name.endsWith('.png')) { const bytes = new Uint8Array(await file.arrayBuffer()); let binary = ''; for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!); assets[file.name] = btoa(binary) }
      else throw new Error('Upload the exported JSON and PNG files.')
    }
    channels.value = Array.isArray(assets['channels.json']) ? assets['channels.json'] as Decoration['channels'] : undefined
    variants.value = Array.isArray(assets['variants.json']) ? assets['variants.json'] as Decoration['variants'] : undefined
    result.value = await $fetch('/api/catalog/decorations/publish', { method: 'POST', body: { ...form, previewPlayerName: previewPlayer.value.name, publish: false, bundle: { format: 1, slot: form.slot, files: assets, allowOutline: form.slot !== 'particles' && !flatModel.value && form.allowOutline } } })
    if (result.value?.previewPlayer) previewPlayer.value = result.value.previewPlayer
    await refresh()
  } catch (error: any) { problem.value = error.data?.statusMessage || error.message || 'The decoration could not be saved.' }
  finally { busy.value = false }
}
async function changeStatus(id: string, publish: boolean) {
  busy.value = true; problem.value = ''
  try { await $fetch('/api/catalog/decorations/status', { method: 'POST', body: { id, publish } }); if (result.value?.id === id) result.value.status = publish ? 'published' : 'draft'; await refresh() }
  catch (error: any) { problem.value = error.data?.statusMessage || 'The publication status could not change.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="publisher-grid">
    <form class="publisher-form" @submit.prevent="saveDraft">
      <h2>Publish a decoration</h2><p class="form-intro">Upload your exported model or particle effect. Save a draft to validate the files and preview it before publishing.</p>
      <UFormField label="Name" required><UInput v-model="form.title" class="w-full" maxlength="80" :disabled="!!result" @input="followTitle" /></UFormField>
      <UFormField label="URL slug" required hint="Lowercase letters, numbers and hyphens"><UInput v-model="form.slug" class="w-full" maxlength="64" :disabled="!!result" /></UFormField>
      <UFormField label="Summary" required><UTextarea v-model="form.summary" class="w-full" maxlength="400" :disabled="!!result" /></UFormField>
      <UFormField label="Category"><USelect v-model="form.slot" :items="DECORATION_SLOTS.map(value => ({ value, label: DECORATION_CATEGORIES.find(category => category.id === value)?.label ?? value }))" class="w-full" :disabled="!!result" /></UFormField>
      <USwitch v-if="!['particles', 'cloak'].includes(form.slot)" v-model="form.allowOutline" label="Allow outline" :description="flatModel ? 'Flat models cannot use outlines.' : 'Let players add an outline to this decoration.'" :disabled="busy || !!result || flatModel" />
      <DecorationsPlayerPicker v-model="previewPlayer" v-model:pending="playerPending" :disabled="busy || !!result" label="Catalog player" description="This player's skin will appear in the default catalog renders. A copy is saved with the decoration." />
      <UFormField label="Exported files" required><label class="publisher-files"><input type="file" multiple accept=".json,.png" :disabled="!!result" class="sr-only" aria-label="Choose exported decoration files" @change="selectFiles" /><span>Choose files</span><span>{{ files.length ? `${files.length} files selected` : 'No files selected' }}</span></label><p class="file-hint">Models: geometry.json, texture.png, optional animations.json, emissive.png, channels.json for colors and variants.json for styles. Particles: particle.json and particle.png.</p><ul v-if="files.length" class="file-list"><li v-for="file in files" :key="file.name">{{ file.name }} <span>{{ Math.ceil(file.size / 1024) }} KB</span></li></ul></UFormField>
      <p v-if="form.slot === 'cloak'" class="file-hint">Capes: texture.png in Minecraft cape layout. Add cape.json for named designs and custom-image support.</p>
      <UiUploadHint :id="form.slot === 'cloak' ? 'capeTexture' : 'cosmeticTexture'" />
      <UCheckbox v-model="form.authorship" :disabled="!!result" label="I created these files or have permission to publish them on Spectra." />
      <p class="file-hint">All decorations are free. Models use Bedrock exports from Blockbench; particle definitions use the supported sphere emitter format. Custom decorations are available on the website. In-game support for newly uploaded items is coming.</p>
      <p v-if="problem" role="alert" class="text-sm leading-relaxed text-red-300">{{ problem }}</p>
      <UButton v-if="!result" type="submit" :loading="busy" :disabled="playerPending || !form.title || !form.slug || !form.summary || !files.length || !form.authorship" label="Validate & save draft" icon="i-uil-check" />
      <div v-else class="flex flex-wrap gap-3"><UButton :loading="busy" :label="result.status === 'published' ? 'Unpublish' : 'Publish decoration'" @click="changeStatus(result.id, result.status !== 'published')" /><UButton color="neutral" variant="subtle" label="Create another" @click="result = null; files = []; form.title = ''; form.slug = ''; form.summary = ''; form.authorship = false; form.allowOutline = true; flatModel = false; previewPlayer = { ...DEFAULT_DECORATION_PLAYER }" /></div>
    </form>
    <div><div class="publisher-preview"><ClientOnly><DecorationsPreview :cosmetics="preview ? [preview] : []" :skin-url="previewPlayer.skin" :player-name="previewPlayer.name" :cape-url="previewPlayer.cape" :model="previewPlayer.model" :yaw="form.slot === 'back' || form.slot === 'tail' ? 155 : -25" fit /></ClientOnly></div><p class="mt-3 text-xs text-muted">Catalog player: {{ previewPlayer.name }}. {{ result ? (result.status === 'published' ? 'Published in the catalog.' : 'Draft saved. Review the model before publishing.') : 'Your decoration appears after validation.' }}</p>
      <section v-if="!props.hideList" class="publisher-projects"><h2>Your decorations</h2><div v-if="!data?.items.length" class="mt-4 text-sm text-muted">Your saved drafts and published decorations will appear here.</div><div v-for="item in data?.items" :key="item.id" class="publisher-project"><div><NuxtLink v-if="item.status === 'published'" :to="localePath(`/decorations/${item.slug}`)" class="font-semibold hover:text-primary">{{ item.title }}</NuxtLink><span v-else class="font-semibold">{{ item.title }}</span><p>{{ item.status === 'published' ? 'Published' : 'Draft' }} · {{ item.version }}</p></div><div class="flex shrink-0 gap-2"><UButton color="neutral" variant="subtle" size="sm" label="New version" icon="i-lucide-upload" :disabled="busy" @click="updating = item" /><UButton color="neutral" variant="subtle" size="sm" :disabled="busy" :label="item.status === 'published' ? 'Unpublish' : 'Publish'" @click="changeStatus(item.projectId || item.id, item.status !== 'published')" /></div></div></section>
    </div>
    <UModal :open="!!updating" :title="updating ? `New version · ${updating.title}` : undefined" description="Replace the files of your decoration." :dismissible="!versionBusy" :ui="{ content: 'max-w-4xl' }" @update:open="value => { if (!value && !versionBusy) updating = null }"><template #body><DecorationsVersionEditor v-if="updating" :item="updating" @busy="versionBusy = $event" @saved="updating = null; refresh()" /></template></UModal>
  </div>
</template>

<style scoped>
.publisher-files { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; cursor: pointer; }
.publisher-files > span:first-of-type { padding: 9px 12px; border: 1px solid var(--color-raised-line); border-radius: 6px; background: var(--color-raised); color: var(--ui-text-highlighted); }
.publisher-files > span:last-of-type { color: var(--ui-text-muted); font-size: 12px; }
.publisher-files:focus-within { outline: 2px solid #25c8ec; outline-offset: 4px; border-radius: 6px; }
.publisher-files:has(input:disabled) { opacity: .5; cursor: default; }
.publisher-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; align-items: start; }.publisher-form { display: flex; flex-direction: column; gap: 16px; background: var(--color-panel); border: 1px solid var(--color-panel-line); border-radius: 12px; padding: 20px; }.publisher-grid h2 { font-size: 18px; font-weight: 600; letter-spacing: -.025em; }.form-intro { color: var(--ui-text-muted); font-size: 14px; line-height: 1.8; margin-top: -8px; }.publisher-files { width: 100%; font-size: 13px; }.publisher-files::file-selector-button { cursor: pointer; margin-right: 14px; border: 1px solid var(--color-raised-line); border-radius: 6px; background: var(--color-raised); color: var(--ui-text-highlighted); padding: 9px 12px; }.file-hint { color: var(--ui-text-muted); font-size: 12px; line-height: 1.8; margin-top: 12px; }.file-list { margin-top: 12px; }.file-list li { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; font-size: 12px; }.file-list span { color: var(--ui-text-muted); }.publisher-preview { height: 340px; border: 1px solid var(--color-panel-line); background: var(--color-panel); border-radius: 12px; }.preview-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; gap: 20px; padding: 30px; text-align: center; color: var(--ui-text-muted); font-size: 14px; }.publisher-projects { margin-top: 32px; }.publisher-project { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 0; border-bottom: 1px solid var(--color-panel-line); font-size: 14px; }.publisher-project p { margin-top: 6px; font-size: 12px; color: var(--ui-text-muted); }@media(max-width: 900px) { .publisher-grid { grid-template-columns: 1fr; }.publisher-form { padding: 18px; } }
</style>
