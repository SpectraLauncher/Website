import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { compileScript, parse } from 'vue/compiler-sfc'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { decorationCollections } from '../../app/utils/decoration-collections'
import { BUILTIN_DECORATIONS, type CatalogBundle } from '../../shared/utils/decorations'

const require = createRequire(import.meta.url)
const Render = defineComponent({ props: ['item', 'decorative'], setup: props => () => h('span', { 'data-preview': props.item.slug, 'aria-hidden': props.decorative || undefined }) })
const { descriptor } = parse(readFileSync('app/components/decorations/CollectionCard.vue', 'utf8'))
const script = compileScript(descriptor, { id: 'collection-test', inlineTemplate: true, templateOptions: { ssr: true } })
const compiled = ts.transpileModule(script.content, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const componentModule = { exports: {} as { default?: any } }
const componentRequire = (name: string) => name === './Render.vue' ? { default: Render } : require(name)
new Function('require', 'exports', 'module', 'useLocalePath', compiled)(componentRequire, componentModule.exports, componentModule, () => (path: string) => path)
const Card = componentModule.exports.default

const Link = defineComponent({ props: ['to', 'ariaCurrentValue'], setup: (props, { slots }) => () => h('a', { href: props.to.path + '?' + new URLSearchParams(props.to.query), 'aria-current': props.ariaCurrentValue }, slots.default?.()) })
const items = BUILTIN_DECORATIONS.map(item => ({ ...item, projectId: `project-${item.id}` }))

async function render(overrides: Partial<CatalogBundle> = {}, paid = false, banner = false) {
  const bundle = { id: 'collection', slug: 'crystal-and-glow', title: 'Crystal & glow', summary: 'Crystals and a luminous companion.', items: ['project-crystal_crown', 'project-wisp'], ...overrides }
  const [collection] = decorationCollections(paid ? items.map(item => ({ ...item, priceMinor: 500 })) : items, [bundle])
  const app = createSSRApp(Card, { collection, banner })
  app.component('NuxtLink', Link)
  app.component('UIcon', defineComponent({ setup: () => () => h('span', { 'aria-hidden': 'true' }) }))
  return renderToString(app)
}

describe('collection card server render', () => {
  it('links to the real bundle filter with its title, current count and free price', async () => {
    const html = await render()
    expect(html).toContain('href="/decorations?bundle=crystal-and-glow"')
    expect(html).toContain('Crystal &amp; glow')
    expect(html).toMatch(/2 decorations.*?Free/s)
    expect(html).toContain('Explore collection')
    expect(html).not.toContain('Try on')
  })

  it('keeps decorative artwork out of the accessible link name', async () => {
    const html = await render()
    expect(html).toMatch(/class="collection-art" aria-hidden="true"/)
    expect(html).toContain('data-preview="crystal-crown"')
    expect(html).toContain('data-preview="wisp"')
    expect(html.match(/<a\b/g)).toHaveLength(1)
    expect(html).not.toContain('<button')
  })

  it('handles a one-item collection and does not advertise paid items as free', async () => {
    const html = await render({ items: ['project-wisp'] }, true)
    expect(html).toContain('1 decoration')
    expect(html).not.toContain('1 decorations')
    expect(html).not.toContain('Free')
  })

  it('escapes administrator content and preserves a real destination in an interlude', async () => {
    const html = await render({ title: '<script>bad()</script>', summary: 'A & B', slug: 'constructor' }, false, true)
    expect(html).toContain('&lt;script&gt;bad()&lt;/script&gt;')
    expect(html).not.toContain('<script>')
    expect(html).toContain('A &amp; B')
    expect(html).toContain('collection-banner')
    expect(html).toContain('href="/decorations?bundle=constructor"')
  })
})
