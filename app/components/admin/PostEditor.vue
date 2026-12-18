<script setup lang="ts">
import type { AdminPost } from '~/types/post'

const props = defineProps<{ post: AdminPost, recipientCount?: number }>()
const emit = defineEmits<{ saved: [AdminPost], removed: [string] }>()

const { t, locale } = useI18n()
const localePath = useLocalePath()
const toast = useToast()
const { ask } = useConfirm()

const draft = reactive({
  title: props.post.title,
  summary: props.post.summary,
  slug: props.post.slug ?? '',
  body: props.post.body,
  cover: props.post.cover,
})

const busy = ref('')
const cover = useTemplateRef<HTMLInputElement>('cover')

// An address nobody typed is the normal case: it follows the title until the
// author edits it, and then it stops moving — a published address that keeps
// rewriting itself breaks every link anybody shared.
const slugPinned = ref(Boolean(props.post.slug))

watch(() => draft.title, (title) => {
  if (!slugPinned.value) draft.slug = normalizeSlug(title.slice(0, 80))
})

const slugProblemNow = computed(() => (draft.slug ? slugProblem(draft.slug) : null))

const path = computed(() => `/api/admin/posts/${props.post.id}`)
const isArticle = computed(() => props.post.kind === 'article')

const when = (ms: number) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms))

async function run(key: string, fn: () => Promise<unknown>) {
  busy.value = key
  try { await fn() }
  catch (e: any) {
    toast.add({
      title: e?.data?.statusMessage || t('auth.genericError'),
      color: 'error',
      icon: 'i-uil-exclamation-triangle',
    })
  }
  finally { busy.value = '' }
}

const save = (extra: Record<string, unknown> = {}) => run('save', async () => {
  const { post } = await $fetch<{ post: AdminPost }>(path.value, {
    method: 'PATCH',
    body: { ...draft, ...extra },
  })

  emit('saved', post)
  toast.add({ title: t('posts.saved'), icon: 'i-uil-check' })
})

// The cover goes through the same endpoint as a picture in the body, so the
// store records it against this post and the old one is dropped on save.
const uploadCover = (file: File | null | undefined) => file && run('cover', async () => {
  const { url } = await $fetch<{ url: string }>(`${path.value}/image`, {
    method: 'POST',
    body: file,
    headers: { 'content-type': file.type },
  })

  draft.cover = url
  await save({ cover: url })
})

const remove = () => run('remove', async () => {
  if (!await ask({ title: t('posts.removeAsk'), body: draft.title, danger: true })) return

  await $fetch(path.value, { method: 'DELETE' })
  emit('removed', props.post.id)
})

const send = () => run('send', async () => {
  const ok = await ask({
    title: t('posts.sendAsk'),
    body: draft.title,
    confirmLabel: t('posts.send', { n: '' }).trim(),
  })
  if (!ok) return

  const { queued } = await $fetch<{ queued: number }>(
    `/api/admin/newsletter/${props.post.id}/send`, { method: 'POST' })

  toast.add({ title: t('posts.sentTo', { n: queued }), icon: 'i-uil-check' })
  emit('saved', { ...props.post, sent: Date.now(), recipients: queued })
})

// What the preview tab shows is this draft, saved or not; it follows each edit
// while it stays open.
const snapshot = () => writePostPreview(props.post.id, {
  title: draft.title,
  summary: draft.summary,
  cover: draft.cover,
  body: draft.body,
})

let snapshotTimer: ReturnType<typeof setTimeout> | undefined
watch(draft, () => {
  clearTimeout(snapshotTimer)
  snapshotTimer = setTimeout(snapshot, 300)
}, { deep: true })
onBeforeUnmount(() => clearTimeout(snapshotTimer))

const previewPath = computed(() => localePath(`/admin/preview/${props.post.id}`))

const more = computed(() => [[{
  label: t('posts.remove'),
  icon: 'i-uil-trash-alt',
  color: 'error' as const,
  onSelect: remove,
}]])
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-2">
      <slot name="nav" />

      <div class="ml-auto flex flex-wrap items-center gap-2">
        <span v-if="isArticle && post.published" class="hidden text-xs text-dimmed sm:inline">
          {{ when(post.published) }}
        </span>
        <UBadge
          v-if="isArticle"
          variant="subtle"
          :color="post.status === 'published' ? 'success' : 'neutral'"
          :label="t(post.status === 'published' ? 'posts.published' : 'posts.draft')"
        />
        <UBadge
          v-else
          variant="subtle"
          :color="post.sent ? 'success' : 'neutral'"
          :label="t(post.sent ? 'posts.sentBadge' : 'posts.unsent')"
        />

        <UButton
          v-if="isArticle"
          color="neutral"
          variant="subtle"
          icon="i-uil-eye"
          trailing-icon="i-uil-external-link-alt"
          :label="t('posts.preview')"
          :to="previewPath"
          target="_blank"
          @click="snapshot"
        />

        <UButton
          color="neutral"
          variant="subtle"
          icon="i-uil-check"
          :loading="busy === 'save'"
          :label="t('posts.save')"
          @click="save()"
        />

        <!-- An issue is not a page anybody visits: it is written, then it is sent.
             Publishing it would put it nowhere. -->
        <template v-if="isArticle">
          <UButton
            v-if="post.status === 'draft'"
            icon="i-uil-upload"
            :loading="busy === 'save'"
            :label="t('posts.publish')"
            @click="save({ status: 'published' })"
          />
          <UButton
            v-else
            color="neutral"
            variant="subtle"
            icon="i-uil-file-edit-alt"
            :loading="busy === 'save'"
            :label="t('posts.unpublish')"
            @click="save({ status: 'draft' })"
          />
        </template>

        <!-- An issue goes out once. After that the button is a record of when. -->
        <UButton
          v-else-if="!post.sent"
          icon="i-uil-envelope"
          :loading="busy === 'send'"
          :label="t('posts.send', { n: recipientCount ?? 0 })"
          @click="send"
        />
        <span v-else class="text-sm text-dimmed">
          {{ t('posts.sentAlready', { date: when(post.sent!), n: post.recipients }) }}
        </span>

        <UDropdownMenu :items="more" :content="{ align: 'end' }">
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-uil-ellipsis-v"
            :loading="busy === 'remove'"
            :aria-label="t('posts.more')"
          />
        </UDropdownMenu>
      </div>
    </div>

    <!-- The draft is laid out as the article will be read: title, summary,
         cover, then the body, at the width of the published page. -->
    <UiPanel class="px-5 py-6 sm:px-8 sm:py-9">
      <div class="mx-auto flex max-w-3xl flex-col gap-5">
        <div class="flex flex-col gap-2">
          <input
            v-model="draft.title"
            :aria-label="t('posts.title')"
            :placeholder="t('posts.titlePlaceholder')"
            class="w-full rounded-lg bg-transparent px-1 text-3xl font-extrabold tracking-tight text-highlighted outline-none placeholder:text-dimmed focus-visible:ring-2 focus-visible:ring-primary/60 sm:text-4xl"
          >

          <div v-if="isArticle" class="flex flex-col gap-1 px-1">
            <label class="flex items-center gap-1 font-mono text-sm text-dimmed">
              <span class="shrink-0">usespectra.app/news/</span>
              <input
                v-model="draft.slug"
                :aria-label="t('posts.address')"
                :placeholder="t('posts.title').toLowerCase()"
                class="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-default outline-none placeholder:text-dimmed hover:bg-white/5 focus-visible:bg-white/5 focus-visible:ring-2 focus-visible:ring-primary/60"
                @input="slugPinned = true"
              >
            </label>
            <p v-if="slugProblemNow" class="text-xs text-error">
              {{ t(`catalog.slugProblems.${slugProblemNow}`) }}
            </p>
          </div>
        </div>

        <UFormField :help="t('posts.summaryHint')">
          <UTextarea
            v-model="draft.summary"
            autoresize
            :rows="2"
            variant="soft"
            size="xl"
            :aria-label="t('posts.summary')"
            :placeholder="t('posts.summaryPlaceholder')"
            class="w-full"
            :ui="{ base: 'text-lg text-muted' }"
          />
        </UFormField>

        <div v-if="isArticle" class="flex flex-col gap-2">
          <!-- The true shape, not a card's: this is where the author decides
               whether the picture they picked is the right one. -->
          <div v-if="draft.cover" class="group relative">
            <img :src="draft.cover" alt="" class="h-auto w-full rounded-2xl border border-panel-line">
            <UButton
              class="absolute right-3 top-3"
              color="neutral"
              icon="i-uil-image-edit"
              :loading="busy === 'cover'"
              :label="t('posts.replaceCover')"
              @click="cover?.click()"
            />
          </div>
          <button
            v-else
            type="button"
            class="flex aspect-[16/6] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-raised-line text-sm text-muted transition-colors hover:border-primary/60 hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
            :disabled="busy === 'cover'"
            @click="cover?.click()"
          >
            <UIcon :name="busy === 'cover' ? 'i-uil-spinner-alt' : 'i-uil-image-plus'" class="size-7" :class="busy === 'cover' && 'animate-spin'" />
            {{ t('posts.uploadCover') }}
          </button>
          <input
            ref="cover"
            type="file"
            :accept="acceptAttribute(MOVING_IMAGE_TYPES)"
            class="hidden"
            @change="uploadCover(($event.target as HTMLInputElement).files?.[0])"
          >
          <UiUploadHint id="postImage" />
        </div>

        <UiRichEditor v-model="draft.body" :upload-to="`${path}/image`" :rows="28" />
      </div>
    </UiPanel>
  </div>
</template>
