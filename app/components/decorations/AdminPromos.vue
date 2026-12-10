<script setup lang="ts">
// Promotional codes: each makes a number of decoration purchases free, once per
// account and per Minecraft profile. Players type them beside the Buy button.
interface Promo { code: string, freePurchases: number, expires: number | null, active: boolean, created: number, used: number, accounts: number }
const { data, refresh } = await useFetch<{ items: Promo[] }>('/api/admin/decorations/promos')
const code = ref('')
const free = ref(2)
const until = ref('')
const busy = ref('')
const problem = ref('')

const endOfDay = (date: string) => date ? new Date(`${date}T23:59:59`).getTime() : null
const dateOf = (ms: number | null) => ms ? new Date(ms).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No end date'
const expired = (promo: Promo) => Boolean(promo.expires && promo.expires <= Date.now())

async function save(body: { code: string, freePurchases: number, expires: number | null, active: boolean }, key: string) {
  busy.value = key; problem.value = ''
  try { await $fetch('/api/admin/decorations/promos', { method: 'POST', body }); await refresh(); return true }
  catch (error: any) { problem.value = error.data?.statusMessage || 'The code could not be saved.'; return false }
  finally { busy.value = '' }
}
async function create() {
  if (await save({ code: code.value, freePurchases: free.value, expires: endOfDay(until.value), active: true }, 'new')) { code.value = ''; until.value = '' }
}
const toggle = (promo: Promo) => save({ code: promo.code, freePurchases: promo.freePurchases, expires: expired(promo) ? null : promo.expires, active: !promo.active }, promo.code)
</script>

<template>
  <UiPanel class="p-6">
    <h2 class="text-lg font-semibold">Promo codes</h2>
    <p class="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
      A code makes the given number of purchases free for each account, counted per Spectra account and per Minecraft profile. A set counts as one purchase. Only accounts with a premium Minecraft profile can buy, so a code cannot be collected again with a new Spectra account.
    </p>
    <form class="mt-5 flex flex-wrap items-end gap-3" @submit.prevent="create">
      <UFormField label="Code" class="min-w-48 flex-1">
        <UInput v-model="code" placeholder="WELCOME2" maxlength="32" class="w-full" />
      </UFormField>
      <UFormField label="Free purchases per account">
        <UInputNumber v-model="free" :min="1" :max="20" class="w-32" />
      </UFormField>
      <UFormField label="Ends (optional)">
        <UInput v-model="until" type="date" />
      </UFormField>
      <UButton type="submit" :loading="busy === 'new'" :disabled="code.trim().length < 3" label="Save code" />
    </form>
    <p v-if="problem" class="mt-4 text-sm text-red-300" role="alert">{{ problem }}</p>
    <div v-for="promo in data?.items" :key="promo.code" class="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-panel-line pt-4">
      <div>
        <p class="font-mono text-sm font-semibold">{{ promo.code }}</p>
        <p class="mt-1 text-xs text-muted">
          {{ promo.freePurchases }} free {{ promo.freePurchases === 1 ? 'purchase' : 'purchases' }} per account · {{ expired(promo) ? 'Ended' : dateOf(promo.expires) }} ·
          used {{ promo.used }} {{ promo.used === 1 ? 'time' : 'times' }} by {{ promo.accounts }} {{ promo.accounts === 1 ? 'account' : 'accounts' }}
          <span v-if="!promo.active"> · Off</span>
        </p>
      </div>
      <UButton color="neutral" variant="subtle" size="sm" :loading="busy === promo.code" :label="promo.active ? 'Turn off' : 'Turn on'" @click="toggle(promo)" />
    </div>
    <p v-if="!data?.items.length" class="mt-5 text-sm text-muted">No codes yet.</p>
  </UiPanel>
</template>
