import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { fixture, hasFixtures } from '../fixtures'
import { ACTIVE_TYPES, CATEGORIES, PROJECT_TYPES, TYPE_PREFIX, isProjectType, loadersForType } from '../../shared/utils/catalog-types'
import { PUBLICATION_TYPES, compatibilityProblems, isPublicationType } from '../../shared/utils/publication-types'
import { RESERVED_SLUGS } from '../../shared/utils/catalog-slug'
import { catalogTypeByPrefix, CATALOG_TYPES } from '../../app/utils/catalogTypes'

vi.mock('../../server/utils/db', () => ({ exec: vi.fn(), one: vi.fn(), q: vi.fn(), usePool: vi.fn() }))
vi.mock('../../server/utils/content-store', () => ({ readContent: vi.fn(), storeDerived: vi.fn() }))
vi.mock('../../server/utils/game-versions', () => ({ minecraftVersions: async () => [], releaseIds: () => [], expandRange: () => [] }))

const SEVEN = ['mod', 'modpack', 'shader', 'schematic', 'resourcepack', 'datapack', 'plugin']
const locales = ['en', 'pl'].map(loc => JSON.parse(readFileSync(`i18n/locales/${loc}.json`, 'utf8')))

describe('publication types', () => {
  it('covers the seven types and leaves addons and decorations out', () => {
    expect(Object.keys(PUBLICATION_TYPES).sort()).toEqual([...SEVEN].sort())
    expect(isPublicationType('addon')).toBe(false)
    expect(isPublicationType('cosmetic')).toBe(false)
    expect(isPublicationType('toString')).toBe(false)
  })

  it('opens every one of them, each under its own address', () => {
    for (const type of SEVEN) {
      expect(ACTIVE_TYPES, type).toContain(type)
      expect(catalogTypeByPrefix(TYPE_PREFIX[type as never])?.type, type).toBe(type)
    }
  })

  it('gives every type an address, categories, a listing and the strings they need', () => {
    for (const type of SEVEN) {
      expect(isProjectType(type), type).toBe(true)
      expect(RESERVED_SLUGS.has(TYPE_PREFIX[type as never]), type).toBe(true)
      expect(CATEGORIES[type as never].length, type).toBeGreaterThan(0)
      const listing = CATALOG_TYPES.find(entry => entry.type === type)
      expect(listing?.prefix, type).toBe(TYPE_PREFIX[type as never])
      for (const dict of locales) {
        expect(dict.catalog.admin.types[type], type).toBeTruthy()
        expect(dict.catalog[listing!.key]?.title, type).toBeTruthy()
        for (const category of CATEGORIES[type as never]) expect(dict.catalog.categoryNames[category], category).toBeTruthy()
        for (const item of PUBLICATION_TYPES[type as keyof typeof PUBLICATION_TYPES].review) expect(dict.catalog.case.focus[item], item).toBeTruthy()
      }
    }
    expect(new Set(PROJECT_TYPES.map(type => TYPE_PREFIX[type])).size).toBe(PROJECT_TYPES.length)
  })

  it('asks for a loader only where a loader belongs to the type', () => {
    for (const [type, rules] of Object.entries(PUBLICATION_TYPES)) {
      const own = (rules as { loadersOf?: string }).loadersOf ?? type
      if ((rules.compatibility as readonly string[]).includes('loaders')) expect(loadersForType(own as never).length, type).toBeGreaterThan(0)
    }
    expect(loadersForType('datapack')).toEqual(['datapack'])
  })

  it('scans only the types that carry code', () => {
    const scanned = Object.entries(PUBLICATION_TYPES).filter(([, rules]) => rules.scan).map(([type]) => type)
    expect(scanned.sort()).toEqual(['mod', 'modpack', 'plugin'])
  })

  it('names what a version still lacks', () => {
    const jar = [{ filename: 'boat.jar', primary: true }]
    expect(compatibilityProblems('mod', { loaders: ['fabric'], gameVersions: ['1.21'], files: jar })).toEqual([])
    expect(compatibilityProblems('mod', { loaders: ['paper'], gameVersions: [], files: [{ filename: 'boat.zip' }] }))
      .toEqual(['loaders', 'gameVersions', 'file'])
    expect(compatibilityProblems('resourcepack', { meta: { packFormat: 34 }, files: [{ filename: 'Pack.ZIP' }] })).toEqual([])
    expect(compatibilityProblems('datapack', { meta: {}, gameVersions: ['1.21'] })).toEqual(['packFormat'])
    expect(compatibilityProblems('schematic', { loaders: ['litematic'], gameVersions: ['1.21'], files: [{ filename: 'house.litematic' }] })).toEqual([])
    expect(compatibilityProblems('modpack', { loaders: ['fabric'], gameVersions: ['1.21'], files: [{ filename: 'pack.mrpack' }] })).toEqual([])
    expect(compatibilityProblems('addon', {})).toEqual([])
  })
})

describe.skipIf(!hasFixtures('sample-datapack.zip'))('datapack file', () => {
  it('is recognised as a datapack with its pack format', async () => {
    const { analyzeUpload } = await import('../../server/utils/catalog-analyze')
    const analysis = await analyzeUpload(fixture('sample-datapack.zip'), 'sample-datapack.zip')
    expect(analysis).toMatchObject({ detected: 'datapack', loaders: ['datapack'], summary: 'Spectra sample datapack', meta: { packFormat: 48 } })
    expect(analysis.warnings.map(warning => warning.code)).toContain('catalog.warn.datapack')
    expect(compatibilityProblems('datapack', { ...analysis, gameVersions: ['1.21'], files: [{ filename: 'sample-datapack.zip' }] })).toEqual([])
  })
})
