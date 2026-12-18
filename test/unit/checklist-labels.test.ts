import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { CHECKLIST_ITEMS } from '../../shared/utils/project-checklist'

const locale = (name: string) => JSON.parse(readFileSync(`i18n/locales/${name}.json`, 'utf8'))

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

describe('etykiety listy kontrolnej', () => {
  it.each(['en', 'pl'])('%s: kazda pozycja ma tekst i podpowiedz', (name) => {
    const items = locale(name).checklist.items
    for (const item of CHECKLIST_ITEMS) {
      expect(typeof items[item], item).toBe('string')
      expect(typeof items[`${item}Hint`], `${item}Hint`).toBe('string')
    }
  })

  // Klucz jest skladany w locie, wiec sprawdzanie kluczy go nie widzi: tak w
  // panelu przegladu pokazal sie surowy "checklist.items.summary.label".
  it('nikt nie dokleja do klucza pozycji niczego poza Hint', () => {
    const wrong = walk('app')
      .filter(file => /\.(vue|ts)$/.test(file))
      .filter(file => /checklist\.items\.\$\{[^}]+\}(?!Hint`)[^`]/.test(readFileSync(file, 'utf8')))
    expect(wrong).toEqual([])
  })
})
