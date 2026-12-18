import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import Queue from '../../app/components/admin/ProjectQueue.vue'
import Review from '../../app/pages/admin/review.vue'
import { queueFilters, queueQuery, reviewBackLink } from '../../app/utils/projectQueue'
import { adminNavCurrent } from '../../app/utils/adminNav'
import { gateRoute } from '../../app/utils/routeGate'
import * as checklist from '../../shared/utils/project-checklist'
import * as types from '../../shared/utils/catalog-types'
import { addonReviewDone } from '../../shared/utils/addon-install'
import * as publication from '../../shared/utils/publication-types'

const notes = vue.ref<Record<string, string>>({})
let query: Record<string, string> = {}
const requests: Array<[string, unknown]> = []

const project = {
  id: 'p1', slug: 'boat', type: 'mod', path: '/mod/boat', title: 'Boat engines', summary: 'Engines for boats in the sea',
  description: '', status: 'pending', requestedStatus: 'published', icon: null, categories: [], gameVersions: ['1.21'], loaders: ['fabric'],
  license: 'MIT', licenseUrl: null, links: {}, disclosures: null, created: 1,
  owner: { kind: 'user', slug: 'maker', name: 'Maker', image: null },
  versions: [{ id: 'v1', number: '1.0', channel: 'release', gameVersions: ['1.21'], loaders: ['fabric'], created: 1, meta: {}, files: [
    { id: 'f1', filename: 'boat.jar', size: 2048, hashes: { sha1: 'a'.repeat(40), sha512: 'b' }, primary: true, url: null },
  ] }],
}

beforeEach(() => {
  query = {}
  requests.length = 0
  notes.value = {}
  for (const key of ['ref', 'computed', 'watch', 'reactive'] as const) vi.stubGlobal(key, vue[key])
  for (const [name, fn] of Object.entries({ ...checklist, ...types, ...publication, addonReviewDone })) vi.stubGlobal(name, fn)
  vi.stubGlobal('useRoute', () => ({ query }))
  vi.stubGlobal('useRouter', () => ({ replace: vi.fn() }))
  vi.stubGlobal('useI18n', () => ({ locale: vue.ref('en'), t: (key: string) => key }))
  vi.stubGlobal('useLocalePath', () => (path: string) => '/pl' + path)
  vi.stubGlobal('useAuthSession', () => vue.ref({ data: { user: { id: 'me' } } }))
  vi.stubGlobal('useState', () => notes)
  vi.stubGlobal('definePageMeta', () => {})
  vi.stubGlobal('useSeoMeta', () => {})
  vi.stubGlobal('onMounted', vue.onServerPrefetch)
  vi.stubGlobal('$fetch', async (path: string, options: { query?: unknown } = {}) => {
    requests.push([path, options.query])
    if (path.endsWith('/queue')) return { hits: [{ id: 'p1', title: 'Boat engines', type: 'mod', icon: null, waiting: 0, owner: null, checks: {}, flagged: 0, reviewer: null }], total: 1, counts: { pending: 1 } }
    if (path.endsWith('/held')) return { versions: [] }
    return { project, gallery: [], scans: { f1: { verdict: 'suspicious', findings: [{ code: 'exec', severity: 'high', detail: 'runs a shell' }] } }, reviewer: null }
  })
})
afterEach(() => vi.unstubAllGlobals())

function render(component: vue.Component) {
  const app = vue.createSSRApp(component)
  Object.assign(app.config.globalProperties, checklist, types, publication, { addonReviewDone })
  const href = (to: unknown) => typeof to === 'string' ? to : `${(to as { path: string }).path}?${new URLSearchParams((to as { query: Record<string, string> }).query)}`
  app.component('NuxtLink', (_, { attrs, slots }) => vue.h('a', { href: href(attrs.to) }, slots.default?.()))
  app.component('UButton', (_, { attrs }) => attrs.to ? vue.h('a', { href: href(attrs.to) }, String(attrs.label)) : vue.h('button', String(attrs.label)))
  app.component('UTextarea', (_, { attrs }) => vue.h('textarea', String(attrs.modelValue ?? attrs['model-value'] ?? '')))
  app.component('UBadge', (_, { attrs }) => vue.h('span', String(attrs.label)))
  app.component('ProjectModeration', (_, { attrs }) => vue.h('section', { 'data-step': attrs['data-step'] }, 'thread'))
  for (const name of ['UIcon', 'UAvatar', 'USkeleton', 'UAlert', 'UInput', 'USelect', 'AdminAddonReview']) app.component(name, { render: () => null })
  return renderToString(app)
}

describe('project queue filters', () => {
  it('reads only known values and writes only what differs from the default', () => {
    expect(queueFilters({ q: ['boat'], type: 'cosmetic', status: 'removed', assigned: 'me' }))
      .toEqual({ q: 'boat', type: 'all', status: 'pending', assigned: 'me' })
    expect(queueQuery(queueFilters({ type: 'addon', status: 'rejected' }))).toEqual({ type: 'addon', status: 'rejected' })
    expect(queueQuery(queueFilters({}))).toEqual({})
  })

  it('goes back to the queue it came from with its filters', () => {
    expect(reviewBackLink({ project: 'p1', q: 'boat', assigned: 'nobody', note: 'x' }))
      .toEqual({ path: '/admin/catalog', query: { q: 'boat', assigned: 'nobody' } })
    expect(reviewBackLink({ project: 'p1', from: 'inbox', filter: 'projects' }))
      .toEqual({ path: '/admin', query: { tab: 'queue', filter: 'projects' } })
    expect(adminNavCurrent('/pl/admin/review', { from: 'inbox' })).toBe('queue')
    expect(adminNavCurrent('/admin/review')).toBe('catalog')
  })

  it('asks the server with the filters from the address and links each case with them', async () => {
    query = { q: 'boat', type: 'addon', status: 'rejected', assigned: 'me' }
    const html = await render(Queue)
    expect(requests).toContainEqual(['/api/admin/catalog/queue', { status: 'rejected', q: 'boat', type: 'addon', assigned: 'me' }])
    expect(html).toContain('href="/pl/admin/review?q=boat&amp;type=addon&amp;status=rejected&amp;assigned=me&amp;project=p1"')
  })
})

describe('project case view', () => {
  it('shows the steps in order and keeps the note and the filters for the way back', async () => {
    query = { project: 'p1', q: 'boat', type: 'addon' }
    notes.value = { p1: 'Please add a licence file' }
    const html = await render(Review)
    const steps = [...html.matchAll(/data-step="(\w+)"/g)].map(match => match[1])
    expect(steps).toEqual(['project', 'checklist', 'versions', 'conversation', 'decision'])
    expect(html).toContain('href="/pl/admin/catalog?q=boat&amp;type=addon"')
    expect(html).toContain('href="/pl/u/maker"')
    expect(html).toContain('>Please add a licence file</textarea>')
    expect(html).toContain('catalog.case.scan.flagged')
    expect(html).toContain('runs a shell')
    expect(html).toContain('catalog.case.focus.dependencies')
    expect(html).toContain('href="/pl/admin/catalog?project=p1"')
  })

  for (const viewer of ['anonymous', 'ordinary']) it(`answers 404 to an ${viewer} visitor`, async () => {
    expect(readFileSync('app/pages/admin/review.vue', 'utf8')).toMatch(/definePageMeta\(\{ middleware: 'admin'/)
    expect(readFileSync('app/middleware/admin.ts', 'utf8')).toContain("gateRoute('/api/admin/session')")
    vi.stubGlobal('defineNuxtRouteMiddleware', (handler: unknown) => handler)
    vi.stubGlobal('$fetch', async () => { throw { statusCode: 404 } })
    const handler = gateRoute('/api/admin/session') as unknown as (to: { fullPath: string }) => Promise<unknown>
    await expect(handler({ fullPath: '/admin/review?project=p1' })).rejects.toMatchObject({ statusCode: 404 })
  })
})
