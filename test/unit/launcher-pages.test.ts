import { existsSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import Changelog from '../../app/pages/launcher/changelog.vue'
import { useLauncherSoon, useLauncherVersion } from '../../app/composables/useLauncherVersion'
import Launcher from '../../app/pages/launcher/index.vue'
import Roadmap from '../../app/pages/roadmap.vue'
import { renderMarkdown } from '../../app/utils/markdown'
import { screenshot } from '../../app/utils/screenshots'
import { launcherReleases, type GithubRelease } from '../../shared/utils/launcher-releases'
import { runtimeConfig } from '../setup/globals'

const read = (file: string) => readFileSync(file, 'utf8')
const release = (more: Partial<GithubRelease>): GithubRelease => ({
  tag_name: 'v1.3.4', published_at: '2026-12-23T08:00:00Z', html_url: 'https://github.com/x', draft: false, prerelease: false,
  body: '## 📥 Downloads\r\n\r\n| a | b |\r\n\r\n## 📝 What\'s Changed\r\n\r\n### ✨ Features & Improvements\r\n- **New**: thing\r\n\r\n### 🐛 Bug Fixes\r\n- fixed',
  ...more,
})

describe('launcher changelog', () => {
  it('keeps only what changed and drops the emoji and the download table', () => {
    expect(launcherReleases([release({})])).toEqual([{
      version: '1.3.4', date: '2026-12-23T08:00:00Z', url: 'https://github.com/x',
      body: '### Features & Improvements\r\n- **New**: thing\r\n\r\n### Bug Fixes\r\n- fixed',
    }])
  })

  it('leaves out betas, drafts, the update channel and releases without notes', () => {
    expect(launcherReleases([
      release({ tag_name: 'v1.4.0-1', prerelease: true }), release({ draft: true }), release({ tag_name: 'ultraviolet' }), release({ body: null }),
    ])).toEqual([])
  })

  it('answers 502 instead of caching an empty list when GitHub fails', async () => {
    const cached = vi.fn((handler: unknown) => handler)
    vi.stubGlobal('defineCachedEventHandler', cached)
    const get = vi.fn()
    vi.stubGlobal('$fetch', get)
    const { default: handler } = await import('../../server/api/launcher/changelog.get') as unknown as { default: () => Promise<unknown> }
    get.mockResolvedValueOnce([release({})])
    expect(await handler()).toHaveLength(1)
    expect(get.mock.calls[0]![0]).toBe('https://api.github.com/repos/SpectraLauncher/Launcher/releases?per_page=100')
    get.mockRejectedValueOnce(new Error('rate limit'))
    await expect(handler()).rejects.toMatchObject({ statusCode: 502 })
    vi.unstubAllGlobals()
  })

  it('renders the notes through the shared markdown filter', () => {
    const page = read('app/pages/launcher/changelog.vue')
    expect(page).toContain('renderMarkdown(release.body)')
    expect(page.match(/v-html="([^"]+)"/g)).toEqual(['v-html="release.html"'])
  })
})

describe('roadmap', () => {
  beforeEach(() => vi.resetModules())

  async function frameSrc(roadmapUrl: string) {
    const config = runtimeConfig.public as Record<string, unknown>
    config.roadmapUrl = roadmapUrl
    let headers: Record<string, string> = {}
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('setResponseHeaders', (_event: unknown, value: Record<string, string>) => { headers = value })
    const { default: handler } = await import('../../server/middleware/security-headers') as unknown as { default: (event: unknown) => void }
    handler({})
    vi.unstubAllGlobals()
    delete config.roadmapUrl
    return /frame-src ([^;]+)/.exec(headers['content-security-policy']!)![1]!
  }

  it('lets the page frame the board, and only when its address is set', async () => {
    expect(await frameSrc('https://kanban.denalify.com/embed/abc')).toMatch(/ https:\/\/kanban\.denalify\.com$/)
    vi.resetModules()
    expect(await frameSrc('')).not.toContain('denalify')
  })

  it('stays hidden while the address is empty', () => {
    expect(read('app/pages/roadmap.vue')).toContain('if (!board) throw createError({ statusCode: 404, fatal: true })')
    for (const file of ['app/components/site/Footer.vue', 'app/pages/launcher/changelog.vue']) {
      expect(read(file), file).toMatch(/(roadmap \?|v-if="roadmap") ?[^\n]*\/roadmap/)
    }
  })
})

describe('launcher screenshots and features', () => {
  const pages = ['app/pages/index.vue', 'app/pages/launcher/index.vue'].map(read).join('\n')
  const launcher = read('app/pages/launcher/index.vue')

  it('every screenshot a page names exists', () => {
    const names = [
      ...[...pages.matchAll(/screenshot\('(\w+)'\)/g)].map(m => m[1]!),
      ...[...pages.matchAll(/shot: '([\w-]+)'/g)].map(m => m[1]!),
      ...[.../const SHOTS = \[([^\]]+)\]/.exec(launcher)![1]!.matchAll(/'(\w+)'/g)].map(m => m[1]!),
    ]
    expect(names.length).toBeGreaterThan(14)
    for (const name of names) expect(existsSync(`public/screenshots/${name}.png`), name).toBe(true)
  })

  it('has a picture for every row and every group of features, in both languages', () => {
    const shots = /const SHOTS = \[([^\]]+)\]/.exec(launcher)![1]!.match(/'\w+'/g)!.length
    const details = launcher.match(/shot: 'detail-/g)!.length
    const [en, pl] = ['en', 'pl'].map(lang => JSON.parse(read(`i18n/locales/${lang}.json`)).launcherPage)
    for (const texts of [en, pl]) {
      expect(texts.rows).toHaveLength(shots)
      expect(texts.features).toHaveLength(details)
    }
    const shape = (texts: typeof en) => texts.features.map((group: { items: { gate?: string, badge?: string, soon?: string }[] }) => group.items.map(item => [item.gate, !!item.badge, item.soon]))
    expect(shape(pl)).toEqual(shape(en))
  })

  it('names the parts of the closed catalog only while it is open', () => {
    expect(launcher).toContain('group.items.filter(item => !item.gate || catalogOpen)')
    for (const lang of ['en', 'pl']) {
      const { features } = JSON.parse(read(`i18n/locales/${lang}.json`)).launcherPage
      const open = features.flatMap((group: { items: { gate?: string, title: string }[] }) => group.items).filter((item: { gate?: string }) => !item.gate).map((item: { title: string }) => item.title).join(' ')
      expect(open).not.toMatch(/decoration|dekoracj|addon/i)
    }
  })
})

describe('rendered pages', () => {
  const texts = JSON.parse(read('i18n/locales/en.json'))
  const find = (key: string) => key.split('.').reduce((node, part) => node?.[part], texts)

  afterEach(() => vi.unstubAllGlobals())

  const fill = (text: string, values: { soon?: unknown } = {}) => text.replace('{soon}', String(vue.unref(values.soon) ?? '{soon}'))

  function render(page: vue.Component, { catalog = false, roadmapUrl = '', releases = null as unknown, version = '1.3.4' } = {}) {
    for (const [name, value] of Object.entries({
      ref: vue.ref, computed: vue.computed, renderMarkdown, screenshot,
      GITHUB_REPO: 'https://github.com/x',
      useI18n: () => ({ locale: vue.ref('en'), t: (key: string, values?: object) => fill(find(key) ?? key, values), tm: find, rt: fill }),
      useLocalePath: () => (path: string) => path,
      useCatalogOpen: () => catalog,
      useLauncherVersion, useLauncherSoon, dataKeys: { launcherVersion: () => 'launcher-version' },
      useOs: () => vue.ref('Windows'),
      useToast: () => ({}),
      useRuntimeConfig: () => ({ public: { siteUrl: 'https://usespectra.app', roadmapUrl } }),
      useFetch: (url: string) => ({ data: vue.ref(url === '/api/version' ? { version, releasesUrl: 'https://github.com/x' } : releases) }),
      useSeoMeta: () => {}, defineOgImage: () => {}, useSchemaOrg: () => {},
      defineWebPage: () => {}, defineQuestion: () => {}, defineSoftwareApp: () => {}, defineBreadcrumb: () => {},
    })) vi.stubGlobal(name, value)

    const app = vue.createSSRApp(page)
    Object.assign(app.config.globalProperties, { screenshot, GITHUB_REPO: 'https://github.com/x' })
    app.directive('reveal', {})
    app.component('AeroWindow', (_: unknown, { attrs }: vue.SetupContext) => vue.h('img', { src: attrs.src }))
    app.component('UiPageHeader', (_: unknown, { attrs, slots }: vue.SetupContext) => [vue.h('h1', String(attrs.title)), slots.default?.()])
    app.component('NuxtLink', (_: unknown, { attrs, slots }: vue.SetupContext) => vue.h('a', { href: attrs.to }, slots.default?.()))
    app.component('UButton', (_: unknown, { attrs }: vue.SetupContext) => vue.h('a', { href: attrs.to }, String(attrs.label)))
    for (const name of ['UIcon', 'UBadge', 'UAccordion', 'AeroMoon', 'AeroCloud', 'AeroFlyer', 'DiscordCta']) app.component(name, { render: () => null })
    for (const name of ['AeroPage', 'AeroSky', 'AeroSectionHead', 'AeroPanel', 'AeroButton', 'UiPageShell']) {
      app.component(name, (_: unknown, { slots }: vue.SetupContext) => Object.values(slots).map(slot => slot?.()))
    }
    return renderToString(app)
  }

  it('shows every open feature with its picture and hides the closed catalog', async () => {
    const html = await render(Launcher)
    for (const group of texts.launcherPage.features) {
      expect(html).toContain(group.title.replace('&', '&amp;'))
      for (const item of group.items) expect(html.includes(`<dt>${item.title}`), item.title).toBe(!item.gate)
    }
    expect(html.match(/screenshots\/detail-/g)).toHaveLength(5)
    expect(html).toContain('class="badge"')
    expect(await render(Launcher, { catalog: true })).toContain('<dt>Decorations')
  })

  it('marks what the latest release does not have yet, until 1.4.0 is out', async () => {
    const { features, rows, account } = texts.launcherPage
    const marked = [...rows, ...account, ...features.flatMap((group: { items: { gate?: string }[] }) => group.items.filter(item => !item.gate))].filter(item => item.soon)
    const before = await render(Launcher)
    expect(before.match(/class="badge">Soon</g)).toHaveLength(marked.length)
    expect(before).toContain('friends in your world without a server (soon), every')
    const after = await render(Launcher, { version: '1.4.0' })
    expect(after).not.toMatch(/soon/i)
    expect(after).toContain('friends in your world without a server, every')
    expect(after).toContain('class="badge">Beta<')
    for (const html of [before, after]) expect(html).not.toContain('{soon}')
  })

  it('passes the label to every text that has a place for it', () => {
    for (const lang of ['en', 'pl']) {
      const { aero, launcherPage } = JSON.parse(read(`i18n/locales/${lang}.json`))
      expect(JSON.stringify([aero, launcherPage]).split('{soon}').length - 1, lang).toBe(9)
    }
    const home = read('app/pages/index.vue')
    expect(home.match(/launcherLede', \{ soon \}|\.text`, \{ soon \}/g)).toHaveLength(3)
  })

  it('lists the versions, or says where to find them when the list did not load', async () => {
    const releases = [{ version: '1.3.4', date: '2026-12-23T08:00:00Z', url: '', body: '### Bug Fixes\n- fixed <script>x</script>' }]
    const html = await render(Changelog, { releases })
    expect(html).toContain('id="v1.3.4"')
    expect(html).toContain('December 23, 2026')
    expect(html).toContain('<h3>Bug Fixes</h3>')
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('/roadmap')
    expect(await render(Changelog, { roadmapUrl: 'https://kanban.example/embed/a' })).toMatch(/\/roadmap[\s\S]*could not be loaded/)
  })

  it('answers 404 without a board and frames it when there is one', async () => {
    await expect(render(Roadmap)).rejects.toMatchObject({ statusCode: 404 })
    expect(await render(Roadmap, { roadmapUrl: 'https://kanban.example/embed/a' })).toMatch(/<iframe src="https:\/\/kanban\.example\/embed\/a"[^>]* sandbox="allow-scripts/)
  })
})
