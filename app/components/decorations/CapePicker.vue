<script setup lang="ts">
import type { Decoration } from '~~/shared/utils/decorations'
import { CAPE_UPLOAD_HASH, decorationCapeUrl } from '~~/shared/utils/cape-design'

const props = defineProps<{ item: Pick<Decoration, 'id' | 'assetUrl' | 'cape'>, modelValue?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const { drafts, remember } = useCapeDrafts()
const input = ref<HTMLInputElement>(), file = shallowRef<File | null>(null)
const busy = ref(false), problem = ref('')
const upload = computed(() => props.modelValue?.match(CAPE_UPLOAD_HASH)?.[1])
const uploadedUrl = computed(() => upload.value ? drafts.value[upload.value]?.image || decorationCapeUrl(props.item, props.modelValue) : null)
const selected = computed(() => props.modelValue || props.item.cape?.presets[0]?.id)
function select(event: Event) {
  const field = event.target as HTMLInputElement
  file.value = field.files?.[0] ?? null
  field.value = ''; problem.value = ''
}
async function apply(value: { image: string, width: number, height: number }) {
  busy.value = true; problem.value = ''
  try { emit('update:modelValue', 'upload:' + await remember(value.image, value.width, value.height)) }
  catch { problem.value = 'This image could not be prepared. Please try again.' }
  finally { busy.value = false; file.value = null }
}
</script>

<template>
  <fieldset v-if="item.cape" class="cape-picker">
    <legend>Cape design</legend>
    <div class="cape-designs">
      <button v-for="preset in item.cape.presets" :key="preset.id" type="button" class="cape-choice" :aria-label="preset.label" :aria-pressed="selected === preset.id" @click="emit('update:modelValue', preset.id)">
        <DecorationsCapeThumbnail :src="decorationCapeUrl(item, preset.id)!" :label="preset.label" /><span>{{ preset.label }}</span>
      </button>
      <button v-if="item.cape.custom" type="button" class="cape-choice upload-choice" :aria-pressed="!!upload" :disabled="busy" @click="input?.click()">
        <DecorationsCapeThumbnail v-if="uploadedUrl" :src="uploadedUrl" label="Your image" /><UIcon v-else name="i-pixelarticons-image-plus" aria-hidden="true" /><span>{{ busy ? 'Preparing…' : upload ? 'Replace image' : 'Upload image' }}</span>
      </button>
    </div>
    <input ref="input" type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" tabindex="-1" aria-label="Choose your cape image" @change="select">
    <UiUploadHint v-if="item.cape.custom" id="capePhoto" class="mt-3" />
    <p v-if="item.cape.custom" class="cape-hint">Crop the back of your cape, then save your outfit to keep it. HD images supported.</p>
    <p v-if="problem" role="alert" class="text-sm text-error">{{ problem }}</p>
    <ClientOnly><DecorationsCapeCropper :file="file" @apply="apply" @close="file = null" /></ClientOnly>
  </fieldset>
</template>

<style scoped>
.cape-picker { min-width: 0; }
legend { margin-bottom: 10px; color: var(--ui-text-muted); font-size: 12px; }
.cape-designs { display: grid; grid-template-columns: repeat(auto-fit, minmax(68px, 1fr)); gap: 8px; }
.cape-choice { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 9px; min-height: 104px; padding: 10px 5px; background: var(--color-raised, #24282e); border: 1px solid var(--color-panel-line, #30363f); border-radius: 8px; cursor: pointer; }
.cape-choice span { font-size: 11px; line-height: 1.35; }
.cape-choice:hover { background: #2e3741; }
.cape-choice[aria-pressed=true] { border-color: #26859b; background: #17333b; color: #5ed9f1; }
.cape-choice:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 3px; }
.cape-choice:disabled { opacity: .6; cursor: wait; }
.upload-choice > .iconify { width: 26px; height: 26px; margin: 19px 0; }
.cape-hint { margin-top: 12px; color: var(--ui-text-muted); font-size: 12px; line-height: 1.6; }
</style>
