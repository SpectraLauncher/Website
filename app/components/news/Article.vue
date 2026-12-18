<script setup lang="ts">
defineProps<{
  title: string
  summary: string
  cover: string | null
  html: string
  published: number | null
}>()

const { locale } = useI18n()

const when = (ms: number | null) =>
  (ms ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'long' }).format(new Date(ms)) : '')
</script>

<template>
  <article>
    <p v-if="published" class="text-xs font-semibold uppercase tracking-wide text-dimmed">
      {{ when(published) }}
    </p>
    <h1 class="mt-2 text-3xl font-extrabold tracking-tight text-highlighted sm:text-4xl">
      {{ title }}
    </h1>
    <p v-if="summary" class="mt-3 text-pretty text-lg text-muted">
      {{ summary }}
    </p>

    <!-- Its own height: the cover is stored bounded to 1600px on the longer
         side and otherwise untouched, so the shape is the author's. A fixed
         box here cropped the top and bottom off everything taller than 3:1. -->
    <img
      v-if="cover"
      :src="cover"
      alt=""
      class="mt-7 h-auto w-full rounded-2xl border border-panel-line"
    >

    <!-- eslint-disable-next-line vue/no-v-html -- built from the stored document
         by an allowlist; see shared/utils/post-doc -->
    <div
      class="prose prose-invert mt-7 max-w-none break-words prose-a:text-primary"
      v-html="html"
    />

    <slot />
  </article>
</template>
