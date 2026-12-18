<script setup lang="ts">
import type { AdminPost } from '~/types/post'
import { renderPostDoc } from '~~/shared/utils/post-doc'

definePageMeta({ middleware: 'admin' })

const route = useRoute()
const { t } = useI18n()
const id = computed(() => String(route.params.id ?? ''))

// The saved post is what a fresh tab can show; the editor's unsaved draft, when
// it left one, replaces it as soon as the page runs in the browser.
const { data } = await useFetch<{ post: AdminPost }>(() => `/api/admin/posts/${encodeURIComponent(id.value)}`)

const local = ref<PostPreview | null>(null)
const shown = computed(() => local.value ?? data.value?.post ?? null)
const html = computed(() => renderPostDoc(shown.value?.body))

const load = () => { local.value = readPostPreview(id.value) }
const follow = (event: StorageEvent) => { if (event.key === postPreviewKey(id.value)) load() }

onMounted(() => {
  load()
  window.addEventListener('storage', follow)
})
onBeforeUnmount(() => window.removeEventListener('storage', follow))

useSeoMeta({
  title: () => `${t('posts.preview')}: ${shown.value?.title || t('posts.draft')}`,
  robots: 'noindex',
})
</script>

<template>
  <UiPageShell width="max-w-3xl">
    <div class="mb-8 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-highlighted">
      <UIcon name="i-uil-eye" class="size-5 shrink-0 text-primary" />
      <span>{{ t('posts.previewNote') }}</span>
    </div>

    <NewsArticle
      v-if="shown"
      :title="shown.title || t('posts.draft')"
      :summary="shown.summary"
      :cover="shown.cover"
      :html="html"
      :published="data?.post.published ?? null"
    />
  </UiPageShell>
</template>
