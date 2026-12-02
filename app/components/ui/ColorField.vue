<script setup lang="ts">
const props = defineProps<{ label: string, defaultValue: string }>()
const model = defineModel<string>({ required: true })
const id = useId()
const colorLabel = computed(() => props.label.toLowerCase().endsWith('color') ? props.label.toLowerCase() : `${props.label.toLowerCase()} color`)
const draft = ref(model.value)
const invalid = ref(false)
const presets = ['#ffffff', '#080a0c', '#5fe1f3', '#3366ff', '#8868a1', '#ff6699', '#e8b446', '#2f9e5a']
watch(model, value => { draft.value = value; invalid.value = false })

function choose(value: string | undefined) {
  if (!value || !/^#[0-9a-f]{6}$/i.test(value)) return
  model.value = value.toLowerCase()
  draft.value = model.value
  invalid.value = false
}
function commitHex() {
  const value = `#${draft.value.trim().replace(/^#/, '')}`
  invalid.value = !/^#[0-9a-f]{6}$/i.test(value)
  if (!invalid.value) choose(value)
}
</script>

<template>
  <div class="color-field">
    <span>{{ label }}</span>
    <UPopover :content="{ align: 'end', sideOffset: 6 }" :ui="{ content: 'rounded-xl border border-panel-line bg-raised ring-0' }">
      <UButton color="neutral" variant="outline" size="sm" :label="model.toUpperCase()" :aria-label="`Choose ${colorLabel}, ${model}`" :ui="{ base: 'color-trigger rounded-md font-mono' }">
        <template #leading><span class="color-swatch" :style="{ backgroundColor: model }" aria-hidden="true" /></template>
      </UButton>
      <template #content>
        <div class="color-panel" role="group" :aria-labelledby="`${id}-title`">
          <div class="color-panel-heading"><h3 :id="`${id}-title`">{{ label }}</h3><UButton color="neutral" variant="ghost" size="xs" label="Reset" :disabled="model.toLowerCase() === defaultValue.toLowerCase()" @click="choose(defaultValue)" /></div>
          <UColorPicker :model-value="model" format="hex" size="md" :throttle="100" :ui="{ picker: 'gap-3' }" @update:model-value="choose" />
          <div class="color-presets" aria-label="Preset colors">
            <button v-for="color in presets" :key="color" type="button" :aria-label="`Use ${color}`" :aria-pressed="model.toLowerCase() === color" :style="{ backgroundColor: color }" @click="choose(color)"><UIcon v-if="model.toLowerCase() === color" name="i-pixelarticons-check" :class="color === '#ffffff' || color === '#5fe1f3' || color === '#e8b446' ? 'text-black' : 'text-white'" /></button>
          </div>
          <label class="hex-label" :for="`${id}-hex`">HEX</label>
          <UInput :id="`${id}-hex`" v-model="draft" aria-label="Hex color" :aria-invalid="invalid" :aria-describedby="invalid ? `${id}-error` : undefined" :color="invalid ? 'error' : 'neutral'" placeholder="#5FE1F3" maxlength="7" size="sm" class="w-full" :ui="{ base: 'rounded-md font-mono' }" @change="commitHex" @keydown.enter.prevent="commitHex" />
          <p v-if="invalid" :id="`${id}-error`" class="hex-error" role="alert">Use a 6-digit hex color, such as #5FE1F3.</p>
        </div>
      </template>
    </UPopover>
  </div>
</template>

<style scoped>
.color-field { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 36px; font-size: 13px; }
.color-swatch { display: block; width: 16px; height: 16px; border: 1px solid rgb(255 255 255 / 25%); border-radius: 4px; }
.color-panel { width: 224px; padding: 14px; }
.color-panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.color-panel-heading h3 { font-size: 13px; font-weight: 600; }
.color-presets { display: flex; justify-content: space-between; gap: 4px; margin-top: 12px; }
.color-presets button { display: grid; place-items: center; width: 20px; height: 24px; border: 1px solid rgb(255 255 255 / 25%); border-radius: 4px; cursor: pointer; }
.color-presets button[aria-pressed=true] { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.hex-label { display: block; margin: 12px 0 6px; color: var(--ui-text-muted); font-size: 11px; }
.hex-error { margin-top: 6px; color: var(--ui-error); font-size: 12px; line-height: 1.5; }
@media (pointer: coarse) { .color-field :deep(.color-trigger) { min-height: 44px; }.color-presets { display: grid; grid-template-columns: repeat(4, 1fr); }.color-presets button { width: 100%; min-height: 36px; } }
</style>
