<script setup lang="ts">
interface Article {
  id: string
  title: string
  summary: string
  html: string
  cover: string | null
  published: number | null
  updated: number | null
}

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()

const { data } = await useFetch<{ article: Article, reactions: ReactionState }>(
  () => `/api/news/${encodeURIComponent(String(route.params.slug ?? ''))}`)

const article = computed(() => data.value?.article)

useSeoMeta({
  title: () => article.value?.title ?? t('news.title'),
  description: () => article.value?.summary ?? '',
  ogImage: () => article.value?.cover ?? undefined,
  ogType: 'article',
})
if (!article.value?.cover) defineOgImage('Spectra', { title: () => article.value?.title ?? t('news.title'), description: () => article.value?.summary ?? '', kind: () => t('og.news') })
</script>

<template>
  <UiPageShell width="max-w-3xl">
    <NuxtLink
      :to="localePath('/news')"
      class="mb-6 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-default"
    >
      <UIcon name="i-uil-arrow-left" class="size-4" />
      {{ t('news.title') }}
    </NuxtLink>

    <NewsArticle
      v-if="article"
      :title="article.title"
      :summary="article.summary"
      :cover="article.cover"
      :html="article.html"
      :published="article.published"
    >
      <!-- After the piece, not before it: there is nothing to react to yet at
           the top of a page nobody has read. -->
      <NewsReactions
        v-if="data?.reactions"
        class="mt-8 border-t border-panel-line pt-6"
        :slug="String(route.params.slug ?? '')"
        :reactions="data.reactions"
      />
    </NewsArticle>

    <NewsSubscribe class="mt-10" />
  </UiPageShell>
</template>
