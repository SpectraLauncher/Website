<script setup lang="ts">
/**
 * The default share card. Satori draws a subset of CSS: every element needs an
 * explicit flex display, and gradients go in inline styles.
 */
withDefaults(defineProps<{
  title?: string
  description?: string
  /** What the page is: "Tool", "News", "Legal". Left out on the home page. */
  kind?: string
}>(), {
  title: 'Spectra',
  description: '',
  kind: '',
})
// A title inferred from the page arrives with the site name appended; the card shows the brand on its own.
const clean = (text: string) => text.replace(/\s+[—|-]\s+Spectra(?: Launcher)?$/, '')
</script>

<template>
  <div
    class="relative flex h-full w-full flex-col justify-between overflow-hidden p-16 text-white"
    style="font-family: Inter, sans-serif; background-color: #05080f; background-image: radial-gradient(circle at 92% 8%, rgba(90, 0, 224, 0.45), transparent 46%), radial-gradient(circle at 4% 104%, rgba(127, 255, 63, 0.22), transparent 42%), radial-gradient(circle at 62% 120%, rgba(100, 160, 216, 0.25), transparent 45%)"
  >
    <div class="flex items-center">
      <img src="/logo-transparent.png" width="50" height="52">
      <div class="ml-4 flex text-3xl font-semibold tracking-tight">Spectra</div>
      <div v-if="kind" class="ml-5 flex rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xl font-semibold text-[#b5bdc9]">{{ kind }}</div>
    </div>

    <div class="flex w-full flex-col">
      <div class="flex font-bold leading-tight tracking-tight" :class="clean(title).length > 30 ? 'text-6xl' : 'text-7xl'" style="max-width: 1000px">
        {{ clean(title).length > 60 ? `${clean(title).slice(0, 60)}…` : clean(title) }}
      </div>
      <div v-if="description" class="mt-6 flex text-3xl leading-snug text-[#a0aab8]" style="max-width: 960px">
        {{ description.length > 140 ? `${description.slice(0, 140)}…` : description }}
      </div>
    </div>

    <div class="flex w-full items-center justify-between">
      <div class="flex h-1.5 w-72 rounded-full" style="background-image: linear-gradient(90deg, #e0ff3a, #7fff3f, #64a0d8, #5a00e0)" />
      <div class="flex text-2xl text-[#8b95a5]">usespectra.app</div>
    </div>
  </div>
</template>
