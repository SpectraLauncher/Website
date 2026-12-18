import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../server/utils/db', () => ({ exec: vi.fn(), one: vi.fn(), q: vi.fn(), usePool: vi.fn() }))

const db = await import('../../server/utils/db')
const catalog = await import('../../server/utils/catalog')
const { visibleProject } = await import('../../server/utils/catalog-public')
const {
  ACTIVE_TYPES,
  CATEGORIES,
  PROJECT_TYPES,
  isActiveType,
  isLauncherType,
  loadersForType,
} = await import('../../shared/utils/catalog-types')

const admin = { id: 'a1', role: 'admin' }

const project = (type: string, status = 'published') =>
  ({ id: 'p1', type, status, owner_id: 'u1', org_id: null }) as never

beforeEach(() => {
  vi.mocked(db.one).mockReset().mockResolvedValue(undefined as never)
  vi.mocked(db.q).mockReset().mockResolvedValue([] as never)
})

describe('ACTIVE_TYPES', () => {
  it('otwiera wszystkie typy', () => {
    expect([...ACTIVE_TYPES].sort()).toEqual([...PROJECT_TYPES].sort())
  })

  it('zawiera wylacznie znane typy', () => {
    for (const type of ACTIVE_TYPES) expect(PROJECT_TYPES, type).toContain(type)
  })

  it('addon ma kategorie, ale nie ma loadera, wersji gry ani srodowiska', () => {
    expect(loadersForType('addon')).toEqual([])
    expect(CATEGORIES.addon.length).toBeGreaterThan(0)
    expect(isLauncherType('addon')).toBe(true)
    for (const type of ['mod', 'plugin', 'shader', 'resourcepack', 'modpack', 'schematic']) {
      expect(isLauncherType(type), type).toBe(false)
    }
  })

  it('straznik odrzuca stare typy i smieci', () => {
    expect(isActiveType('addon')).toBe(true)
    expect(isActiveType('mod')).toBe(true)
    for (const value of ['nonsense', 'toString', null, ['addon']]) {
      expect(isActiveType(value), String(value)).toBe(false)
    }
  })
})

describe('nieznany typ nie istnieje dla nikogo', () => {
  it('projekt nieznanego typu jest niewidoczny nawet dla admina, opublikowany mod widzi kazdy', async () => {
    expect(await visibleProject(project('minigame'), admin)).toBe(false)
    expect(await visibleProject(project('mod'), null)).toBe(true)
  })

  it('opublikowany addon jest widoczny', async () => {
    expect(await visibleProject(project('addon'), null)).toBe(true)
  })

  it('wyszukanie po slugu i id pyta tylko o aktywne typy', async () => {
    await catalog.projectByIdOrSlug('some-slug')
    const [sql, params] = vi.mocked(db.one).mock.calls[0]!
    expect(sql).toMatch(/type = ANY\(\$2\)/)
    expect(params).toEqual(['some-slug', ACTIVE_TYPES])
  })

  it('lista projektow zawsze zaweza do aktywnych typow', async () => {
    vi.mocked(db.one).mockResolvedValue({ n: 0 } as never)
    await catalog.listProjects({})
    const [sql, params] = vi.mocked(db.one).mock.calls[0]!
    expect(sql).toMatch(/type = ANY\(\$\d+\)/)
    expect(params).toContainEqual(ACTIVE_TYPES)
  })

  it('projekty wlasciciela i kolejka tez', async () => {
    await catalog.ownedProjects('u1', [])
    await catalog.queueCounts()
    for (const [sql, params] of vi.mocked(db.q).mock.calls) {
      expect(sql).toMatch(/type = ANY\(\$\d+\)/)
      expect((params as unknown[]).some(value => Array.isArray(value) && value.length > 0 && value.every(isActiveType)), sql).toBe(true)
    }
  })

  it('nie da sie zalozyc projektu nieznanego typu', async () => {
    await expect(catalog.createProject({ type: 'minigame', title: 'x' } as never, 'u1'))
      .rejects.toMatchObject({ statusCode: 400 })
  })
})

describe('lista addonow nie lapie innych typow', () => {
  it('wyszukanie typu addon nie dolacza projektow po loaderze', async () => {
    vi.mocked(db.one).mockResolvedValue({ n: 0 } as never)
    await catalog.listProjects({ type: 'addon' })
    const [sql, params] = vi.mocked(db.one).mock.calls[0]!
    const typeAt = (params as unknown[]).indexOf('addon') + 1
    expect(sql).toContain(`(type = $${typeAt} OR (type = ANY($${typeAt + 1}) AND loaders && $${typeAt + 2}))`)
    expect((params as unknown[])[typeAt + 1]).toEqual([])
  })

  it('mody i pluginy dalej dziela sie loaderami', async () => {
    vi.mocked(db.one).mockResolvedValue({ n: 0 } as never)
    await catalog.listProjects({ type: 'mod' })
    const [, params] = vi.mocked(db.one).mock.calls[0]!
    const typeAt = (params as unknown[]).indexOf('mod') + 1
    expect((params as unknown[])[typeAt]).toEqual(['mod', 'plugin', 'datapack'])
    expect((params as unknown[])[typeAt + 1]).toContain('fabric')
  })

  it('liczniki filtrow dla addonow tez', async () => {
    await catalog.catalogFacets('addon')
    expect(vi.mocked(db.q)).toHaveBeenCalled()
    for (const [, params] of vi.mocked(db.q).mock.calls) {
      expect(params).toEqual([expect.anything(), ACTIVE_TYPES, 'addon', expect.anything(), []])
    }
  })
})

describe('decorations apart from the catalog', async () => {
  const { PROJECT_CATALOG_TYPES, DECORATION_TYPES, isDecorationType } = await import('../../shared/utils/catalog-types')

  it('the catalog never holds a decoration and decorations hold nothing else', () => {
    expect(DECORATION_TYPES).toEqual(['cosmetic'])
    expect(PROJECT_CATALOG_TYPES).not.toContain('cosmetic')
    expect(PROJECT_CATALOG_TYPES).toContain('addon')
    expect([...PROJECT_CATALOG_TYPES, ...DECORATION_TYPES].sort()).toEqual([...ACTIVE_TYPES].sort())
    expect(isDecorationType('addon')).toBe(false)
  })

  it('admin catalog lists ask for catalog types only', () => {
    for (const route of ['server/api/admin/catalog/projects.get.ts', 'server/api/admin/catalog/queue.get.ts']) {
      expect(readFileSync(route, 'utf8'), route).toContain('types: PROJECT_CATALOG_TYPES')
    }
  })
})
