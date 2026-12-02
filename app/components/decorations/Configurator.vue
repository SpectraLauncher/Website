<script setup lang="ts">
import type { Decoration } from '~~/shared/utils/decorations'
import { DECORATION_SIDE_LABELS, readDecorationSettings, resolveDecorationSettings, validateDecorationSettings, type DecorationSettings, type DecorationSide } from '~~/shared/utils/decoration-options'

const props = defineProps<{ item: Pick<Decoration, 'id' | 'slot' | 'title' | 'builtinId'>, modelValue?: DecorationSettings }>()
const emit = defineEmits<{ 'update:modelValue': [value: DecorationSettings] }>()
const uid = useId()
// Several changes can land before the parent passes the value back.
const draft = shallowRef<DecorationSettings>(props.modelValue ?? {})
watch(() => props.modelValue, value => { draft.value = value ?? {} })
const state = computed(() => resolveDecorationSettings(props.item, draft.value))
const paints = computed(() => state.value.caps.colors.filter(channel => channel.layer !== 'outline'))
const outlineColor = computed(() => state.value.caps.colors.find(channel => channel.layer === 'outline'))
const customized = computed(() => Object.keys(readDecorationSettings(props.item, draft.value)).length > 0)
const empty = computed(() => !paints.value.length && state.value.caps.variants.length < 2 && !state.value.caps.outline && state.value.caps.sides.length < 2)

function change(patch: { color?: [string, string], variant?: string, outline?: boolean, side?: DecorationSide }) {
  const current = state.value
  const next: DecorationSettings = { colors: { ...current.colors, ...(patch.color ? { [patch.color[0]]: patch.color[1] } : {}) }, outline: patch.outline ?? current.outline }
  const variant = patch.variant ?? current.variant?.id
  const side = patch.side ?? current.side
  if (variant) next.variant = variant
  if (side) next.side = side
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
      <fieldset v-if="state.caps.variants.length > 1">
        <legend>Style</legend>
        <div class="segmented">
          <button v-for="variant in state.caps.variants" :key="variant.id" type="button" :aria-pressed="state.variant?.id === variant.id" @click="change({ variant: variant.id })">{{ variant.label }}</button>
        </div>
      </fieldset>
      <fieldset v-if="paints.length">
        <legend>Colors</legend>
        <label v-for="channel in paints" :key="channel.id" class="color-row" :for="`${uid}-${channel.id}`">
          <span>{{ channel.label }}</span>
          <span class="color-value">
            <code>{{ state.colors[channel.id] }}</code>
            <input :id="`${uid}-${channel.id}`" type="color" :value="state.colors[channel.id]" @input="change({ color: [channel.id, ($event.target as HTMLInputElement).value] })">
          </span>
        </label>
      </fieldset>
      <fieldset v-if="state.caps.outline">
        <legend>Outline</legend>
        <button type="button" class="toggle" role="switch" :aria-checked="state.outline" @click="change({ outline: !state.outline })"><span class="toggle-track" aria-hidden="true"><span /></span>Show outline</button>
        <label v-if="state.outline && outlineColor" class="color-row" :for="`${uid}-outline`">
          <span>Outline color</span>
          <span class="color-value">
            <code>{{ state.colors[outlineColor.id] }}</code>
            <input :id="`${uid}-outline`" type="color" :value="state.colors[outlineColor.id]" @input="change({ color: [outlineColor.id, ($event.target as HTMLInputElement).value] })">
          </span>
        </label>
      </fieldset>
      <fieldset v-if="state.caps.sides.length > 1">
        <legend>Position</legend>
        <div class="segmented">
          <button v-for="side in state.caps.sides" :key="side" type="button" :aria-pressed="state.side === side" @click="change({ side })">{{ DECORATION_SIDE_LABELS[side] }}</button>
        </div>
      </fieldset>
      <button v-if="customized" type="button" class="reset" @click="update({})"><UIcon name="i-pixelarticons-reload" aria-hidden="true" />Reset to original</button>
    </template>
  </div>
</template>

<style scoped>
.configurator { display: grid; gap: 18px; }
fieldset { display: grid; gap: 8px; min-width: 0; }
legend { margin-bottom: 8px; color: #aeb8c6; font-size: 12px; }
.configurator-empty { color: #b5bdc9; font-size: 13px; line-height: 1.7; }
.segmented { display: flex; flex-wrap: wrap; gap: 6px; }
.segmented button { padding: 8px 11px; border: 1px solid #38424d; border-radius: 7px; background: #262d35; font-size: 12px; cursor: pointer; transition: background .16s ease, border-color .16s ease; }
.segmented button:hover { background: #2e3741; }
.segmented button[aria-pressed=true] { border-color: #26859b; background: #17333b; color: #5ed9f1; }
.color-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 36px; font-size: 13px; cursor: pointer; }
.color-value { display: inline-flex; align-items: center; gap: 10px; }
.color-value code { color: #aeb8c6; font-size: 12px; }
input[type=color] { width: 34px; height: 26px; padding: 2px; border: 1px solid #3c4651; border-radius: 6px; background: #262d35; cursor: pointer; }
input[type=color]::-webkit-color-swatch-wrapper { padding: 0; }
input[type=color]::-webkit-color-swatch { border: 0; border-radius: 4px; }
.toggle { display: inline-flex; align-items: center; gap: 10px; font-size: 13px; cursor: pointer; justify-self: start; }
.toggle-track { position: relative; width: 32px; height: 18px; border: 1px solid #3c4651; border-radius: 999px; background: #262d35; transition: background .16s ease, border-color .16s ease; }
.toggle-track span { position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 999px; background: #aeb8c6; transition: transform .16s ease, background .16s ease; }
.toggle[aria-checked=true] .toggle-track { border-color: #26859b; background: #17333b; }
.toggle[aria-checked=true] .toggle-track span { transform: translateX(14px); background: #5ed9f1; }
.reset { display: inline-flex; align-items: center; gap: 8px; justify-self: start; font-size: 12px; color: #b5bdc9; cursor: pointer; }
.reset:hover { color: #5ed9f1; }
button:focus-visible, input:focus-visible { outline: 2px solid #25c8ec; outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { .toggle-track, .toggle-track span, .segmented button { transition: none; } }
</style>
