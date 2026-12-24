import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createSSRApp, defineComponent, h } from 'vue'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_BANNER, parseBanner, whiteReadsOn } from '../../shared/utils/site-banner'
import { dataKeys } from '../../app/utils/dataKeys'

afterEach(() => vi.unstubAllGlobals())

async function render(locale: string, banner: unknown) {
  for (const [name, value] of Object.entries({
    computed: vue.computed, dataKeys,
    useI18n: () => ({ locale: vue.ref(locale) }),
    useFetch: () => ({ data: vue.ref(banner) }),
  })) vi.stubGlobal(name, value)
  const { default: Banner } = await import('../../app/components/site/Banner.vue')
  const app = createSSRApp(Banner)
  app.component('UBanner', defineComponent({ props: ['title', 'ui'], setup: props => () => h('p', { class: props.ui.title }, props.title) }))
  return await renderToString(app)
}

describe('site banner', () => {
  it('starts with a banner that can be shown', () => {
    expect(parseBanner(DEFAULT_BANNER)).toEqual(DEFAULT_BANNER)
  })

  it('picks the text color that reads better', () => {
    for (const color of ['#000000', '#b3202c', '#3366ff']) expect(whiteReadsOn(color), color).toBe(true)
    for (const color of ['#ffffff', '#5fe1f3', '#e8b446']) expect(whiteReadsOn(color), color).toBe(false)
  })

  it('speaks the language of the page and falls back to English', async () => {
    const banner = { color: '#b3202c', text: 'Sale', textPl: 'Promocja' }
    expect(await render('en', banner)).toMatch(/text-white.*>Sale</)
    expect(await render('pl', banner)).toContain('>Promocja<')
    expect(await render('pl', { ...banner, textPl: '' })).toContain('>Sale<')
    expect(await render('en', { ...banner, color: '#ffffff' })).toContain('text-black')
  })

  it('draws nothing while it is off or could not be read', async () => {
    for (const banner of [undefined, { color: '#b3202c', text: '', textPl: '' }]) expect(await render('en', banner)).not.toContain('<p')
  })

  // The banner is pinned, so anything else pinned to the top has to start below it.
  it('leaves nothing pinned underneath it', () => {
    const files = readdirSync('app', { recursive: true, encoding: 'utf8' }).filter(file => /\.(vue|css)$/.test(file))
    const pinned = files.flatMap(file => readFileSync(join('app', file), 'utf8').split('\n')
      .filter(line => /position: sticky; top: (?!calc\(.*--site-banner)|(?:lg|md):top-24/.test(line)).map(line => `${file}: ${line.trim()}`))
    expect(pinned).toEqual([])
    expect(readFileSync('app/components/site/Navbar.vue', 'utf8').match(/top: calc\(1[04]px \+ var\(--site-banner, 0px\)\)/g)).toHaveLength(2)
  })
})
