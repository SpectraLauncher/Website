import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { gateRoute } from '../../app/utils/routeGate'

afterEach(() => vi.unstubAllGlobals())
const pages = [
  ['app/pages/decorations/index.vue', 'decorations', '/api/catalog/decorations/gate'],
  ['app/pages/decorations/[slug].vue', 'decorations', '/api/catalog/decorations/gate'],
  ['app/pages/decorations/sets/[slug].vue', 'decorations', '/api/catalog/decorations/gate'],
  ['app/pages/dashboard/index.vue', 'decorations', '/api/catalog/decorations/gate'],
  ['app/pages/dashboard/decorations.vue', 'decorations', '/api/catalog/decorations/gate'],
  ['app/pages/pay.vue', 'decorations', '/api/catalog/decorations/gate'],
  ['app/pages/legal/refunds.vue', 'decorations', '/api/catalog/decorations/gate'],
  ['app/pages/dashboard/publish-decoration.vue', 'decoration-creator', '/api/catalog/decorations/creator'],
  ['app/pages/admin/decorations.vue', 'decoration-creator', '/api/catalog/decorations/creator'],
] as const

describe('closed decoration pages', () => {
  for (const [page, middleware, endpoint] of pages) for (const viewer of ['anonymous', 'ordinary']) it(`${page} returns 404 for ${viewer}`, async () => {
    const source = readFileSync(page, 'utf8')
    expect(source.match(/definePageMeta\([^\n]+/)?.[0]).toContain(`'${middleware}'`)
    expect(readFileSync(`app/middleware/${middleware}.ts`, 'utf8')).toContain(`gateRoute('${endpoint}')`)
    const request = vi.fn(async () => { throw { statusCode: 404 } })
    vi.stubGlobal('defineNuxtRouteMiddleware', (handler: unknown) => handler)
    vi.stubGlobal('useLocalePath', () => (path: string) => path)
    vi.stubGlobal('$fetch', request)
    const handler = gateRoute(endpoint) as unknown as (to: { fullPath: string }) => Promise<unknown>
    await expect(handler({ fullPath: page })).rejects.toMatchObject({ statusCode: 404 })
    expect(request).toHaveBeenCalledWith(endpoint, expect.any(Object))
  })
})

describe('closed shop in the legal pages', () => {
  for (const loc of ['en', 'pl']) it(`${loc}: every section about paid decorations opens only with the shop`, () => {
    const dict = JSON.parse(readFileSync(`i18n/locales/${loc}.json`, 'utf8'))
    const open = ['terms', 'rules', 'copyright', 'privacy', 'cookies', 'security'].flatMap(id => dict[id].sections).filter((section: { gate?: string }) => section.gate !== 'decorations')
    expect(JSON.stringify(open)).not.toMatch(/paddle/i)
    expect(dict.refunds.sections.length).toBeGreaterThan(0)
  })
  it('legal pages render per request, so they see the deployment’s contact address and gate', () => {
    const prerendered = readFileSync('nuxt.config.ts', 'utf8').match(/const PRERENDER = \[([\s\S]*?)\n\]/)?.[1] ?? ''
    expect(prerendered).toContain('/tools')
    expect(prerendered).not.toMatch(/'\/(privacy|terms|cookies|legal)|LEGAL/)
    expect(readFileSync('app/pages/legal/index.vue', 'utf8')).toMatch(/replace\(\/%EMAIL%\/g/)
  })
})
