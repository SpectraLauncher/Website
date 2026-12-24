<script setup lang="ts">
import { Editor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'

const props = defineProps<{
  /** Where a picked file is sent. The endpoint answers with { url }. */
  uploadTo: string
  rows?: number
}>()

// The editor's own JSON, not HTML: the server renders it, so nothing a browser
// composes is ever stored or echoed back. See shared/utils/post-doc.
const doc = defineModel<Record<string, any>>({ default: () => ({ type: 'doc', content: [] }) })

const { t } = useI18n()
const toast = useToast()

const editor = shallowRef<Editor>()
const file = useTemplateRef<HTMLInputElement>('file')
const busy = ref(false)
const dropping = ref(false)

onMounted(() => {
  editor.value = new Editor({
    extensions: [StarterKit, PostImage, Callout, HtmlBlock],
    content: doc.value,
    editorProps: {
      // An inline style, not a min-h-[...] class: Tailwind only generates the
      // classes it finds written out, so a height built at runtime never existed.
      attributes: {
        class: 'prose prose-invert max-w-none px-5 py-4 focus:outline-none',
        style: `min-height: ${(props.rows ?? 12) * 1.6}rem`,
      },
    },
    onUpdate: ({ editor }) => { doc.value = editor.getJSON() },
  })
})

onBeforeUnmount(() => editor.value?.destroy())

// A picture is uploaded the moment it is picked, so the document only ever
// holds an address the store already has — a body referring to a file that was
// never sent would render a broken image on the published page.
async function upload(chosen: File | null | undefined) {
  if (!chosen || busy.value) return

  busy.value = true

  try {
    const { url } = await $fetch<{ url: string }>(props.uploadTo, {
      method: 'POST',
      body: chosen,
      headers: { 'content-type': chosen.type },
    })

    editor.value?.chain().focus().setPostImage({ src: url, alt: '' }).run()
  }
  catch (e: any) {
    toast.add({
      title: e?.data?.statusMessage || t('auth.genericError'),
      color: 'error',
      icon: 'i-uil-exclamation-triangle',
    })
  }
  finally {
    busy.value = false
    if (file.value) file.value.value = ''
  }
}

function drop(event: DragEvent) {
  dropping.value = false
  upload(event.dataTransfer?.files?.[0])
}

// B, I and S are letters in the editor's own weight, as in every editor. The
// rest keep icons.
//
// To add a button: one entry in the group it belongs to, plus an `editor.<id>`
// string in both locales.
const chain = () => editor.value!.chain().focus()

const BLOCKS = [
  { id: 'heading2', icon: 'i-uil-text-size', active: () => editor.value?.isActive('heading', { level: 2 }), run: () => chain().toggleHeading({ level: 2 }).run() },
  { id: 'heading3', icon: 'i-uil-text', active: () => editor.value?.isActive('heading', { level: 3 }), run: () => chain().toggleHeading({ level: 3 }).run() },
  { id: 'bulletList', icon: 'i-uil-list-ul', run: () => chain().toggleBulletList().run() },
  { id: 'orderedList', icon: 'i-uil-list-ol', run: () => chain().toggleOrderedList().run() },
  { id: 'blockquote', icon: 'i-uil-left-indent-alt', run: () => chain().toggleBlockquote().run() },
  { id: 'codeBlock', icon: 'i-uil-arrow', run: () => chain().toggleCodeBlock().run() },
  { id: 'htmlBlock', icon: 'i-uil-brackets-curly', run: () => chain().toggleHtmlBlock().run() },
]

const MARKS = [
  { id: 'bold', letter: 'B', class: 'font-extrabold', run: () => chain().toggleBold().run() },
  { id: 'italic', letter: 'I', class: 'font-serif italic', run: () => chain().toggleItalic().run() },
  { id: 'strike', letter: 'S', class: 'line-through', run: () => chain().toggleStrike().run() },
  { id: 'code', icon: 'i-uil-programming-language', run: () => chain().toggleCode().run() },
]

const TONES = [
  { id: 'info', icon: 'i-uil-info-circle' },
  { id: 'warn', icon: 'i-uil-exclamation-circle' },
  { id: 'success', icon: 'i-uil-check' },
] as const

const insertCallout = (tone: 'info' | 'warn' | 'success') => chain().toggleCallout(tone).run()

// The address is asked for in a dialog rather than typed into the document, so a
// link is one step and an author cannot leave half of one behind.
//
// Not window.prompt for the same reasons useConfirm exists: it blocks the page,
// cannot be styled, and some browsers offer to suppress every later one. Local
// rather than a shared composable because this is the only place that asks for
// a line of text back.
const linkOpen = ref(false)
const linkHref = ref('')
const linkInput = useTemplateRef<{ inputRef?: HTMLInputElement }>('linkInput')

function askForLink() {
  linkHref.value = String(editor.value?.getAttributes('link').href ?? '')
  linkOpen.value = true
  nextTick(() => linkInput.value?.inputRef?.focus())
}

function applyLink() {
  const href = linkHref.value.trim()
  linkOpen.value = false

  // An empty address is how a link is taken off the selected words.
  if (!href) {
    chain().extendMarkRange('link').unsetLink().run()
    return
  }

  chain().extendMarkRange('link').setLink({ href }).run()
}

const linkValid = computed(() => {
  const href = linkHref.value.trim()
  if (!href) return true

  // The renderer refuses anything that is not http(s) or a path of ours, so say
  // so here rather than dropping it silently on save.
  return /^https?:\/\//i.test(href) || href.startsWith('/')
})

const active = (id: string) => Boolean(editor.value?.isActive(id))
</script>

<template>
  <div
    class="overflow-clip rounded-xl border transition-colors"
    :class="dropping ? 'border-primary bg-primary/5' : 'border-raised-line bg-raised'"
    @dragover.prevent="dropping = true"
    @dragleave.prevent="dropping = false"
    @drop.prevent="drop"
  >
    <!-- Stays under the site bar while a long article scrolls, so formatting is
         never a trip back to the top. overflow-clip above keeps this possible:
         overflow-hidden would make the box a scroller and pin nothing. -->
    <div class="sticky top-[calc(72px+var(--site-banner,0px))] z-10 flex flex-wrap items-center gap-0.5 border-b border-raised-line bg-raised p-1.5">
      <UButton
        v-for="mark in MARKS"
        :key="mark.id"
        size="xs"
        color="neutral"
        :variant="active(mark.id) ? 'subtle' : 'ghost'"
        :icon="mark.icon"
        :aria-label="t(`editor.${mark.id}`)"
        :title="t(`editor.${mark.id}`)"
        @click="mark.run()"
      >
        <span v-if="mark.letter" class="w-4 text-sm" :class="mark.class">{{ mark.letter }}</span>
      </UButton>

      <UButton
        size="xs"
        color="neutral"
        :variant="active('link') ? 'subtle' : 'ghost'"
        icon="i-uil-link"
        :aria-label="t('editor.link')"
        :title="t('editor.link')"
        @click="askForLink"
      />

      <span class="mx-1 h-5 w-px bg-raised-line"></span>

      <UButton
        v-for="block in BLOCKS"
        :key="block.id"
        size="xs"
        color="neutral"
        :variant="(block.active ? block.active() : active(block.id)) ? 'subtle' : 'ghost'"
        :icon="block.icon"
        :aria-label="t(`editor.${block.id}`)"
        :title="t(`editor.${block.id}`)"
        @click="block.run()"
      />

      <span class="mx-1 h-5 w-px bg-raised-line"></span>

      <UButton
        v-for="tone in TONES"
        :key="tone.id"
        size="xs"
        color="neutral"
        :variant="editor?.isActive('callout', { tone: tone.id }) ? 'subtle' : 'ghost'"
        :icon="tone.icon"
        :aria-label="t(`editor.callout.${tone.id}`)"
        :title="t(`editor.callout.${tone.id}`)"
        @click="insertCallout(tone.id)"
      />

      <span class="mx-1 h-5 w-px bg-raised-line"></span>

      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-uil-minus"
        :aria-label="t('editor.divider')"
        :title="t('editor.divider')"
        @click="chain().setHorizontalRule().run()"
      />

      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        :icon="busy ? 'i-uil-spinner-alt' : 'i-uil-image-plus'"
        :class="busy && 'animate-spin'"
        :disabled="busy"
        :aria-label="t('editor.image')"
        :title="t('editor.image')"
        @click="file?.click()"
      />

      <input
        ref="file"
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        class="hidden"
        @change="upload(($event.target as HTMLInputElement).files?.[0])"
      >

      <span class="mx-1 h-5 w-px bg-raised-line"></span>

      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-uil-corner-up-left-alt"
        :disabled="!editor?.can().undo()"
        :aria-label="t('editor.undo')"
        :title="t('editor.undo')"
        @click="chain().undo().run()"
      />
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-uil-corner-up-right-alt"
        :disabled="!editor?.can().redo()"
        :aria-label="t('editor.redo')"
        :title="t('editor.redo')"
        @click="chain().redo().run()"
      />

      <span class="ml-auto pr-1.5 text-xs text-dimmed">{{ t('editor.dropHint') }}</span>
    </div>

    <div class="border-b border-raised-line px-3 py-1.5">
      <UiUploadHint id="postImage" />
    </div>

    <EditorContent :editor="editor" />

    <UModal v-model:open="linkOpen" :title="t('editor.link')">
      <template #body>
        <UFormField
          :label="t('editor.linkAddress')"
          :help="t('editor.linkHelp')"
          :error="linkValid ? undefined : t('editor.linkInvalid')"
        >
          <UInput
            ref="linkInput"
            v-model="linkHref"
            size="lg"
            class="w-full"
            placeholder="https://"
            @keydown.enter.prevent="linkValid && applyLink()"
          />
        </UFormField>
      </template>

      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            variant="ghost"
            color="neutral"
            :label="t('catalog.cancel')"
            @click="linkOpen = false"
          />
          <UButton
            :disabled="!linkValid"
            :label="t(linkHref.trim() ? 'editor.linkApply' : 'editor.linkRemove')"
            @click="applyLink"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
