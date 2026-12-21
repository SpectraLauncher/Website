<script setup lang="ts">
import { CREATOR_MESSAGE_LIMIT, type CreatorConversation } from '~~/shared/utils/creator-messages'

const props = defineProps<{ endpoint: string, staff?: boolean }>()
const { t, locale } = useI18n()
const conversation = ref<CreatorConversation>()
const draft = ref('')
const attempt = ref<{ body: string, nonce: string }>()
const loading = ref(false)
const sending = ref(false)
const loadError = ref(false)
const sendError = ref(false)
const date = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }))

async function load(before?: number) {
  if (loading.value) return
  loading.value = true
  loadError.value = false
  try {
    const result = await $fetch<CreatorConversation>(props.endpoint, { query: { before } })
    if (before && conversation.value) result.messages.push(...conversation.value.messages)
    conversation.value = result
  }
  catch { loadError.value = true }
  finally { loading.value = false }
}

async function send() {
  const body = draft.value.trim()
  if (!body || sending.value || loading.value) return
  sending.value = true
  sendError.value = false
  try {
    if (attempt.value?.body !== body) attempt.value = { body, nonce: crypto.randomUUID() }
    await $fetch(props.endpoint, { method: 'POST', body: attempt.value })
    draft.value = ''
    attempt.value = undefined
    await load()
  }
  catch { sendError.value = true }
  finally { sending.value = false }
}

onMounted(() => load())
</script>

<template>
  <UiPanel class="space-y-4 p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-lg font-semibold text-highlighted">{{ conversation?.name || t('creators.messages.team') }}</h2>
      <UButton size="sm" variant="ghost" color="neutral" icon="i-uil-sync" :label="t('creators.messages.refresh')" :disabled="loading || sending" @click="load()" />
    </div>
    <p v-if="loadError" class="text-sm text-error" role="alert">{{ t('workspace.loadError') }}</p>
    <USkeleton v-if="loading && !conversation" class="h-24" />
    <template v-if="conversation">
      <UButton v-if="conversation.before" size="sm" variant="ghost" :label="t('creators.messages.older')" :disabled="loading || sending" @click="load(conversation.before ?? undefined)" />
      <ol v-if="conversation.messages.length" class="space-y-3" aria-live="polite">
        <li v-for="message in conversation.messages" :key="message.id" class="flex" :class="{ 'justify-end': message.fromStaff === Boolean(staff) }">
          <div class="min-w-0 max-w-[90%] rounded-lg border border-panel-line px-3 py-2 sm:max-w-[80%]" :class="message.fromStaff === Boolean(staff) ? 'bg-primary/10' : 'bg-elevated/45'">
            <div class="mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
              <span class="font-semibold text-highlighted">{{ message.fromStaff ? t('creators.messages.team') : conversation.name || t('creators.messages.you') }}</span>
              <time class="text-muted" :datetime="new Date(message.created).toISOString()">{{ date.format(message.created) }}</time>
            </div>
            <p class="whitespace-pre-wrap wrap-anywhere text-sm/relaxed">{{ message.body }}</p>
          </div>
        </li>
      </ol>
      <p v-else class="text-sm text-muted">{{ t(staff ? 'creators.messages.start' : 'creators.messages.empty') }}</p>
      <form v-if="conversation.writable" class="space-y-2 border-t border-panel-line pt-4" @submit.prevent="send">
        <UFormField :label="t('creators.messages.body')">
          <UTextarea v-model="draft" class="w-full" :rows="3" :maxlength="CREATOR_MESSAGE_LIMIT" :disabled="sending" required />
        </UFormField>
        <p v-if="sendError" class="text-sm text-error" role="alert">{{ t('creators.messages.sendError') }}</p>
        <UButton type="submit" icon="i-uil-message" :label="t('creators.messages.send')" :loading="sending" :disabled="!draft.trim() || loading" />
      </form>
    </template>
  </UiPanel>
</template>
