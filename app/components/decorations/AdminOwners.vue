<script setup lang="ts">
import type { Decoration } from '~~/shared/utils/decorations'

interface Owner {
  user: { id: string, username: string | null }
  source: 'purchase' | 'grant'
  created: number
  kind?: 'item' | 'bundle'
  bundle?: string | null
  status?: 'completed' | 'refunded'
  grantedBy?: string
  holds: boolean
}

const props = defineProps<{ item: Decoration }>()
const { data, refresh, status } = await useFetch<{ owners: Owner[] }>(() => `/api/admin/decorations/${encodeURIComponent(props.item.id)}/owners`)
const owners = computed(() => data.value?.owners ?? [])
const holders = computed(() => new Set(owners.value.filter(row => row.holds).map(row => row.user.id)).size)
const username = ref('')
const busy = ref(false)
const problem = ref('')
const notice = ref('')
const when = (ms: number) => new Date(ms).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })
const source = (row: Owner) => row.source === 'grant'
  ? `Given by ${row.grantedBy || 'staff'}`
  : row.kind === 'bundle' ? `Bought in the set ${row.bundle}` : 'Bought on its own'

async function grant() {
  const name = username.value.trim()
  if (!name) return
  busy.value = true; problem.value = ''; notice.value = ''
  try {
    const result = await $fetch<{ granted: boolean, user: { username: string } }>(`/api/admin/decorations/${encodeURIComponent(props.item.id)}/grants`, { method: 'POST', body: { username: name } })
    notice.value = result.granted ? `${result.user.username} now has ${props.item.title}.` : `${result.user.username} was already given ${props.item.title}.`
    username.value = ''
    await refresh()
  }
  catch (error: any) { problem.value = error.data?.statusMessage || 'The decoration could not be given.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="grid gap-5">
    <form class="flex flex-wrap gap-3" @submit.prevent="grant">
      <AccountUserInput v-model="username" placeholder="Spectra username" :aria-label="`Give ${item.title} to`" class="min-w-0 flex-1" :disabled="busy" />
      <UButton type="submit" icon="i-uil-gift" :loading="busy" :disabled="!username.trim()" label="Give decoration" />
    </form>
    <p v-if="problem" class="text-sm text-red-300" role="alert">{{ problem }}</p>
    <p v-if="notice" class="text-sm text-muted" role="status">{{ notice }}</p>

    <div>
      <p class="text-sm text-muted">{{ holders }} {{ holders === 1 ? 'account can' : 'accounts can' }} wear it now.</p>
      <ul class="mt-3">
        <li v-for="row in owners" :key="`${row.source}:${row.user.id}:${row.created}`" class="flex flex-wrap items-center justify-between gap-2 border-t border-panel-line py-3">
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold">{{ row.user.username || row.user.id }}</p>
            <p class="mt-0.5 text-xs text-muted">{{ source(row) }} · {{ when(row.created) }}</p>
          </div>
          <UBadge v-if="row.status === 'refunded'" :color="row.holds ? 'neutral' : 'error'" variant="subtle" :label="row.holds ? 'Refunded, still has it' : 'Refunded, no access'" />
          <UBadge v-else color="success" variant="subtle" :label="row.source === 'grant' ? 'Granted' : 'Paid'" />
        </li>
      </ul>
      <p v-if="status !== 'pending' && !owners.length" class="mt-3 text-sm text-muted">Nobody has bought or been given this decoration yet.</p>
    </div>
  </div>
</template>
