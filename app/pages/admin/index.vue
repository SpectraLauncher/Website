<script setup lang="ts">
definePageMeta({ middleware: 'admin', layout: 'admin' })

const localePath = useLocalePath()
const route = useRoute()
const router = useRouter()
const auth = useAuthClient()
const session = useAuthSession()

interface Bucket { label: string, value: number }

interface Stats {
  generatedAt: number
  overview: { totalInstalls: number, dau: number, wau: number, mau: number, launches30: number, crashes30: number }
  activeSeries: Bucket[]
  versions: Bucket[]
  os: Bucket[]
  locales: Bucket[]
  loaders: Bucket[]
  mcVersions: Bucket[]
  features: Bucket[]
  shares: {
    overview: { created30: number, active: number, downloads30: number, storedBytes: number }
    series: Bucket[]
    recent: Array<Record<string, any>>
    loaders: Bucket[]
  } | null
}

interface AdminUser {
  id: string
  name: string | null
  username: string | null
  email: string
  image: string | null
  emailVerified: boolean
  banned: boolean
  role: string | null
  mcUsername: string | null
  createdAt: number
  lastSeen: number | null
  friends: number
  shares: number
}

const me = computed(() => session.value.data?.user as any)

const ROLE_LABEL: Record<string, string> = {
  owner: 'owner',
  admin: 'admin',
  moderator: 'moderator',
}


// Registry: one entry per section of the panel. An entry with `to` opens its
// own page instead of switching the tab, so the whole panel reads from one
// list. Adding a section is a line here plus a branch in the body below.
const { data: staff } = await useFetch<{ role: string | null }>('/api/admin/session')
const role = computed(() => staff.value?.role ?? null)

// The sections without an address of their own are the tabs this page renders;
// the sidebar in the layout links to them with ?tab=.
// The sidebar is in the layout now and links here with ?tab=, so the address is
// what picks the section — which also makes a tab linkable and survivable across
// a refresh, neither of which a plain ref gave.
const TABS = new Set(ADMIN_NAV.filter(entry => !entry.to).map(entry => entry.id))

const tab = computed({
  get: () => (TABS.has(String(route.query.tab)) ? String(route.query.tab) : 'overview'),
  set: value => router.replace({ query: { ...route.query, tab: value } }),
})

const subtitle = computed(() => {
  const email = me.value?.email || '—'
  return stats.value
    ? `${email} · dane z ${new Date(stats.value.generatedAt).toLocaleString('pl-PL')}`
    : email
})

const busy = ref('')
const error = ref('')
const notice = ref('')
const denied = ref(false)

watch(denied, (lost) => {
  if (lost) navigateTo({ path: localePath('/auth/login'), query: { next: localePath('/admin') } })
})

async function run(key: string, fn: () => Promise<any>) {
  busy.value = key
  error.value = ''
  notice.value = ''
  try {
    return await fn()
  }
  catch (e: any) {
    const status = e?.statusCode ?? e?.response?.status
    if (status === 401 || status === 403) {
      denied.value = true
      return
    }
    if (denied.value) return

    error.value = e?.data?.statusMessage || e?.message || 'Something went wrong. Please try again.'
  }
  finally {
    busy.value = ''
  }
}

const stats = ref<Stats | null>(null)

const loadStats = () => run('stats', async () => {
  try {
    stats.value = await $fetch<Stats>('/api/admin/stats')
    denied.value = false
  }
  catch (e: any) {
    if ([401, 403, 404].includes(e?.statusCode ?? e?.response?.status)) {
      denied.value = true
      return
    }
    throw e
  }
})

const users = ref<AdminUser[]>([])
const usersTotal = ref(0)
const search = ref('')

const loadUsers = () => run('users', async () => {
  const res = await $fetch<{ total: number, users: AdminUser[] }>('/api/admin/users', {
    query: { q: search.value.trim() }
  })
  users.value = res.users
  usersTotal.value = res.total
})

let searchTimer: ReturnType<typeof setTimeout> | undefined

watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(loadUsers, 350)
})

onBeforeUnmount(() => clearTimeout(searchTimer))

const editing = ref<string | null>(null)
const draft = reactive({ name: '', username: '' })

function startEdit(user: AdminUser) {
  editing.value = user.id
  draft.name = user.name ?? ''
  draft.username = user.username ?? ''
}

const saveUser = (user: AdminUser) => run(`user:${user.id}`, async () => {
  await $fetch(`/api/admin/users/${user.id}`, {
    method: 'PATCH',
    body: { name: draft.name, username: draft.username }
  })
  editing.value = null
  notice.value = 'Saved.'
  await loadUsers()
})

const toggleBan = (user: AdminUser) => run(`user:${user.id}`, async () => {
  await $fetch(`/api/admin/users/${user.id}`, { method: 'PATCH', body: { banned: !user.banned } })
  notice.value = user.banned ? 'Account unbanned.' : 'Account banned and sessions revoked.'
  await loadUsers()
})

const confirmDelete = ref<string | null>(null)

const deleteUser = (user: AdminUser) => run(`user:${user.id}`, async () => {
  await $fetch(`/api/admin/users/${user.id}`, { method: 'DELETE' })
  confirmDelete.value = null
  notice.value = 'Account deleted.'
  await loadUsers()
})

interface AdminBadge {
  slug: string
  name: string
  description: string
  image: string | null
  rule: string
  rule_value: string | null
  holders: number
}

interface BadgeRuleDef {
  id: string
  label: string
  hint: string
  param: 'none' | 'number' | 'date' | 'text'
}

const badges = ref<AdminBadge[]>([])
const rules = ref<BadgeRuleDef[]>([])

const badgeForm = reactive({
  slug: '', name: '', description: '', image: '', rule: 'manual', ruleValue: ''
})

const badgeEditing = ref(false)

const ruleDef = computed(() => rules.value.find(r => r.id === badgeForm.rule))

const loadBadges = () => run('badges', async () => {
  const res = await $fetch<{ badges: AdminBadge[], rules: BadgeRuleDef[] }>('/api/admin/badges')
  badges.value = res.badges
  rules.value = res.rules
})

const recalcBadges = () => run('badge-sync', async () => {
  const res = await $fetch<{ awarded: number }>('/api/admin/badges/sync', { method: 'POST' })
  notice.value = res.awarded ? `Awarded ${res.awarded} badges.` : 'No new badges to award.'
  await loadBadges()
})

function resetBadgeForm() {
  Object.assign(badgeForm, { slug: '', name: '', description: '', image: '', rule: 'manual', ruleValue: '' })
  badgeEditing.value = false
}

function editBadge(badge: AdminBadge) {
  Object.assign(badgeForm, {
    slug: badge.slug,
    name: badge.name,
    description: badge.description,
    image: badge.image ?? '',
    rule: badge.rule,
    ruleValue: badge.rule_value ?? ''
  })
  badgeEditing.value = true
}

const saveBadge = () => run('badge-save', async () => {
  const res = await $fetch<{ awarded: number }>('/api/admin/badges', {
    method: 'POST',
    body: { ...badgeForm, image: badgeForm.image || null, ruleValue: badgeForm.ruleValue || null }
  })

  notice.value = res.awarded
    ? `Saved. Awarded to ${res.awarded} accounts.`
    : 'Saved.'

  resetBadgeForm()
  await loadBadges()
})

const deleteBadge = (slug: string) => run(`badge:${slug}`, async () => {
  await $fetch(`/api/admin/badges/${slug}`, { method: 'DELETE' })
  notice.value = 'Badge deleted.'
  await loadBadges()
})

const badgeImageInput = ref<HTMLInputElement>()

const pickBadgeImage = () => badgeImageInput.value?.click()

async function uploadBadgeImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  input.value = ''

  if (!IMAGE_TYPES.includes(file.type)) {
    error.value = 'Tylko PNG, JPEG albo WebP.'
    return
  }

  await run('badge-image', async () => {
    const blob = await toSquareWebp(file, 128, 'contain')

    const { url } = await $fetch<{ url: string }>('/api/admin/badges/image', {
      method: 'POST',
      query: { slug: badgeForm.slug },
      body: blob,
      headers: { 'content-type': 'image/webp' }
    })

    badgeForm.image = url
    notice.value = 'Image uploaded.'
  })
}

const manual = reactive({ slug: '', username: '' })

const awardBadge = (revokeIt: boolean) => run('badge-award', async () => {
  await $fetch('/api/admin/badges/award', {
    method: 'POST',
    body: { slug: manual.slug, username: manual.username, revoke: revokeIt }
  })
  notice.value = revokeIt ? 'Badge revoked.' : 'Badge awarded.'
  manual.username = ''
  await loadBadges()
})

const purgeTest = () => run('purge', async () => {
  const res = await $fetch<{ deleted: number, failed: string[] }>('/api/admin/test-accounts', { method: 'DELETE' })
  notice.value = `Deleted ${res.deleted} test accounts.`
  await loadUsers()
})

onMounted(async () => {
  await loadStats()
  if (!denied.value) await loadUsers()
})

watch(tab, (to) => {
  if (to === 'users' && !users.value.length) loadUsers()
  if (to === 'badges' && !badges.value.length) loadBadges()
})

const signOut = async () => {
  await auth.signOut()
  await navigateTo(localePath('/'))
}

const nf = new Intl.NumberFormat('pl-PL')
const num = (n: number | null | undefined) => nf.format(n ?? 0)

function bytes(n: number) {
  if (!n) return '0 B'
  const units = ['B', 'kB', 'MB', 'GB', 'TB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`
}

const date = (ms: number | null) =>
  ms ? new Date(ms).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—'

const KEY_FIGURES = computed(() => {
  const o = stats.value?.overview
  const s = stats.value?.shares?.overview
  return [
    { label: 'Installations', value: num(o?.totalInstalls), icon: 'i-pixelarticons-download', hint: 'all time' },
    { label: 'Daily active users', value: num(o?.dau), icon: 'i-pixelarticons-trending', hint: 'DAU' },
    { label: 'Weekly active users', value: num(o?.wau), icon: 'i-pixelarticons-calendar-month', hint: 'WAU' },
    { label: 'Monthly active users', value: num(o?.mau), icon: 'i-pixelarticons-calendar-range', hint: 'MAU' },
    { label: 'Game launches', value: num(o?.launches30), icon: 'i-pixelarticons-play', hint: '30 days' },
    { label: 'Crashes', value: num(o?.crashes30), icon: 'i-pixelarticons-warning-box', hint: '30 days' },
    { label: 'Accounts', value: num(usersTotal.value), icon: 'i-pixelarticons-users', hint: 'total' },
    { label: 'Active packs', value: num(s?.active), icon: 'i-pixelarticons-package', hint: 'not expired' }
  ]
})

const peak = (series: Bucket[] | undefined) =>
  Math.max(1, ...(series ?? []).map(b => b.value))

useHead({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
useSeoMeta({ title: () => 'Administration', robots: 'noindex, nofollow' })
</script>

<template>
  <div class="min-w-0">
    <UiPageHeader title="Panel" :description="subtitle">
      <div class="flex flex-wrap gap-2 pb-1.5">
        <UButton
          variant="subtle"
          color="neutral"
          size="md"
          icon="i-pixelarticons-reload"
          :loading="busy === 'stats' || busy === 'users'"
          label="Refresh"
          @click="tab === 'users' ? loadUsers() : loadStats()"
        />
        <UButton
          variant="ghost"
          color="neutral"
          size="md"
          icon="i-pixelarticons-logout"
          label="Sign out"
          @click="signOut"
        />
      </div>
    </UiPageHeader>

    <UAlert v-if="error" color="error" variant="subtle" class="mb-4" icon="i-pixelarticons-alert" :description="error" />
    <UAlert v-if="notice" color="success" variant="subtle" class="mb-4" icon="i-pixelarticons-check" :description="notice" />

    <UiPanel class="min-w-0 p-5 lg:p-6">
        <template v-if="tab === 'overview'">
          <h2 class="mb-6 text-lg font-semibold tracking-tight">Overview</h2>

          <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div
              v-for="figure in KEY_FIGURES"
              :key="figure.label"
              class="rounded-2xl border border-raised-line bg-raised p-4"
            >
              <div class="mb-2 flex items-center gap-2 text-dimmed">
                <UIcon :name="figure.icon" class="size-4" />
                <span class="text-xs uppercase tracking-[0.1em]">{{ figure.hint }}</span>
              </div>
              <p class="font-mono text-2xl font-semibold">{{ figure.value }}</p>
              <p class="text-xs text-muted">{{ figure.label }}</p>
            </div>
          </div>

          <template v-if="stats?.activeSeries?.length">
            <h3 class="mb-3 mt-8 text-sm font-semibold">Active installations — 30 days</h3>
            <div class="flex h-32 items-end gap-1 rounded-2xl border border-raised-line bg-raised p-4">
              <div
                v-for="point in stats.activeSeries"
                :key="point.label"
                class="flex-1 rounded-t bg-primary/70 transition-colors hover:bg-primary"
                :style="{ height: `${Math.max(2, (point.value / peak(stats.activeSeries)) * 100)}%` }"
                :title="`${point.label}: ${point.value}`"
              ></div>
            </div>
          </template>
        </template>

        <template v-else-if="tab === 'telemetry'">
          <h2 class="mb-6 text-lg font-semibold tracking-tight">Telemetry</h2>

          <div v-if="!stats" class="text-sm text-muted">No data yet.</div>

          <div v-else class="grid gap-4 md:grid-cols-2">
            <div
              v-for="group in [
                { title: 'Launcher versions', rows: stats.versions },
                { title: 'Operating systems', rows: stats.os },
                { title: 'Languages', rows: stats.locales },
                { title: 'Mod loaders', rows: stats.loaders },
                { title: 'Minecraft versions', rows: stats.mcVersions },
                { title: 'Feature usage', rows: stats.features }
              ]"
              :key="group.title"
              class="rounded-2xl border border-raised-line bg-raised p-5"
            >
              <h3 class="mb-3 text-sm font-semibold">{{ group.title }}</h3>

              <div v-if="group.rows?.length" class="space-y-2">
                <div v-for="row in group.rows" :key="row.label" class="text-xs">
                  <div class="mb-1 flex justify-between gap-3">
                    <span class="truncate text-muted">{{ row.label }}</span>
                    <span class="shrink-0 font-mono">{{ num(row.value) }}</span>
                  </div>
                  <div class="h-1.5 overflow-hidden rounded-full bg-white/5">
                    <div class="h-full rounded-full bg-primary/70" :style="{ width: `${(row.value / peak(group.rows)) * 100}%` }"></div>
                  </div>
                </div>
              </div>
              <p v-else class="text-xs text-dimmed">—</p>
            </div>
          </div>
        </template>

        <template v-else-if="tab === 'shares'">
          <h2 class="mb-6 text-lg font-semibold tracking-tight">Shared packs</h2>

          <div v-if="!stats?.shares" class="text-sm text-muted">No shared pack data yet.</div>

          <template v-else>
            <div class="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div
                v-for="figure in [
                  { label: 'Created in 30 days', value: num(stats.shares.overview.created30) },
                  { label: 'Active', value: num(stats.shares.overview.active) },
                  { label: 'Downloads in 30 days', value: num(stats.shares.overview.downloads30) },
                  { label: 'Stored files', value: bytes(stats.shares.overview.storedBytes) }
                ]"
                :key="figure.label"
                class="rounded-2xl border border-raised-line bg-raised p-4"
              >
                <p class="font-mono text-2xl font-semibold">{{ figure.value }}</p>
                <p class="text-xs text-muted">{{ figure.label }}</p>
              </div>
            </div>

            <h3 class="mb-3 text-sm font-semibold">Recent</h3>
            <div class="overflow-x-auto rounded-2xl border border-raised-line bg-raised">
              <table class="w-full min-w-[620px] text-left text-xs">
                <thead class="text-dimmed">
                  <tr class="border-b border-white/10">
                    <th class="px-4 py-3 font-medium">Name</th>
                    <th class="px-4 py-3 font-medium">Version</th>
                    <th class="px-4 py-3 font-medium">Loader</th>
                    <th class="px-4 py-3 text-right font-medium">Mods</th>
                    <th class="px-4 py-3 text-right font-medium">Size</th>
                    <th class="px-4 py-3 text-right font-medium">Downloads</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in stats.shares.recent" :key="row.code" class="border-b border-white/5 last:border-0">
                    <td class="max-w-[220px] truncate px-4 py-2.5">{{ row.name || row.code }}</td>
                    <td class="px-4 py-2.5 font-mono text-muted">{{ row.mc_version || '—' }}</td>
                    <td class="px-4 py-2.5 text-muted">{{ row.loader || '—' }}</td>
                    <td class="px-4 py-2.5 text-right font-mono">{{ num(row.mods) }}</td>
                    <td class="px-4 py-2.5 text-right font-mono text-muted">{{ bytes(Number(row.size)) }}</td>
                    <td class="px-4 py-2.5 text-right font-mono">{{ num(row.downloads) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </template>

                    <template v-else-if="tab === 'badges'">
          <div class="mb-6 flex items-center justify-between gap-3">
            <h2 class="text-lg font-semibold tracking-tight">Badges</h2>
            <UButton
              size="xs"
              variant="ghost"
              color="neutral"
              icon="i-pixelarticons-refresh"
              label="Przelicz"
              :loading="busy === 'badge-sync'"
              @click="recalcBadges"
            />
          </div>

          <div class="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
            <div class="space-y-2">
              <div
                v-for="badge in badges"
                :key="badge.slug"
                class="flex items-center gap-3 rounded-2xl border border-raised-line bg-raised p-4"
              >
                <img v-if="badge.image" :src="badge.image" :alt="badge.name" class="size-10 shrink-0 rounded-xl object-contain">
                <span v-else class="grid size-10 shrink-0 place-items-center rounded-xl border border-raised-line bg-raised">
                  <UIcon name="i-pixelarticons-trophy" class="size-5 text-primary" />
                </span>

                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium">{{ badge.name }}</p>
                  <p class="truncate font-mono text-xs text-dimmed">{{ badge.slug }}</p>
                </div>

                <div class="shrink-0 text-right">
                  <p class="font-mono text-sm">{{ num(badge.holders) }}</p>
                  <p class="text-[11px] text-dimmed">{{ rules.find(r => r.id === badge.rule)?.label ?? badge.rule }}</p>
                </div>

                <UButton size="xs" variant="ghost" color="neutral" icon="i-pixelarticons-pencil" aria-label="Edit" @click="editBadge(badge)" />
                <UButton
                  size="xs"
                  variant="ghost"
                  color="error"
                  icon="i-pixelarticons-trash"
                  aria-label="Delete"
                  :loading="busy === `badge:${badge.slug}`"
                  @click="deleteBadge(badge.slug)"
                />
              </div>

              <p v-if="!badges.length" class="text-sm text-muted">No badges yet. Create a badge.</p>
            </div>

            <div class="space-y-6">
              <div class="rounded-2xl border border-raised-line bg-raised p-5">
                <h3 class="mb-4 text-sm font-semibold">{{ badgeEditing ? 'Edit badge' : 'New badge' }}</h3>

                <div class="space-y-2">
                  <UInput v-model="badgeForm.slug" size="sm" class="w-full font-mono" placeholder="Slug, for example og" :disabled="badgeEditing" />
                  <UInput v-model="badgeForm.name" size="sm" class="w-full" placeholder="Name" />
                  <UTextarea v-model="badgeForm.description" :rows="2" size="sm" class="w-full" placeholder="Description" />
                  <div class="flex items-center gap-3 rounded-xl border border-raised-line bg-raised p-2">
                    <img
                      v-if="badgeForm.image"
                      :src="badgeForm.image"
                      alt=""
                      class="size-12 shrink-0 rounded-lg object-contain"
                    >
                    <span v-else class="grid size-12 shrink-0 place-items-center rounded-lg border border-raised-line bg-raised">
                      <UIcon name="i-pixelarticons-image" class="size-5 text-dimmed" />
                    </span>

                    <div class="min-w-0 flex-1">
                      <UButton
                        size="xs"
                        variant="subtle"
                        color="neutral"
                        icon="i-pixelarticons-upload"
                        :loading="busy === 'badge-image'"
                        :disabled="!badgeForm.slug"
                        :label="badgeForm.image ? 'Change image' : 'Upload image'"
                        @click="pickBadgeImage"
                      />
                      <p class="mt-1 text-[11px] text-dimmed">
                        {{ badgeForm.slug ? 'PNG, JPEG albo WebP. Skalowany do 128 px.' : 'Najpierw podaj slug.' }}
                      </p>
                    </div>

                    <UButton
                      v-if="badgeForm.image"
                      size="xs"
                      variant="ghost"
                      color="neutral"
                      icon="i-pixelarticons-close"
                      aria-label="Remove image"
                      @click="badgeForm.image = ''"
                    />
                  </div>

                  <input
                    ref="badgeImageInput"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    class="hidden"
                    @change="uploadBadgeImage"
                  >

                  <UiUploadHint id="badge" class="mt-1.5" />

                  <USelect
                    v-model="badgeForm.rule"
                    size="sm"
                    class="w-full"
                    :items="rules.map(r => ({ label: r.label, value: r.id }))"
                  />
                  <UInput
                    v-if="ruleDef && ruleDef.param !== 'none'"
                    v-model="badgeForm.ruleValue"
                    size="sm"
                    class="w-full font-mono"
                    :type="ruleDef.param === 'date' ? 'date' : ruleDef.param === 'number' ? 'number' : 'text'"
                    placeholder="rule value"
                  />
                  <p v-if="ruleDef" class="text-[11px] text-dimmed">{{ ruleDef.hint }}</p>

                  <div class="flex gap-2 pt-1">
                    <UButton
                      size="sm"
                      color="neutral"
                      :loading="busy === 'badge-save'"
                      :disabled="!badgeForm.slug || !badgeForm.name"
                      label="Save"
                      @click="saveBadge"
                    />
                    <UButton v-if="badgeEditing" size="sm" variant="ghost" color="neutral" label="Cancel" @click="resetBadgeForm" />
                  </div>
                </div>
              </div>

              <div class="rounded-2xl border border-raised-line bg-raised p-5">
                <h3 class="mb-4 text-sm font-semibold">Award manually</h3>

                <div class="space-y-2">
                  <USelect
                    v-model="manual.slug"
                    size="sm"
                    class="w-full"
                    placeholder="Choose a badge"
                    :items="badges.map(b => ({ label: b.name, value: b.slug }))"
                  />
                  <UInput v-model="manual.username" size="sm" class="w-full" placeholder="username" />

                  <div class="flex gap-2 pt-1">
                    <UButton
                      size="sm"
                      color="neutral"
                      :loading="busy === 'badge-award'"
                      :disabled="!manual.slug || !manual.username"
                      label="Award"
                      @click="awardBadge(false)"
                    />
                    <UButton
                      size="sm"
                      variant="ghost"
                      color="error"
                      :disabled="!manual.slug || !manual.username"
                      label="Revoke"
                      @click="awardBadge(true)"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>

        <template v-else-if="tab === 'discord'">
          <h2 class="mb-6 text-lg font-semibold tracking-tight">Discord</h2>
          <AdminDiscord @unauthorized="denied = true" />
        </template>

        <template v-else>
          <AdminStaffInvites class="mb-6" :can-invite="isOwner({ role })" />

          <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-lg font-semibold tracking-tight">
              Users
              <span class="ml-1 text-sm font-normal text-dimmed">{{ num(usersTotal) }}</span>
            </h2>
            <UButton
              variant="ghost"
              color="error"
              size="sm"
              icon="i-pixelarticons-trash"
              :loading="busy === 'purge'"
              label="Delete test accounts"
              @click="purgeTest"
            />
          </div>

          <UInput
            v-model="search"
            icon="i-pixelarticons-search"
            size="md"
            class="mb-4 w-full max-w-sm"
            placeholder="Username, email or Minecraft account"
          />

          <div class="overflow-x-auto rounded-2xl border border-raised-line bg-raised">
            <table class="w-full min-w-[760px] text-left text-sm">
              <thead class="text-xs text-dimmed">
                <tr class="border-b border-white/10">
                  <th class="px-4 py-3 font-medium">Account</th>
                  <th class="px-4 py-3 font-medium">Minecraft</th>
                  <th class="px-4 py-3 font-medium">Role</th>
                  <th class="px-4 py-3 text-right font-medium">Friends</th>
                  <th class="px-4 py-3 text-right font-medium">Shared packs</th>
                  <th class="px-4 py-3 font-medium">Joined</th>
                  <th class="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="user in users" :key="user.id" class="border-b border-white/5 last:border-0 align-middle">
                  <td class="px-4 py-3">
                    <div v-if="editing === user.id" class="flex flex-wrap gap-2">
                      <UInput v-model="draft.name" size="sm" placeholder="Name" class="w-36" />
                      <UInput v-model="draft.username" size="sm" placeholder="Username" class="w-32 font-mono" />
                    </div>

                    <div v-else class="flex items-center gap-3">
                      <img v-if="user.image" :src="user.image" alt="" class="size-8 shrink-0 rounded-full object-cover">
                      <span
                        v-else
                        class="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                        :style="`background:hsl(${initialsAvatar(user.username || user.name || user.email).hue} 60% 30%)`"
                      >{{ initialsAvatar(user.username || user.name || user.email).letter }}</span>

                      <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                          <span class="truncate font-medium">{{ user.name || user.username || '—' }}</span>
                          <UIcon
                            v-if="isOwner(user)"
                            name="i-pixelarticons-crown"
                            class="size-4 shrink-0 text-amber-400"
                            :title="ROLE_LABEL.owner"
                          />
                          <UBadge
                            v-else-if="user.role"
                            size="sm"
                            variant="subtle"
                            :color="isAdmin(user) ? 'primary' : 'neutral'"
                            :label="ROLE_LABEL[user.role] ?? user.role"
                          />
                          <UIcon v-if="user.emailVerified" name="i-pixelarticons-check-double" class="size-3.5 shrink-0 text-primary" />
                          <UBadge v-if="user.banned" size="sm" color="error" variant="subtle" label="ban" />
                        </div>
                        <p class="truncate text-xs text-dimmed">{{ user.email }}</p>
                      </div>
                    </div>
                  </td>

                  <td class="px-4 py-3 font-mono text-xs text-muted">{{ user.mcUsername || '—' }}</td>

                  <td class="px-4 py-3">
                    <UIcon
                      v-if="isOwner(user)"
                      name="i-pixelarticons-crown"
                      class="size-4 text-amber-400"
                      :title="ROLE_LABEL.owner"
                    />
                    <UBadge
                      v-else-if="user.role"
                      size="sm"
                      variant="subtle"
                      :color="isAdmin(user) ? 'primary' : 'neutral'"
                      :label="ROLE_LABEL[user.role] ?? user.role"
                    />
                    <span v-else class="text-xs text-dimmed">—</span>
                  </td>

                  <td class="px-4 py-3 text-right font-mono text-xs">{{ num(user.friends) }}</td>
                  <td class="px-4 py-3 text-right font-mono text-xs">{{ num(user.shares) }}</td>
                  <td class="px-4 py-3 text-xs text-muted">{{ date(user.createdAt) }}</td>

                  <td class="px-4 py-3">
                    <div class="flex justify-end gap-1">
                      <template v-if="editing === user.id">
                        <UButton size="xs" color="neutral" :loading="busy === `user:${user.id}`" label="Save" @click="saveUser(user)" />
                        <UButton size="xs" variant="ghost" color="neutral" label="Cancel" @click="editing = null" />
                      </template>

                      <template v-else-if="confirmDelete === user.id">
                        <UButton size="xs" color="error" :loading="busy === `user:${user.id}`" label="Confirm deletion" @click="deleteUser(user)" />
                        <UButton size="xs" variant="ghost" color="neutral" label="Cancel" @click="confirmDelete = null" />
                      </template>

                      <template v-else>
                        <!-- A new tab: the list is long and losing your place in
                             it to look at one profile is worse than a tab. -->
                        <UButton
                          v-if="user.username"
                          size="xs"
                          variant="ghost"
                          color="neutral"
                          icon="i-pixelarticons-external-link"
                          aria-label="Public profile"
                          title="Public profile"
                          target="_blank"
                          :to="localePath(`/u/${user.username}`)"
                        />
                        <UButton size="xs" variant="ghost" color="neutral" icon="i-pixelarticons-pencil" aria-label="Edit" @click="startEdit(user)" />
                        <UButton
                          size="xs"
                          variant="ghost"
                          :color="user.banned ? 'success' : 'warning'"
                          :icon="user.banned ? 'i-pixelarticons-contact' : 'i-pixelarticons-cancel'"
                          :aria-label="user.banned ? 'Unban' : 'Ban'"
                          :loading="busy === `user:${user.id}`"
                          @click="toggleBan(user)"
                        />
                        <UButton
                          size="xs"
                          variant="ghost"
                          color="error"
                          icon="i-pixelarticons-trash"
                          aria-label="Delete"
                          @click="confirmDelete = user.id"
                        />
                      </template>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <p v-if="!users.length" class="px-4 py-8 text-center text-sm text-muted">No results found.</p>
          </div>
        </template>
    </UiPanel>
  </div>
</template>
