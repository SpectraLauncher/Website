import type { DecorationPlayer } from './decoration-player'

export const DECORATION_SLOTS = ['head', 'back', 'arms', 'tail', 'companion', 'particles', 'aura'] as const
export type DecorationSlot = typeof DECORATION_SLOTS[number]

export interface Decoration {
  id: string
  projectId?: string
  slug: string
  title: string
  slot: DecorationSlot
  summary: string
  priceMinor: number
  currency: string
  builtinId?: string
  collections?: string[]
  assetUrl?: string
  assetFiles?: string[]
  /** Color channels of an uploaded model, from its channels.json. */
  channels?: { label: string, default: string }[]
  allowOutline?: boolean
  variants?: { id: string, label: string, hide?: string[] }[]
  version?: string
  status?: string
  previewPlayer?: DecorationPlayer
}

export const DECORATION_CATEGORIES = [
  { id: 'all', label: 'All decorations', icon: 'i-pixelarticons-layout' },
  { id: 'head', label: 'Headwear', icon: 'i-pixelarticons-crown' },
  { id: 'back', label: 'Wings & back', icon: 'i-pixelarticons-cloud' },
  { id: 'arms', label: 'Arms', icon: 'i-pixelarticons-zap' },
  { id: 'tail', label: 'Tails', icon: 'i-pixelarticons-zap' },
  { id: 'companion', label: 'Companions', icon: 'i-pixelarticons-heart' },
  { id: 'particles', label: 'Particles', icon: 'i-pixelarticons-sparkles' },
  { id: 'aura', label: 'Auras', icon: 'i-pixelarticons-sparkles' },
] as const

export const DECORATION_COLLECTIONS = [
  { id: 'christmas', title: 'Christmas', summary: 'Candlelight, little reindeer and a little holiday magic.', ids: [], icon: 'i-pixelarticons-gift' },
  { id: 'arcana', title: 'Arcana', summary: 'An ancient book, a celestial dragon and glowing runes.', ids: [], icon: 'i-pixelarticons-sparkles' },
  { id: 'crystal-and-glow', title: 'Crystal & glow', summary: 'Crystals, violet wings and a luminous companion.', ids: ['crystal_crown', 'moth_wings', 'wisp'], icon: 'i-pixelarticons-sparkles' },
  { id: 'stardust', title: 'Stardust', summary: 'Keep the stars close, or leave them in your wake.', ids: ['stardust_aura', 'stardust_trail'], icon: 'i-pixelarticons-sparkles' },
  { id: 'wild-side', title: 'A little wild', summary: 'Add a fox tail and bring a friend along.', ids: ['fox_tail', 'wisp'], icon: 'i-pixelarticons-heart' },
] as const

export function filterDecorations(items: Decoration[], filters: { q?: string, category?: string, collection?: string, sort?: string }) {
  const search = (filters.q || '').trim().toLowerCase()
  const collection = DECORATION_COLLECTIONS.find(item => item.id === filters.collection)
  const result = items.filter(item => (!search || `${item.title} ${item.summary}`.toLowerCase().includes(search))
    && (!filters.category || filters.category === 'all' || item.slot === filters.category)
    && (!filters.collection || item.collections?.includes(filters.collection) || (collection?.ids as readonly string[] | undefined)?.includes(item.builtinId || item.id)))
  return filters.sort === 'name' ? [...result].sort((a, b) => a.title.localeCompare(b.title, 'en')) : result
}

export const BUILTIN_DECORATIONS: Decoration[] = [
  { id: 'crystal_crown', slug: 'crystal-crown', title: 'Crystal crown', slot: 'head', summary: 'A golden crown with floating cyan crystals.', priceMinor: 0, currency: 'USD', builtinId: 'crystal_crown' },
  { id: 'wisp', slug: 'wisp', title: 'Wisp', slot: 'companion', summary: 'A little luminous companion that floats beside you.', priceMinor: 0, currency: 'USD', builtinId: 'wisp' },
  { id: 'moth_wings', slug: 'moth-wings', title: 'Moth wings', slot: 'back', summary: 'Violet wings with a softly glowing pattern.', priceMinor: 0, currency: 'USD', builtinId: 'moth_wings' },
  { id: 'fox_tail', slug: 'fox-tail', title: 'Fox tail', slot: 'tail', summary: 'An animated fox tail with a white tip.', priceMinor: 0, currency: 'USD', builtinId: 'fox_tail' },
  { id: 'stardust_aura', slug: 'stardust-aura', title: 'Stardust aura', slot: 'particles', summary: 'A cloud of violet stars that follows your character.', priceMinor: 0, currency: 'USD', builtinId: 'stardust_aura' },
  { id: 'stardust_trail', slug: 'stardust-trail', title: 'Stardust trail', slot: 'particles', summary: 'Leave a fading trail of stars as you move.', priceMinor: 0, currency: 'USD', builtinId: 'stardust_trail' },
]

export function decorationPrice(item: Pick<Decoration, 'priceMinor' | 'currency'>) {
  return item.priceMinor === 0 ? 'Free' : new Intl.NumberFormat('en', { style: 'currency', currency: item.currency }).format(item.priceMinor / 100)
}
