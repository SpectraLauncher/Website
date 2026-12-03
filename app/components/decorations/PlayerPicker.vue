<script setup lang="ts">
import { DEFAULT_DECORATION_PLAYER, isDecorationPlayerName, type DecorationPlayer } from '~~/shared/utils/decoration-player'
import { loadSkinCanvas } from '~/utils/mc/skinCanvas'
import type { SkinProfile } from '~/utils/mc/skin'

const props = withDefaults(defineProps<{ label?: string, description?: string, defaultPlayer?: DecorationPlayer, disabled?: boolean }>(), { label: 'Preview player', description: 'Enter a Minecraft username, then load their skin.', defaultPlayer: () => ({ ...DEFAULT_DECORATION_PLAYER }), disabled: false })
const player = defineModel<DecorationPlayer>({ required: true })
const pending = defineModel<boolean>('pending', { default: false })
const name = ref(player.value.name)
const busy = ref(false)
const error = ref('')
let generation = 0
watch(player, value => { name.value = value.name })
watch([name, busy, () => player.value.name], () => { pending.value = busy.value || name.value.trim().toLowerCase() !== player.value.name.toLowerCase() }, { immediate: true })
const canReset = computed(() => name.value !== props.defaultPlayer.name || player.value.skin !== props.defaultPlayer.skin)

async function load() {
  if (props.disabled || busy.value) return
  error.value = ''
  if (!isDecorationPlayerName(name.value.trim())) { error.value = 'Use 1–16 letters, numbers or underscores.'; return }
  const current = ++generation
  busy.value = true
  try {
    const profile = await $fetch<SkinProfile>('/api/mc-skin', { query: { q: name.value.trim() }, timeout: 10_000 })
    if (!profile.skin) throw new Error('This Minecraft profile has no skin available.')
    await loadSkinCanvas(profile.skin)
    if (current === generation) player.value = { name: profile.name, uuid: profile.uuid, model: profile.model, skin: profile.skin, cape: profile.cape }
  } catch (problem: any) {
    if (current === generation) error.value = problem.statusCode === 404 ? 'Player not found. Check the Minecraft username.' : 'The skin could not load. Please try again.'
  } finally { if (current === generation) busy.value = false }
}
function reset() {
  generation++
  busy.value = false
  error.value = ''
  player.value = { ...props.defaultPlayer }
  name.value = player.value.name
}
onBeforeUnmount(() => { generation++ })
</script>

<template>
  <div class="player-picker">
    <UFormField :label="label" :description="description" :error="error || undefined">
      <div class="flex items-center gap-2">
        <UInput v-model="name" :disabled="disabled || busy" maxlength="16" placeholder="MakotoPD" aria-label="Minecraft username for preview" autocomplete="off" size="sm" class="min-w-0 flex-1" @keydown.enter.prevent="load" />
        <UButton type="button" size="sm" color="neutral" variant="subtle" label="Load skin" :disabled="disabled" :loading="busy" @click="load" />
      </div>
    </UFormField>
    <div class="player-picker-status"><span aria-live="polite">{{ busy ? 'Loading skin…' : `Showing ${player.name}` }}</span><UButton v-if="canReset" type="button" size="xs" color="neutral" variant="link" label="Reset" :disabled="disabled" @click="reset" /></div>
    <p v-if="pending && !busy && !error" class="player-picker-hint">Load the skin to use this player.</p>
  </div>
</template>

<style scoped>
.player-picker-status { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 8px; color: var(--ui-text-muted); font-size: 12px; min-height: 24px; }
.player-picker-hint { color: var(--ui-text-muted); margin-top: 4px; font-size: 12px; }
</style>
