<script setup lang="ts">
import type { Decoration } from '~~/shared/utils/decorations'
import { DECORATION_HEIGHT, decorationSideLabel, readDecorationSettings, resolveDecorationSettings, validateDecorationSettings, type DecorationSettings, type DecorationSide } from '~~/shared/utils/decoration-options'

const props = defineProps<{ item: Pick<Decoration, 'id' | 'slot' | 'title' | 'builtinId' | 'channels' | 'variants' | 'allowOutline' | 'side' | 'assetUrl' | 'cape'>, modelValue?: DecorationSettings }>()
const emit = defineEmits<{ 'update:modelValue': [value: DecorationSettings] }>()
// Several changes can land before the parent passes the value back.
const draft = shallowRef<DecorationSettings>(props.modelValue ?? {})
watch(() => props.modelValue, value => { draft.value = value ?? {} })
const state = computed(() => resolveDecorationSettings(props.item, draft.value))
const paints = computed(() => state.value.caps.colors.filter(channel => channel.layer !== 'outline'))
const outlineColor = computed(() => state.value.caps.colors.find(channel => channel.layer === 'outline'))
const customized = computed(() => Object.keys(readDecorationSettings(props.item, draft.value)).length > 0)
const empty = computed(() => !props.item.cape && !paints.value.length && state.value.caps.variants.length < 2 && !state.value.caps.outline && state.value.caps.sides.length < 2 && !state.value.caps.height)

function change(patch: { color?: [string, string], variant?: string, outline?: boolean, side?: DecorationSide, height?: number }) {
  const current = state.value
  const next: DecorationSettings = { colors: { ...current.colors, ...(patch.color ? { [patch.color[0]]: patch.color[1] } : {}) }, outline: patch.outline ?? current.outline }
  const variant = patch.variant ?? current.variant?.id
  const side = patch.side ?? current.side
  if (variant) next.variant = variant
  if (side) next.side = side
  if (current.caps.height) next.height = patch.height ?? current.height
  update(validateDecorationSettings(props.item, next))
}

function update(value: DecorationSettings) {
  draft.value = value
  emit('update:modelValue', value)
}
</script>

<template>
  <div class="configurator">
    <p v-if="empty" class="configurator-empty">{{ item.title }} has no options to change.</p>
    <template v-else>
      <DecorationsCapePicker v-if="item.slot === 'cloak' && item.cape" :item="item" :model-value="draft.cape" @update:model-value="update(validateDecorationSettings(item, { cape: $event }))" />
      <fieldset v-if="state.caps.variants.length > 1">
        <legend>Style</legend>
        <div class="segmented">
          <button v-for="variant in state.caps.variants" :key="variant.id" type="button" :aria-pressed="state.variant?.id === variant.id" @click="change({ variant: variant.id })">{{ variant.label }}</button>
        </div>
      </fieldset>
      <fieldset v-if="paints.length">
        <legend>Colors</legend>
        <UiColorField v-for="channel in paints" :key="channel.id" :label="channel.label" :model-value="state.colors[channel.id]!" :default-value="channel.default" @update:model-value="change({ color: [channel.id, $event] })" />
      </fieldset>
      <fieldset v-if="state.caps.outline">
        <legend>Outline</legend>
        <USwitch :model-value="state.outline" size="sm" label="Show outline" @update:model-value="change({ outline: $event })" />
        <UiColorField v-if="state.outline && outlineColor" label="Outline color" :model-value="state.colors[outlineColor.id]!" :default-value="outlineColor.default" @update:model-value="change({ color: [outlineColor!.id, $event] })" />
      </fieldset>
      <fieldset v-if="state.caps.sides.length > 1">
        <legend>Position</legend>
        <div class="segmented">
          <button v-for="side in state.caps.sides" :key="side" type="button" :aria-pressed="state.side === side" @click="change({ side })">{{ decorationSideLabel(item.slot, side) }}</button>
        </div>
      </fieldset>
      <fieldset v-if="state.caps.height">
        <legend>Height <output class="height-value">{{ state.height > 0 ? '+' : '' }}{{ state.height }} px</output></legend>
        <USlider :model-value="state.height" :min="DECORATION_HEIGHT.min" :max="DECORATION_HEIGHT.max" :step="DECORATION_HEIGHT.step" size="sm" :aria-label="`Height of ${item.title}`" @update:model-value="change({ height: Number($event) })" />
        <p class="height-hint">Adjust this decoration in your website preview and wardrobe.</p>
      </fieldset>
      <button v-if="customized" type="button" class="reset" @click="update({})"><UIcon name="i-pixelarticons-reload" aria-hidden="true" />Reset to original</button>
    </template>
  </div>
</template>

<style scoped>
.configurator { display: grid; gap: 18px; }
fieldset { display: grid; gap: 8px; min-width: 0; }
legend { margin-bottom: 8px; color: var(--ui-text-muted); font-size: 12px; }
.configurator-empty { color: var(--ui-text-muted); font-size: 13px; line-height: 1.7; }
.height-value { margin-left: 8px; color: #e2e8ef; font-variant-numeric: tabular-nums; }
.height-hint { color: var(--ui-text-muted); font-size: 12px; line-height: 1.6; margin-top: 4px; }
.segmented { display: flex; flex-wrap: wrap; gap: 6px; }
.segmented button { padding: 8px 11px; border: 1px solid #38424d; border-radius: 7px; background: #262d35; font-size: 12px; cursor: pointer; transition: background .16s ease, border-color .16s ease; }
.segmented button:hover { background: #2e3741; }
.segmented button[aria-pressed=true] { border-color: #26859b; background: #17333b; color: #5ed9f1; }
.reset { display: inline-flex; align-items: center; gap: 8px; justify-self: start; font-size: 12px; color: var(--ui-text-muted); cursor: pointer; }
.reset:hover { color: #5ed9f1; }
button:focus-visible, input:focus-visible { outline: 2px solid #25c8ec; outline-offset: 3px; }
@media (pointer: coarse) { .segmented button, .reset { min-height: 44px; } }
@media (prefers-reduced-motion: reduce) { .segmented button { transition: none; } }
</style>
