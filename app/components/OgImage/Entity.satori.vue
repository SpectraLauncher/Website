<script setup lang="ts">
/**
 * A card for one thing that has a picture: a project with its icon, a player
 * with their skin render, a decoration with its studio render.
 *
 * Separate from Spectra.satori because the picture is a column, not an
 * ornament. Satori draws a subset of CSS: every element needs an explicit
 * flex display, and an image has to be an absolute or root-relative URL.
 */
withDefaults(defineProps<{
  title?: string
  description?: string
  /** Absolute URL. The project's icon, the player's skin render, the decoration render. */
  image?: string
  /** "Mod", "Player", "Decoration" — what the thing is. */
  kind?: string
  /** Up to three "2.4M downloads" style pairs. */
  facts?: Array<{ value: string, label: string }>
  /** A render of a person or a decoration fills its column; an icon sits in a tile. */
  portrait?: boolean
}>(), {
  title: 'Spectra',
  description: '',
  image: '',
  kind: '',
  facts: () => [],
  portrait: false,
})
</script>

<template>
  <div
    class="flex h-full w-full overflow-hidden text-white"
    style="font-family: Inter, sans-serif; background-color: #05080f; background-image: radial-gradient(circle at 4% 104%, rgba(127, 255, 63, 0.18), transparent 40%), radial-gradient(circle at 40% 120%, rgba(100, 160, 216, 0.2), transparent 45%)"
  >
    <div class="flex h-full flex-1 flex-col justify-between p-16">
      <div class="flex items-center">
        <img src="/logo-transparent.png" width="50" height="52">
        <div class="ml-4 flex text-3xl font-semibold tracking-tight">Spectra</div>
        <div v-if="kind" class="ml-5 flex rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xl font-semibold text-[#b5bdc9]">{{ kind }}</div>
      </div>

      <div class="flex flex-col">
        <div class="flex text-7xl font-bold leading-tight tracking-tight">
          {{ title.length > 36 ? `${title.slice(0, 36)}…` : title }}
        </div>
        <div v-if="description" class="mt-6 flex text-3xl leading-snug text-[#a0aab8]">
          {{ description.length > 100 ? `${description.slice(0, 100)}…` : description }}
        </div>
      </div>

      <div class="flex w-full items-end justify-between">
        <div v-if="facts.length" class="flex items-center">
          <div v-for="fact in facts.slice(0, 3)" :key="fact.label" class="mr-12 flex flex-col">
            <div class="flex text-4xl font-bold">{{ fact.value }}</div>
            <div class="mt-1 flex text-xl text-[#8b95a5]">{{ fact.label }}</div>
          </div>
        </div>
        <div v-else class="flex h-1.5 w-56 rounded-full" style="background-image: linear-gradient(90deg, #e0ff3a, #7fff3f, #64a0d8, #5a00e0)" />
      </div>
    </div>

    <div
      v-if="image"
      class="flex h-full w-[440px] shrink-0 items-center justify-center"
      style="background-image: radial-gradient(circle at 50% 45%, rgba(90, 0, 224, 0.42), rgba(5, 8, 15, 0) 62%), linear-gradient(160deg, #141a2b 0%, #05080f 100%)"
    >
      <img v-if="portrait" :src="image" width="400" height="500" style="object-fit: contain">
      <img v-else :src="image" width="260" height="260" style="object-fit: cover; border-radius: 48px">
    </div>
  </div>
</template>
