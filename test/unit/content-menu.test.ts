import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CONTENT_MENU, contentMenu } from '../../app/utils/contentMenu'
import { ACTIVE_TYPES } from '../../shared/utils/catalog-types'

const locales = ['en', 'pl'].map(loc => JSON.parse(readFileSync(`i18n/locales/${loc}.json`, 'utf8')))

describe('content menu', () => {
  it('lists the seven project kinds in the agreed order', () => {
    expect(CONTENT_MENU).toEqual(['addon', 'mod', 'modpack', 'resourcepack', 'datapack', 'schematic', 'plugin'])
  })

  it('links open types, greys out the rest and carries no descriptions', () => {
    const items = contentMenu(path => `/pl${path}`, key => key)
    expect(items[0]).toEqual({ label: 'nav.launcherAddons', icon: 'i-uil-plus-square', to: '/pl/addon' })
    expect(items.map(item => item.label)).toEqual([
      'nav.launcherAddons', 'nav.mods', 'nav.modpacks', 'nav.resourcepacks', 'nav.datapacks', 'nav.schematics', 'nav.plugins',
    ])
    for (const [i, type] of CONTENT_MENU.entries()) {
      expect(items[i], type).not.toHaveProperty('description')
      if (ACTIVE_TYPES.includes(type)) expect(items[i], type).toHaveProperty('to')
      else expect(items[i], type).toMatchObject({ disabled: true })
      expect(items[i], type).not.toMatchObject({ disabled: true, to: expect.anything() })
    }
  })

  it('has every label in every locale', () => {
    for (const dict of locales) {
      const keys: string[] = []
      contentMenu(path => path, key => (keys.push(key), key))
      for (const key of ['nav.content', ...keys]) expect(dict.nav[key.slice(4)], key).toBeTruthy()
    }
  })

  it('shows the menu only while the catalog is visible to this viewer', () => {
    const navbar = readFileSync('app/components/site/Navbar.vue', 'utf8')
    expect(navbar).toMatch(/\.\.\.\(catalogVisible\.value \? \[\{\s+label: t\('nav\.content'\)[\s\S]*?children: contentMenu\(localePath, t\)/)
    expect(navbar.indexOf("label: t('nav.content')")).toBeLessThan(navbar.indexOf("label: 'Tools'"))
  })
})
