<script setup lang="ts">
import { CAPE_SOURCE_BYTES, CAPE_UPLOAD_BYTES, capeAtlas, capeCrop, capeFaceSize } from '~~/shared/utils/cape-design'

const props = defineProps<{ file: File | null }>()
const emit = defineEmits<{ apply: [value: { image: string, width: number, height: number }], close: [] }>()
const open = ref(false), busy = ref(false), problem = ref(''), src = ref('')
const zoom = ref(1), x = ref(0), y = ref(0)
const dimensions = ref({ width: 1, height: 1 })
const image = shallowRef<HTMLImageElement | null>(null)
let generation = 0
const rect = computed(() => capeCrop(dimensions.value.width, dimensions.value.height, zoom.value, x.value, y.value))
const face = computed(() => capeFaceSize(rect.value))
const position = computed(() => ({ width: `${dimensions.value.width / rect.value.width * 100}%`, height: `${dimensions.value.height / rect.value.height * 100}%`, left: `${-rect.value.x / rect.value.width * 100}%`, top: `${-rect.value.y / rect.value.height * 100}%` }))
watch(() => props.file, async file => {
  const current = ++generation
  if (src.value) URL.revokeObjectURL(src.value)
  image.value = null; src.value = ''; problem.value = ''; zoom.value = 1; x.value = 0; y.value = 0
  if (!file) return
  open.value = true
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > CAPE_SOURCE_BYTES) { problem.value = 'Choose a PNG, JPG or WebP image smaller than 10 MB.'; return }
  const url = URL.createObjectURL(file)
  src.value = url
  const loaded = new Image()
  loaded.src = url
  try {
    await loaded.decode()
    if (current !== generation) return
    if (!loaded.width || !loaded.height || loaded.width * loaded.height > 40_000_000) throw new Error('Use an image with no more than 40 million pixels.')
    dimensions.value = { width: loaded.naturalWidth, height: loaded.naturalHeight }; image.value = loaded
  } catch (error: any) { if (current === generation) problem.value = error.message || 'This image could not load. Choose another file.' }
}, { immediate: true })
watch(open, value => { if (!value) emit('close') })
onBeforeUnmount(() => { generation++; if (src.value) URL.revokeObjectURL(src.value) })
let pointer: { id: number, x: number, y: number, ox: number, oy: number, width: number } | null = null
function start(event: PointerEvent) {
  if (!image.value || busy.value || event.button !== 0) return
  const host = event.currentTarget as HTMLElement
  const width = host.querySelector('.crop-frame')!.getBoundingClientRect().width
  host.setPointerCapture(event.pointerId)
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, ox: x.value, oy: y.value, width }
}
function move(event: PointerEvent) {
  if (!pointer || pointer.id !== event.pointerId || busy.value) return
  const unit = rect.value.width / pointer.width
  const clamp = (value: number) => Math.max(-1, Math.min(1, value))
  if (dimensions.value.width > rect.value.width) x.value = clamp(pointer.ox - (event.clientX - pointer.x) * unit * 2 / (dimensions.value.width - rect.value.width))
  if (dimensions.value.height > rect.value.height) y.value = clamp(pointer.oy - (event.clientY - pointer.y) * unit * 2 / (dimensions.value.height - rect.value.height))
}
function key(event: KeyboardEvent) {
  if (busy.value) return
  const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  const direction = directions[event.key]
  if (!direction) return
  event.preventDefault()
  const amount = event.shiftKey ? .2 : .03
  x.value = Math.max(-1, Math.min(1, x.value + direction[0] * amount))
  y.value = Math.max(-1, Math.min(1, y.value + direction[1] * amount))
}
async function apply() {
  if (!image.value || busy.value) return
  const current = generation
  busy.value = true; problem.value = ''
  try {
    const canvas = document.createElement('canvas')
    canvas.width = face.value.width; canvas.height = face.value.height
    const context = canvas.getContext('2d')!
    context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high'
    const crop = rect.value
    context.drawImage(image.value, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height)
    const atlas = capeAtlas(context.getImageData(0, 0, canvas.width, canvas.height))
    canvas.width = atlas.width; canvas.height = atlas.height
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(atlas.data), atlas.width, atlas.height), 0, 0)
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (current !== generation || !open.value) return
    if (!png || png.size > CAPE_UPLOAD_BYTES) throw new Error('The cropped image is too large. Try a simpler image.')
    emit('apply', { image: canvas.toDataURL('image/png'), width: atlas.width, height: atlas.height })
    open.value = false
  } catch (error: any) { problem.value = error.message || 'The crop could not be applied. Please try again.' }
  finally { busy.value = false }
}
</script>

<template>
  <UModal v-model:open="open" title="Make your cape" description="Frame the image that will appear on the back of your cape." :ui="{ content: 'max-w-xl' }">
    <template #body>
      <div v-if="src" class="crop-stage" tabindex="0" role="group" aria-label="Cape crop. Drag the image or use arrow keys to position it." @pointerdown="start" @pointermove="move" @pointerup="pointer = null" @pointercancel="pointer = null" @keydown="key">
        <div class="crop-frame"><img :src="src" alt="" :style="position" draggable="false"><span class="crop-window" /></div>
      </div>
      <p class="crop-help">Drag to position · Arrow keys for fine adjustments</p>
      <UFormField label="Zoom" class="mt-5"><USlider v-model="zoom" :min="1" :max="4" :step="0.01" :disabled="!image || busy" aria-label="Image zoom" /></UFormField>
      <div class="crop-resolution"><span>Back of cape</span><output>{{ face.width }} × {{ face.height }} px</output><UButton variant="ghost" color="neutral" size="xs" label="Reset crop" @click="zoom = 1; x = 0; y = 0" /></div>
      <p v-if="problem" role="alert" class="mt-3 text-sm text-error">{{ problem }}</p>
    </template>
    <template #footer><div class="flex w-full justify-end gap-2"><UButton variant="ghost" color="neutral" label="Cancel" @click="open = false" /><UButton label="Use this image" :loading="busy" :disabled="!image || !!problem" @click="apply" /></div></template>
  </UModal>
</template>

<style scoped>
.crop-stage { position: relative; display: grid; place-items: center; height: 360px; overflow: hidden; background: var(--color-page, #16181c); border-radius: 8px; cursor: grab; touch-action: none; }
.crop-stage:active { cursor: grabbing; }
.crop-stage:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 3px; }
.crop-frame { position: relative; width: 190px; aspect-ratio: 10 / 16; flex: none; }
.crop-frame img { position: absolute; max-width: none; pointer-events: none; user-select: none; }
.crop-window { position: absolute; inset: 0; border: 1px solid var(--ui-primary); box-shadow: 0 0 0 100vmax rgb(15 19 24 / .75); pointer-events: none; }
.crop-help { margin-top: 12px; color: var(--ui-text-muted); font-size: 12px; }
.crop-resolution { display: flex; align-items: center; gap: 12px; margin-top: 18px; font-size: 12px; color: var(--ui-text-muted); }
.crop-resolution output { color: var(--ui-text); font-variant-numeric: tabular-nums; }
.crop-resolution button { margin-left: auto; }
@media (max-width: 450px) { .crop-stage { height: 300px; }.crop-frame { width: 160px; }.crop-resolution { gap: 8px; } }
</style>
