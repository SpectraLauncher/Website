<script setup lang="ts">
const props = defineProps<{
  itemType: ReportItemType
  itemId: string
  label?: string
  size?: 'xs' | 'sm' | 'md'
  externalTrigger?: boolean
}>()

const { t } = useI18n()
const session = useAuthSession()
const signedIn = computed(() => Boolean(session.value.data))

const open = defineModel<boolean>('open', { default: false })
const reason = ref<ReportReason>('spam')
const body = ref('')
const busy = ref(false)
const error = ref('')
const sent = ref(false)
const proofUrl = ref('')
const code = ref('')
const found = ref<boolean | null>(null)

const claiming = computed(() => reason.value === CLAIM_REASON)
const reasons = computed(() => REPORT_REASONS
  .filter(value => value !== CLAIM_REASON || props.itemType === 'project')
  .map(value => ({ value, label: t(`reports.reasons.${value}`) })))

watch(claiming, async (value) => {
  if (!value || code.value) return
  try {
    code.value = (await $fetch<{ code: string }>(`/api/catalog/project/${props.itemId}/claim-code`)).code
  }
  catch {
    error.value = t('auth.genericError')
  }
})

async function copyCode() {
  await navigator.clipboard?.writeText(code.value).catch(() => {})
}

async function send() {
  if (!body.value.trim() || (claiming.value && !proofUrl.value.trim())) return

  busy.value = true
  error.value = ''
  try {
    const res = await $fetch<{ report: { claim: { found: boolean | null } | null } }>('/api/catalog/reports', {
      method: 'POST',
      body: {
        reason: reason.value,
        itemType: props.itemType,
        itemId: props.itemId,
        body: body.value,
        proofUrl: claiming.value ? proofUrl.value : undefined,
      },
    })
    found.value = res.report.claim?.found ?? null
    sent.value = true
    body.value = ''
  }
  catch (e: any) {
    error.value = e?.data?.statusMessage || t('auth.genericError')
  }
  finally {
    busy.value = false
  }
}

// Reopening after a send should start clean rather than show the thank-you.
watch(open, (value) => {
  if (value) {
    sent.value = false
    error.value = ''
  }
})
</script>

<template>
  <UModal v-if="signedIn" v-model:open="open" :title="t('reports.title')">
    <UButton
      v-if="!externalTrigger"
      :size="props.size ?? 'xs'"
      variant="ghost"
      color="neutral"
      icon="i-uil-exclamation-octagon"
      :label="props.label"
      :aria-label="t('reports.title')"
    />

    <template #body>
      <div v-if="sent" class="space-y-3 text-center">
        <UIcon name="i-uil-check-square" class="size-8 text-primary" />
        <p class="text-sm">{{ t('reports.thanks') }}</p>
        <p v-if="claiming" class="text-sm text-muted">{{ t(found ? 'reports.claim.found' : 'reports.claim.notFound') }}</p>
      </div>

      <div v-else class="space-y-4">
        <p class="text-sm text-muted">{{ t('reports.intro') }}</p>

        <UFormField :label="t('reports.reason')">
          <USelect v-model="reason" :items="reasons" value-key="value" class="w-full" />
        </UFormField>

        <template v-if="claiming">
          <p class="text-sm text-muted">{{ t('reports.claim.intro') }}</p>
          <UFormField :label="t('reports.claim.code')">
            <div class="flex gap-2">
              <UInput :model-value="code" readonly class="w-full font-mono" />
              <UButton color="neutral" variant="subtle" icon="i-uil-copy" :aria-label="t('reports.claim.copy')" :disabled="!code" @click="copyCode" />
            </div>
          </UFormField>
          <UFormField :label="t('reports.claim.proof')" :hint="t('reports.claim.proofHosts')">
            <UInput v-model="proofUrl" type="url" placeholder="https://modrinth.com/mod/…" class="w-full" />
          </UFormField>
        </template>

        <UFormField :label="t('reports.details')">
          <UTextarea
            v-model="body"
            :rows="4"
            :maxlength="2000"
            :placeholder="t('reports.detailsHint')"
            class="w-full"
          />
        </UFormField>

        <UAlert v-if="error" color="error" variant="subtle" :description="error" />
      </div>
    </template>

    <template v-if="!sent" #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          variant="ghost"
          color="neutral"
          :label="t('catalog.cancel')"
          @click="open = false"
        />
        <UButton
          color="error"
          :disabled="!body.trim() || (claiming && !proofUrl.trim())"
          :loading="busy"
          :label="t('reports.send')"
          @click="send"
        />
      </div>
    </template>
  </UModal>
</template>
