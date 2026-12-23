import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CONTENT_MENU, contentMenu, launcherMenu } from '../../app/utils/contentMenu'
import { ACTIVE_TYPES } from '../../shared/utils/catalog-types'

const locales = ['en', 'pl'].map(loc => JSON.parse(readFileSync(`i18n/locales/${loc}.json`, 'utf8')))
const navbar = readFileSync('app/components/site/Navbar.vue', 'utf8')

describe('content menu', () => {
  it('lists the Minecraft content kinds in the agreed order, without launcher addons', () => {
    expect(CONTENT_MENU).toEqual(['mod', 'modpack', 'resourcepack', 'datapack', 'schematic', 'plugin', 'server'])
  })

  it('links open types, greys out the rest and carries no descriptions', () => {
    const items = contentMenu(path => `/pl${path}`, key => key)
    expect(items.map(item => item.label)).toEqual([
      'nav.mods', 'nav.modpacks', 'nav.resourcepacks', 'nav.datapacks', 'nav.schematics', 'nav.plugins', 'nav.servers',
    ])
    for (const [i, type] of CONTENT_MENU.entries()) {
      expect(items[i], type).not.toHaveProperty('description')
      if (ACTIVE_TYPES.includes(type)) expect(items[i], type).toHaveProperty('to')
      else expect(items[i], type).toMatchObject({ disabled: true })
      expect(items[i], type).not.toMatchObject({ disabled: true, to: expect.anything() })
    }
  })

  it('puts the launcher download, its changelog and its addons under Launcher', () => {
    expect(launcherMenu(path => `/pl${path}`, key => key)).toEqual([
      { label: 'nav.download', icon: 'i-uil-download-alt', to: '/pl/launcher' },
      { label: 'nav.changelog', icon: 'i-uil-history', to: '/pl/launcher/changelog' },
      { label: 'nav.addons', icon: 'i-uil-plus-square', to: '/pl/addon' },
    ])
  })

  it('has every label in every locale', () => {
    for (const dict of locales) {
      const keys: string[] = []
      const t = (key: string) => (keys.push(key), key)
      contentMenu(path => path, t)
      launcherMenu(path => path, t)
      for (const key of ['nav.content', ...keys]) expect(dict.nav[key.slice(4)], key).toBeTruthy()
    }
  })

  it('opens both menus only while the catalog is visible to this viewer, Content before Tools', () => {
    expect(navbar).toMatch(/catalogVisible\.value\s+\? \{ label: 'Launcher', icon: 'i-uil-home', children: launcherMenu\(localePath, t\)/)
    expect(navbar).toMatch(/: \{ label: 'Launcher', icon: 'i-uil-home', to: localePath\('\/launcher'\) \}/)
    expect(navbar).toMatch(/\.\.\.\(catalogVisible\.value \? \[\{ label: t\('nav\.content'\), icon: 'i-uil-apps', children: contentMenu\(localePath, t\)/)
    expect(navbar.indexOf("label: t('nav.content')")).toBeLessThan(navbar.indexOf("label: 'Tools'"))
  })
})

describe('navbar blur', () => {
  it('keeps backdrop-filter off the desktop header itself so its submenus can still blur the page', () => {
    const style = navbar.slice(navbar.indexOf('<style'), navbar.indexOf('@media (max-width: 640px)'))
    const rules = [...style.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    for (const [, selector, body] of rules) {
      if (body.includes('backdrop-filter')) expect(selector.trim(), selector).toMatch(/::after$/)
    }
    expect(rules.some(([, selector, body]) => selector.trim() === '.spectra-navigation.solid::after' && body.includes('backdrop-filter'))).toBe(true)
  })
})
