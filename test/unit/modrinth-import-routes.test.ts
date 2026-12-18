import { beforeEach, describe, expect, it, vi } from 'vitest'

const g = globalThis as Record<string, unknown>
const user = vi.fn()
const body = vi.fn()
const importProject = vi.fn(async () => ({ result: { id: 'A', status: 'imported', path: '/mod/a' } }))

g.defineEventHandler = (handler: unknown) => handler
g.requireUser = async () => user() ?? Promise.reject(Object.assign(new Error('sign in first'), { statusCode: 401 }))
g.optionalUser = async () => user() ?? null
g.canModerate = (u: { role?: string } | null) => ['moderator', 'admin', 'owner'].includes(u?.role ?? '')
g.rateLimit = () => {}
g.readBody = async () => body()
g.modrinthToken = async () => 'mro_token'
g.importableFor = async () => ({ projects: [] })
g.importProject = importProject
g.queueVersions = vi.fn()
g.importOrganization = vi.fn()
g.importCollection = vi.fn()
g.requireCatalogAuthor = (await import('../../server/utils/catalog-gate')).requireCatalogAuthor

const routes = {
  listing: (await import('../../server/api/catalog/import/modrinth/index.get')).default,
  projects: (await import('../../server/api/catalog/import/modrinth/projects.post')).default,
  organizations: (await import('../../server/api/catalog/import/modrinth/organizations.post')).default,
  collections: (await import('../../server/api/catalog/import/modrinth/collections.post')).default,
} as Record<string, (event: unknown) => Promise<unknown>>

beforeEach(() => {
  user.mockReset()
  body.mockReset().mockReturnValue({ ids: ['A'], authorship: true })
})

describe('import z Modrinth przy zamknietym katalogu', () => {
  for (const [name, route] of Object.entries(routes)) {
    it(`${name}: anonim i zwykly uzytkownik dostaja 404`, async () => {
      await expect(route({})).rejects.toMatchObject({ statusCode: 404 })
      user.mockReturnValue({ id: 'u1', role: null })
      await expect(route({})).rejects.toMatchObject({ statusCode: 404 })
    })
  }

  it('projekty wymagaja deklaracji autorstwa', async () => {
    user.mockReturnValue({ id: 'u1', role: 'admin' })
    body.mockReturnValue({ ids: ['A'] })
    await expect(routes.projects!({})).rejects.toMatchObject({ statusCode: 400 })
    expect(importProject).not.toHaveBeenCalled()
    body.mockReturnValue({ ids: ['A'], authorship: true })
    await expect(routes.projects!({})).resolves.toEqual({ results: [{ id: 'A', status: 'imported', path: '/mod/a' }] })
  })

  it('odrzuca dziwne identyfikatory', async () => {
    user.mockReturnValue({ id: 'u1', role: 'admin' })
    body.mockReturnValue({ ids: ['../user'], authorship: true })
    await expect(routes.projects!({})).rejects.toMatchObject({ statusCode: 400 })
  })
})

describe('okno importu', async () => {
  const { readFileSync } = await import('node:fs')
  const source = readFileSync('app/components/catalog/ModrinthImport.vue', 'utf8')

  it('nie wysyla projektow bez deklaracji autorstwa', () => {
    expect(source).toContain('(!pickedProjects.value.length || authorship.value)')
  })

  it('zaklada organizacje przed projektami, zeby projekty do nich trafily', () => {
    expect(source.indexOf("['organizations',")).toBeLessThan(source.indexOf("['projects',"))
  })

  it('jest tylko w panelu za bramka katalogu', () => {
    expect(readFileSync('app/pages/dashboard/projects.vue', 'utf8')).toMatch(/middleware: 'catalog'[\s\S]*<CatalogModrinthImport/)
  })
})

describe('publikacja wersji na Modrinth', () => {
  it('anonim i zwykly uzytkownik dostaja 404, zanim cokolwiek pojdzie do Modrinth', async () => {
    const pushVersion = vi.fn()
    g.pushVersion = pushVersion
    g.requireCatalogRead = (await import('../../server/utils/catalog-gate')).requireCatalogRead
    g.editableProject = (await import('../../server/utils/project-rights')).editableProject
    g.getRouterParam = () => 'p1'
    g.projectByIdOrSlug = async () => ({ id: 'p1', owner_id: 'owner' })
    g.projectStanding = async () => ({ mask: 0 })
    const route = (await import('../../server/api/catalog/project/[slug]/versions/[version]/modrinth.post')).default as (event: unknown) => Promise<unknown>

    await expect(route({})).rejects.toMatchObject({ statusCode: 404 })
    user.mockReturnValue({ id: 'u1', role: null })
    await expect(route({})).rejects.toMatchObject({ statusCode: 404 })
    expect(pushVersion).not.toHaveBeenCalled()
  })
})

describe('laczenie istniejacego projektu z Modrinth', () => {
  for (const file of ['modrinth.get', 'modrinth.post']) {
    it(`${file}: anonim i zwykly uzytkownik dostaja 404`, async () => {
      g.findMatch = vi.fn()
      g.linkExisting = vi.fn()
      g.requireCatalogRead = (await import('../../server/utils/catalog-gate')).requireCatalogRead
      g.editableProject = (await import('../../server/utils/project-rights')).editableProject
      g.getRouterParam = () => 'p1'
      g.projectByIdOrSlug = async () => ({ id: 'p1', owner_id: 'owner' })
      g.projectStanding = async () => ({ mask: 0 })
      const route = (await import(`../../server/api/catalog/project/[slug]/${file}.ts`)).default as (event: unknown) => Promise<unknown>
      user.mockReset()
      await expect(route({})).rejects.toMatchObject({ statusCode: 404 })
      user.mockReturnValue({ id: 'u1', role: null })
      await expect(route({})).rejects.toMatchObject({ statusCode: 404 })
      expect(g.findMatch).not.toHaveBeenCalled()
      expect(g.linkExisting).not.toHaveBeenCalled()
    })
  }
})
