import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import Admin from '../../app/pages/admin/index.vue'
import RolePicker from '../../app/components/admin/RolePicker.vue'
import { changeStaffRole } from '../../app/utils/staffRole'
import { useNotifications } from '../../app/composables/useNotifications'
import { ADMIN_NAV } from '../../app/utils/adminNav'
import Activity from '../../app/components/admin/Activity.vue'
import Queue from '../../app/components/admin/ReviewQueue.vue'
import Menu from '../../app/components/ui/WorkspaceMenu.vue'
import Notifications from '../../app/components/account/Notifications.vue'
import Dashboard from '../../app/pages/dashboard/index.vue'
import { groupSideNav } from '../../app/utils/sideNav'
import * as roles from '../../shared/utils/staff-roles'
import { reviewFilter, reviewRows, type ReviewSources } from '../../app/utils/reviewQueue'

const report = {
  id: 'report', created: 4, body: '', reason: 'copyright', itemType: 'mod',
  target: { label: 'Reported mod', path: '/mod/test' }, reporter: null, sla: { late: true, soon: false },
}
const data: ReviewSources = {
  reports: [report],
  projects: [{ id: 'project', created: 1, title: 'First submission', type: 'mod', flagged: 1, reviewer: null }],
  versions: [{ id: 'version', created: 2, number: '1.2', project: { id: 'project', title: 'Addon' } }],
  verification: [{ id: 'apply', kind: 'partner', created: 3, body: '', links: {}, subject: { name: 'Partner', slug: null, image: null } }],
}

beforeEach(() => {
  for (const key of ['ref', 'computed', 'watch', 'reactive', 'inject', 'onScopeDispose', 'resolveComponent'] as const) {
    vi.stubGlobal(key, vue[key])
  }
  vi.stubGlobal('useRoute', () => ({ query: {} }))
  vi.stubGlobal('useRouter', () => ({}))
  vi.stubGlobal('useI18n', () => ({ locale: vue.ref('pl'), t: (key: string) => key }))
  vi.stubGlobal('useLocalePath', () => (path: string) => '/pl' + path)
  vi.stubGlobal('useAuthSession', () => vue.ref({ data: { user: { username: 'testuser' } } }))
  vi.stubGlobal('useConfirm', () => ({ ask: vi.fn() }))
  // Let the server renderer wait for the queue's client-side loader.
  vi.stubGlobal('onMounted', vue.onServerPrefetch)
})
afterEach(() => vi.unstubAllGlobals())

function render(component: vue.Component, props: Record<string, unknown> = {}, role = 'admin') {
  const app = vue.createSSRApp(component, props)
  app.provide('workspace-queue-total', vue.ref())
  app.provide('workspace-role', vue.ref(role))
  app.component('AdminReviewQueue', { props: { compact: Boolean }, render() { return vue.h('span', this.compact ? 'compact queue' : 'full queue') } })
  app.component('NuxtLink', (_, { attrs, slots }) => vue.h('a', { ...attrs, href: attrs.to }, slots.default?.()))
  Object.assign(app.config.globalProperties, roles)
  for (const [name, fn] of Object.entries(roles)) vi.stubGlobal(name, fn)
  app.component('UiPanel', (_, { slots }) => slots.default?.())
  app.component('UAlert', (_, { attrs }) => vue.h('div', { role: 'note' }, String(attrs.description ?? '')))
  app.component('USelect', (_, { attrs }) => vue.h('select', {
    'aria-label': attrs['aria-label'],
    'data-value': attrs['model-value'] ?? attrs.modelValue,
    'data-items': (attrs.items as Array<{ value: string }> | undefined)?.map(item => item.value).join(','),
  }))
  for (const name of ['AdminActivity', 'AdminDiscord', 'AdminStaffInvites', 'UBadge', 'UInput', 'UiPageHeader', 'UiUploadHint', 'UIcon', 'UAvatar', 'USkeleton', 'UButton', 'USlideover', 'UTextarea', 'DecorationsRender', 'AccountNotifications', 'ClientOnly']) {
    app.component(name, { render: () => null })
  }
  return renderToString(app)
}

describe('review queue', () => {
  it('prioritises expiring reports, then oldest first, and keeps held versions under projects', () => {
    const soon = { ...report, id: 'soon', created: 6, sla: { late: false, soon: true } }
    const rows = reviewRows({ ...data, reports: [soon, report] }, reviewFilter('invalid'))
    expect(rows.map(row => row.item.id)).toEqual(['report', 'soon', 'project', 'version', 'apply'])
    expect(reviewRows(data, 'projects').map(row => row.item.id)).toEqual(['project', 'version'])
    expect(reviewRows(data, 'verification')).toHaveLength(1)
    expect(reviewFilter(['reports'])).toBe('everything')
  })

  it('renders three rows on the overview and uses the real pending count', async () => {
    vi.stubGlobal('$fetch', async (path: string) => {
      if (path.endsWith('queue')) return { hits: data.projects, total: 25 }
      if (path.endsWith('held')) return { versions: data.versions }
      if (path.endsWith('verification')) return { requests: data.verification }
      return { reports: data.reports, total: 1 }
    })
    const html = await render(Queue, { compact: true })
    expect(html).toContain('>28</span>')
    expect(html).toContain('Reported mod')
    expect(html).toContain('First submission')
    expect(html).toContain('Addon · 1.2')
    expect(html).not.toContain('Partner')
  })

  it('keeps available results and does not report a misleading total on a partial failure', async () => {
    vi.stubGlobal('$fetch', async (path: string) => {
      if (path.endsWith('verification')) return { requests: data.verification }
      throw new Error('offline')
    })
    const html = await render(Queue)
    expect(html).toContain('Partner')
    expect(html).toContain('workspace.queueError')
    expect(html).not.toContain('workspace-count')
    expect(html).not.toContain('workspace.queueEmpty')
  })

  it('does not request the entire queue for a dedicated section', async () => {
    const fetch = vi.fn(async () => ({ requests: [] }))
    vi.stubGlobal('$fetch', fetch)
    expect(await render(Queue, { only: 'verification' })).toContain('workspace.queueEmpty')
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/admin/verification')
  })
})

describe('panel components', () => {
  it('routes moderators straight to review even with an admin-only query', async () => {
    vi.stubGlobal('definePageMeta', vi.fn())
    vi.stubGlobal('useSeoMeta', vi.fn())
    vi.stubGlobal('onBeforeUnmount', vue.onBeforeUnmount)
    vi.stubGlobal('ADMIN_NAV', ADMIN_NAV)
    vi.stubGlobal('useRoute', () => ({ query: { tab: 'telemetry' } }))
    expect(await render(Admin, {}, 'moderator')).toContain('full queue')
    vi.stubGlobal('useRoute', () => ({ query: {} }))
    expect(await render(Admin)).toContain('compact queue')
  })

  it('tells an admin on the users list which roles they may change', async () => {
    vi.stubGlobal('definePageMeta', vi.fn())
    vi.stubGlobal('useSeoMeta', vi.fn())
    vi.stubGlobal('onBeforeUnmount', vue.onBeforeUnmount)
    vi.stubGlobal('ADMIN_NAV', ADMIN_NAV)
    vi.stubGlobal('useRoute', () => ({ query: { tab: 'users' } }))
    expect(await render(Admin, {}, 'admin')).toContain('As an admin you can give and take away the moderator role.')
    expect(await render(Admin, {}, 'owner')).not.toContain('As an admin')
  })

  it('gives the owner every role, an admin only moderator, and nobody a picker on an owner', async () => {
    const user = (role: string | null) => ({ id: role ?? 'none', username: `u-${role}`, role })
    const owner = await render(RolePicker, { user: user('moderator'), viewer: 'owner' })
    expect(owner).toContain('aria-label="Role of u-moderator" data-value="moderator" data-items="none,moderator,admin"')
    expect(await render(RolePicker, { user: user(null), viewer: 'owner' })).toContain('data-value="none"')
    expect(await render(RolePicker, { user: user('owner'), viewer: 'owner' })).not.toContain('<select')
    for (const target of [null, 'moderator']) {
      expect(await render(RolePicker, { user: user(target), viewer: 'admin' })).toContain('data-items="none,moderator"')
    }
    for (const target of ['admin', 'owner']) {
      expect(await render(RolePicker, { user: user(target), viewer: 'admin' }), target).not.toContain('<select')
    }
    for (const viewer of ['moderator', null]) {
      expect(await render(RolePicker, { user: user(null), viewer })).not.toContain('<select')
    }
  })

  it('asks before changing a role and sends nothing when the answer is no', async () => {
    const send = vi.fn(async () => ({}))
    const ask = vi.fn(async () => false)
    const target = { id: 'a1', username: 'alice', role: 'admin' }
    expect(await changeStaffRole(target, 'admin', { ask, send })).toBe(false)
    expect(ask).not.toHaveBeenCalled()
    expect(await changeStaffRole(target, 'none', { ask, send })).toBe(false)
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ body: expect.stringContaining('admin → no role'), danger: true }))
    expect(send).not.toHaveBeenCalled()
    ask.mockResolvedValue(true)
    expect(await changeStaffRole({ ...target, role: null }, 'moderator', { ask, send })).toBe(true)
    expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ danger: false }))
    expect(send).toHaveBeenCalledWith('/api/admin/users/a1/role', { role: 'moderator' })
  })

  it('discards late notification responses from another account', async () => {
    const session = vue.ref({ data: { user: { id: 'alice' } } })
    vi.stubGlobal('useState', (_key: string, initial: () => unknown) => vue.ref(initial()))
    vi.stubGlobal('useAuthSession', () => session)
    const request = vi.fn().mockResolvedValueOnce({ unread: 2, notifications: [{ id: 1 }] })
      .mockResolvedValueOnce({ unread: 0, notifications: [{ id: 2 }] })
    vi.stubGlobal('$fetch', request)
    const scope = vue.effectScope()
    const state = scope.run(() => useNotifications())!
    const first = state.refresh()
    session.value.data.user.id = 'bob'
    await Promise.all([first, state.refresh()])
    expect(state.items.value).toEqual([{ id: 2 }])
    expect(state.unread.value).toBe(0)
    scope.stop()
  })

  it('renders the profile, equipped slots and wardrobe links from the signed-in player', async () => {
    vi.stubGlobal('definePageMeta', vi.fn())
    vi.stubGlobal('useSeoMeta', vi.fn())
    vi.stubGlobal('useFetch', async (path: string) => ({
      data: vue.ref(path.endsWith('wardrobe') ? { wear: ['hat'] } : { items: [
        { id: 'hat', title: 'Blue hat', slot: 'head' }, { id: 'other', title: 'Other hat', slot: 'head' },
      ] }),
      error: vue.ref(null),
    }))
    const html = await render(Dashboard)
    expect(html).toContain('/pl/u/testuser')
    expect(html).toContain('/pl/dashboard/settings?tab=profile')
    expect(html).toContain('/pl/dashboard/decorations?slot=head')
    expect(html).toContain('Blue hat')
    expect(html).not.toContain('Other hat')
  })

  it('shows only three recent messages and links friend requests to the right settings', async () => {
    const items = ['friend_request', 'friend_accepted', 'report_closed', 'project_message']
      .map((kind, id) => ({ id, kind, created: 1000, read: false }))
    vi.stubGlobal('useNotifications', () => ({ loaded: vue.ref(true), items: vue.ref(items) }))
    const html = await render(Notifications, { compact: true })
    expect(html).toContain('/pl/dashboard/settings?tab=friends')
    expect(html).toContain('notifications.report_closed')
    expect(html).not.toContain('notifications.project_message')
  })

  it('marks a single active menu item and exposes the unread count', async () => {
    vi.stubGlobal('groupSideNav', groupSideNav)
    const html = await render(Menu, { current: 'queue', items: [
      { id: 'queue', label: 'Review', group: 'Admin', to: '/admin?tab=queue', badge: 5 },
      { id: 'users', label: 'Users', group: 'Admin', to: '/admin?tab=users' },
    ] })
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toContain('>5</span>')
  })

  it('renders the 30 day series with one keyboard entry point and real zeroes', async () => {
    const series = Array.from({ length: 30 }, (_, i) => ({ label: '2026-04-' + String(i + 1).padStart(2, '0'), value: i }))
    const html = await render(Activity, { series, overview: { dau: 29, wau: 75, mau: 109, totalInstalls: 250 }, updated: 1 })
    expect(html.match(/class="column"/g)).toHaveLength(30)
    expect(html.match(/tabindex="0"/g)).toHaveLength(1)
    expect(html).toContain('height:0%')
    expect(html).not.toContain('NaN')
  })
})
