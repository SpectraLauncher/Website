import { describe, expect, it } from 'vitest'
import { decorationCollections, relatedDecorations } from '../../app/utils/decoration-collections'
import { BUILTIN_DECORATIONS, filterDecorations, type CatalogBundle } from '../../shared/utils/decorations'

const items = BUILTIN_DECORATIONS.map(item => ({ ...item, projectId: `project-${item.id}` }))
const bundle = (slug: string, ids: string[]): CatalogBundle => ({ id: slug, slug, title: slug, summary: 'Collection description.', items: ids.map(id => `project-${id}`) })

describe('decoration collections', () => {
  it('uses publication IDs and the same membership/order as the destination filter', () => {
    const source = bundle('crystal-and-glow', ['wisp', 'crystal_crown', 'moth_wings'])
    const [collection] = decorationCollections(items, [source])
    expect(collection?.items).toEqual(filterDecorations(items, { bundle: source }))
    expect(collection?.items.map(item => item.id)).toEqual(['wisp', 'crystal_crown', 'moth_wings'])
  })

  it('omits empty collections and counts only decorations returned by the published catalog', () => {
    const result = decorationCollections(items, [bundle('gone', ['unpublished']), bundle('visible', ['wisp', 'unpublished'])])
    expect(result).toHaveLength(1)
    expect(result[0]?.bundle.slug).toBe('visible')
    expect(result[0]?.items.map(item => item.id)).toEqual(['wisp'])
  })

  it('preserves the administrator order when selecting the first three featured collections', () => {
    const sources = ['stardust', 'arcana', 'christmas', 'crystal-and-glow'].map(slug => bundle(slug, ['wisp']))
    expect(decorationCollections(items, sources).slice(0, 3).map(entry => entry.bundle.slug)).toEqual(['stardust', 'arcana', 'christmas'])
    expect(sources.map(entry => entry.slug)).toEqual(['stardust', 'arcana', 'christmas', 'crystal-and-glow'])
  })

  it('uses only current members for artwork and promotes a back decoration without reordering the collection', () => {
    const [collection] = decorationCollections(items, [bundle('crystal-and-glow', ['crystal_crown', 'moth_wings', 'wisp'])])
    expect(collection?.artwork.map(item => item.id)).toEqual(['moth_wings', 'crystal_crown'])
    expect(collection?.items[0]?.id).toBe('crystal_crown')
  })

  it('does not duplicate a single item in a collection illustration', () => {
    expect(decorationCollections(items, [bundle('solo', ['wisp'])])[0]?.artwork.map(item => item.id)).toEqual(['wisp'])
  })

  it('updates the count and illustration when a member disappears', () => {
    const source = bundle('crystal-and-glow', ['crystal_crown', 'moth_wings'])
    const [collection] = decorationCollections(items.filter(item => item.id !== 'moth_wings'), [source])
    expect(collection?.items).toHaveLength(1)
    expect(collection?.artwork.map(item => item.id)).toEqual(['crystal_crown'])
  })

  it('supports empty catalogs and previously unknown collection slugs', () => {
    expect(decorationCollections([], [bundle('christmas', ['wisp'])])).toEqual([])
    expect(decorationCollections(items, [])).toEqual([])
    const [collection] = decorationCollections(items, [bundle('constructor', ['wisp'])])
    expect(collection?.bundle.slug).toBe('constructor')
    expect(typeof collection?.tone).toBe('string')
  })
})

describe('related decorations', () => {
  const tagged = items.map(item => item.id === 'stardust_trail' ? { ...item, tags: ['new' as const] } : item.id === 'moth_wings' ? { ...item, tags: ['new' as const] } : item)
  const aura = { ...tagged.find(item => item.id === 'stardust_aura')!, tags: ['new' as const] }

  it('fills the same-slot rail without the decoration itself', () => {
    const { sameSlot } = relatedDecorations(aura, tagged)
    expect(sameSlot.map(item => item.id)).toContain('stardust_trail')
    expect(sameSlot.every(item => item.slot === aura.slot && item.id !== aura.id)).toBe(true)
  })

  it('suggests other slots, decorations sharing a tag first', () => {
    const { more } = relatedDecorations(aura, tagged)
    expect(more.every(item => item.slot !== aura.slot)).toBe(true)
    expect(more[0]?.id).toBe('moth_wings')
  })

  it('caps both rails', () => {
    const { sameSlot, more } = relatedDecorations(aura, tagged, 1)
    expect(sameSlot).toHaveLength(1)
    expect(more).toHaveLength(1)
  })
})
