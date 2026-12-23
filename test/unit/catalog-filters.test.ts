import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { chipState, filterKeys, filterSections, searchFilters, toggleChip } from '../../app/utils/catalogFilters'
import { CATEGORIES, PROJECT_CATALOG_TYPES } from '../../shared/utils/catalog-types'

const keysOf = (type: Parameters<typeof filterSections>[0]) => filterSections(type).map(section => section.key)

describe('filtry katalogu per typ', () => {
  it('mod: wersja, loader, srodowisko, kategorie, zaleznosci, zaawansowane', () => {
    expect(keysOf('mod')).toEqual([
      'gameVersions', 'loaders', 'environment', 'category-categories', 'dependsOn', 'openSource', 'modgrade', 'disclosures',
    ])
  })

  it('plugin rozdziela loadery od platform proxy', () => {
    const sections = filterSections('plugin')
    expect(sections.find(s => s.key === 'platforms')?.options).toEqual(['bungeecord', 'velocity', 'waterfall', 'geyser'])
    expect(sections.find(s => s.key === 'loaders')?.options).not.toContain('velocity')
    expect(keysOf('plugin')).not.toContain('environment')
  })

  it('modpack bierze loadery modow i nazywa zaleznosci zawartoscia', () => {
    const sections = filterSections('modpack')
    expect(sections.find(s => s.key === 'loaders')?.options).toEqual([
      'fabric', 'quilt', 'forge', 'neoforge', 'modloader', 'babric', 'rift', 'nilloader', 'ornithe',
      'liteloader', 'legacy-fabric', 'java-agent',
    ])
    expect(sections.find(s => s.key === 'dependsOn')?.title).toBe('catalog.filter.includedContent')
  })

  it('shader i resourcepack dziela kategorie na grupy jak Modrinth', () => {
    expect(keysOf('shader')).toEqual(expect.arrayContaining(['loaders', 'category-categories', 'category-features', 'category-performance']))
    expect(filterSections('shader').find(s => s.key === 'loaders')?.options).toContain('vanilla')
    expect(keysOf('resourcepack')).toEqual(expect.arrayContaining(['category-categories', 'category-features', 'category-resolutions']))
    expect(keysOf('resourcepack')).not.toContain('loaders')
  })

  it('kazda kategoria typu jest w ktoryms filtrze', () => {
    for (const type of PROJECT_CATALOG_TYPES) {
      const shown = filterSections(type).filter(s => s.key.startsWith('category-')).flatMap(s => s.options)
      expect(shown.sort(), type).toEqual([...CATEGORIES[type]].sort())
    }
  })

  it('kazdy tytul i klucz etykiety ma tlumaczenie w en i pl', () => {
    for (const lang of ['en', 'pl']) {
      const dict = JSON.parse(readFileSync(`i18n/locales/${lang}.json`, 'utf8'))
      const lookup = (key: string) => key.split('.').reduce((node, part) => node?.[part], dict)
      for (const type of PROJECT_CATALOG_TYPES) {
        for (const section of filterSections(type)) {
          expect(lookup(section.title), `${lang} ${section.title}`).toBeTypeOf('string')
          for (const option of !section.labelKey || section.labelKey === 'catalog.loaderNames' ? [] : section.options) {
            expect(lookup(`${section.labelKey}.${option}`), `${lang} ${section.labelKey}.${option}`).toBeTypeOf('string')
          }
        }
      }
    }
  })
})

describe('wybieranie i wykluczanie', () => {
  const loaders = filterSections('mod').find(s => s.key === 'loaders')!
  const disclosures = filterSections('mod').find(s => s.key === 'disclosures')!

  it('wykluczenie zdejmuje wybor i odwrotnie', () => {
    const picked: Record<string, string[]> = {}
    toggleChip(loaders, picked, 'fabric')
    expect(chipState(loaders, picked, 'fabric')).toBe('included')
    toggleChip(loaders, picked, 'fabric', true)
    expect(picked).toEqual({ l: [], nl: ['fabric'] })
    toggleChip(loaders, picked, 'fabric')
    expect(picked).toEqual({ l: ['fabric'], nl: [] })
  })

  it('deklaracje da sie tylko wykluczyc', () => {
    const picked: Record<string, string[]> = {}
    toggleChip(disclosures, picked, 'ai_content')
    expect(chipState(disclosures, picked, 'ai_content')).toBe('excluded')
  })

  it('zamienia klucze z adresu na parametry API', () => {
    expect(searchFilters({ v: ['1.21'], nc: ['cursed'], nr: ['8x-'], r: ['16x', '32x'], dep: [], os: [], nos: ['open_source'] })).toEqual({
      gameVersions: '1.21',
      notCategories: 'cursed,8x-',
      anyCategories: '16x,32x',
      openSource: 'false',
    })
  })

  it('zna kazdy klucz, ktory pisze pasek boczny', () => {
    expect(filterKeys(filterSections('resourcepack'))).toEqual(['v', 'c', 'nc', 'r', 'nr', 'dep', 'os', 'nos', 'mg', 'nd'])
    expect(searchFilters({ mg: ['modgrade_passed'] })).toEqual({ modgradePassed: 'true' })
  })
})
