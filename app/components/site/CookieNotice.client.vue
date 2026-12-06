<script setup lang="ts">

const localePath = useLocalePath()
const { t } = useI18n()
const { choice, decide } = useCookieConsent()

// The old notice only informed; drop its leftover now that there is a real choice.
onMounted(() => {
  try { localStorage.removeItem('spectra_cookie_notice') }
  catch { /* nothing stored */ }
})
</script>

<template>
  <Transition
    enter-active-class="transition duration-300"
    enter-from-class="translate-y-4 opacity-0"
    leave-active-class="transition duration-200"
    leave-to-class="translate-y-4 opacity-0"
  >
    <div
      v-if="choice === null"
      role="region"
      :aria-label="t('cookieNotice.label')"
      class="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl rounded-2xl border border-zinc-600/50 bg-black/80 p-4 backdrop-blur-md sm:inset-x-6"
    >
      <div class="flex flex-wrap items-center gap-4">
        <UIcon name="i-pixelarticons-cake" class="size-5 shrink-0 text-primary" />

        <p class="min-w-0 flex-1 text-sm/relaxed text-muted">
          {{ t('cookieNotice.body') }}
          <NuxtLink :to="localePath('/cookies')" class="text-default underline underline-offset-2">
            {{ t('cookieNotice.more') }}
          </NuxtLink>
        </p>

        <div class="flex gap-2">
          <UButton size="sm" color="neutral" variant="subtle" class="rounded-xl" :label="t('cookieNotice.reject')" @click="decide('denied')" />
          <UButton size="sm" color="neutral" variant="subtle" class="rounded-xl" :label="t('cookieNotice.accept')" @click="decide('granted')" />
        </div>
      </div>
    </div>
  </Transition>
</template>
