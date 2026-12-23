import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import Analytics from '../../app/components/catalog/Analytics.vue'

const read = (file: string) => readFileSync(file, 'utf8')
const project = { id: 'p1', title: 'Better Doors', path: '/mod/better-doors', icon: null, views: 12, downloads: 3, series: [{ day: '2026-12-20', views: 12, downloads: 3 }] }

describe('analytics of an organization and of a person', () => {
  afterEach(() => vi.unstubAllGlobals())

  async function render(props: { org?: string }, projects = [project]) {
    const fetched = vi.fn((_url: string, _options: { query: vue.Ref<Record<string, string>> }) => ({
      data: vue.ref({ start: '2026-12-19', end: '2026-12-21', bucket: 'day', projects, totals: { views: 12, downloads: 3 } }), status: vue.ref('success'), refresh: () => {},
    }))
    for (const [name, value] of Object.entries({
      ref: vue.ref, computed: vue.computed, useFetch: fetched,
      useI18n: () => ({ locale: vue.ref('en'), t: (key: string) => key }), useLocalePath: () => (path: string) => path,
    })) vi.stubGlobal(name, value)
    const app = vue.createSSRApp({ render: () => vue.h(vue.Suspense, null, { default: () => vue.h(Analytics, props) }) })
    for (const name of ['UiPanel', 'UFormField']) app.component(name, (_: unknown, { slots }: vue.SetupContext) => slots.default?.())
    app.component('NuxtLink', (_: unknown, { attrs, slots }: vue.SetupContext) => vue.h('a', { href: attrs.to }, slots.default?.()))
    app.component('UChart', (_: unknown, { attrs }: vue.SetupContext) => vue.h('figure', { 'data-days': (attrs.data as unknown[]).length }))
    for (const name of ['UIcon', 'UButton', 'USelect', 'UInput', 'UAlert', 'UCheckbox', 'CatalogThumb']) app.component(name, { render: () => null })
    const html = await renderToString(app)
    return { html, query: fetched.mock.calls[0]![1].query.value }
  }

  it('asks for one organization only when it is given one', async () => {
    expect((await render({ org: 'spectra' })).query).toEqual({ org: 'spectra', period: '30' })
    expect((await render({})).query).toEqual({ period: '30' })
  })

  it('draws the chart and lists the projects', async () => {
    const { html } = await render({})
    expect(html).toMatch(/<figure[^>]* data-days="3"/)
    expect(html).toContain('<a href="/mod/better-doors"')
  })

  it('says it in the right words when there is nothing to show', async () => {
    expect((await render({}, [])).html).toContain('account.noProjects')
    expect((await render({ org: 'spectra' }, [])).html).toContain('catalog.org.noProjects')
  })

  it('is what both pages show', () => {
    expect(read('app/pages/dashboard/analytics.vue')).toMatch(/<CatalogAnalytics class="[^"]*" \/>/)
    expect(read('app/pages/org/[slug]/settings/analytics.vue')).toContain('<CatalogAnalytics :org="String(route.params.slug ?? \'\')">')
  })
})
