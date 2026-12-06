import type { DecorationPlayer } from './decoration-player'
import type { CapeDesign } from './cape-design'

export const DECORATION_SLOTS = ['head', 'hat', 'ears', 'face', 'headpet', 'back', 'arms', 'shoes', 'tail', 'companion', 'particles', 'aura', 'cloak', 'cape', 'pet'] as const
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
  tags?: DecorationTag[]
  assetUrl?: string
  assetFiles?: string[]
  /** Color channels of an uploaded model, from its channels.json. */
  channels?: { label: string, default: string }[]
  allowOutline?: boolean
  cape?: CapeDesign
  /** The side of the player an uploaded companion or arm decoration was made for. */
  side?: 'left' | 'right'
  variants?: { id: string, label: string, hide?: string[] }[]
  version?: string
  status?: string
  previewPlayer?: DecorationPlayer
}

export const DECORATION_CATEGORIES = [
  { id: 'all', label: 'All decorations', icon: 'i-pixelarticons-layout' },
  { id: 'head', label: 'Headwear', icon: 'i-pixelarticons-crown' },
  { id: 'hat', label: 'Hats', icon: 'i-pixelarticons-crown' },
  { id: 'ears', label: 'Ears & horns', icon: 'i-pixelarticons-heart' },
  { id: 'face', label: 'Face', icon: 'i-pixelarticons-user' },
  { id: 'headpet', label: 'Head pets', icon: 'i-pixelarticons-heart' },
  { id: 'back', label: 'Wings & back', icon: 'i-pixelarticons-cloud' },
  { id: 'arms', label: 'Arms', icon: 'i-pixelarticons-zap' },
  { id: 'shoes', label: 'Footwear', icon: 'i-pixelarticons-zap' },
  { id: 'tail', label: 'Tails', icon: 'i-pixelarticons-zap' },
  { id: 'companion', label: 'Companions', icon: 'i-pixelarticons-heart' },
  { id: 'particles', label: 'Particles', icon: 'i-pixelarticons-sparkles' },
  { id: 'aura', label: 'Auras', icon: 'i-pixelarticons-sparkles' },
  { id: 'cape', label: 'Cape overlays', icon: 'i-pixelarticons-fire' },
  { id: 'cloak', label: 'Capes', icon: 'i-pixelarticons-image' },
  { id: 'pet', label: 'Pets', icon: 'i-pixelarticons-heart' },
] as const

/** Marks an administrator puts on a decoration, shown on its card and as a shelf of their own. */
export const DECORATION_TAGS = [
  { id: 'new', label: 'New', shelf: 'New arrivals' },
  { id: 'popular', label: 'Popular', shelf: 'Popular right now' },
  { id: 'seasonal', label: 'Seasonal', shelf: 'In season' },
  { id: 'limited', label: 'Limited time', shelf: 'Limited time' },
] as const
export type DecorationTag = typeof DECORATION_TAGS[number]['id']

export function decorationTags(value: unknown): DecorationTag[] {
  return Array.isArray(value) ? DECORATION_TAGS.map(tag => tag.id).filter(id => value.includes(id)) : []
}

/** The studio render of a decoration, or '' when it has no uploaded bundle. */
export function decorationRenderUrl(item: Pick<Decoration, 'assetUrl'>, size: 256 | 512 | 768 = 512, alternate = false) {
  const hash = item.assetUrl?.match(/^\/api\/catalog\/decorations\/files\/([a-f0-9]{128})\/bundle\.spectra-cosmetic$/)?.[1]
  return hash ? `/api/catalog/decorations/renders/${hash}/${alternate ? 'alternate' : 'primary'}.png?v=5&size=${size}` : ''
}

/** Every decoration of a set worn together. `v` changes with the set's items, so an edited set loads a fresh picture. */
export function bundleRenderUrl(bundle: Pick<CatalogBundle, 'id' | 'items'>, size: 256 | 512 | 768 = 512, alternate = false) {
  const v = [...bundle.items.join()].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) | 0, 0) >>> 0
  return `/api/catalog/decorations/sets/${encodeURIComponent(bundle.id)}/${alternate ? 'alternate' : 'primary'}.png?v=${v.toString(36)}&size=${size}`
}

/** A set of decorations an administrator put together; `items` are project ids, in order. */
export interface CatalogBundle {
  id: string
  slug: string
  title: string
  summary: string
  items: string[]
  /** Euro cents, VAT included; 0 or missing is free. */
  priceMinor?: number
}

export function filterDecorations(items: Decoration[], filters: { q?: string, category?: string, tag?: string, bundle?: CatalogBundle, sort?: string }) {
  const search = (filters.q || '').trim().toLowerCase()
  const order = (item: Decoration) => filters.bundle!.items.indexOf(item.projectId ?? '')
  const result = items.filter(item => (!search || `${item.title} ${item.summary}`.toLowerCase().includes(search))
    && (!filters.category || filters.category === 'all' || item.slot === filters.category)
    && (!filters.tag || (item.tags as readonly string[] | undefined)?.includes(filters.tag))
    && (!filters.bundle || order(item) >= 0))
  if (filters.sort === 'name') return result.sort((a, b) => a.title.localeCompare(b.title, 'en'))
  return filters.bundle ? result.sort((a, b) => order(a) - order(b)) : result
}

export const BUILTIN_DECORATIONS: Decoration[] = [
  { id: 'crystal_crown', slug: 'crystal-crown', title: 'Crystal crown', slot: 'head', summary: 'A golden crown with floating cyan crystals.', priceMinor: 0, currency: 'EUR', builtinId: 'crystal_crown' },
  { id: 'wisp', slug: 'wisp', title: 'Wisp', slot: 'companion', summary: 'A little luminous companion that floats beside you.', priceMinor: 0, currency: 'EUR', builtinId: 'wisp' },
  { id: 'moth_wings', slug: 'moth-wings', title: 'Moth wings', slot: 'back', summary: 'Violet wings with a softly glowing pattern.', priceMinor: 0, currency: 'EUR', builtinId: 'moth_wings' },
  { id: 'fox_tail', slug: 'fox-tail', title: 'Fox tail', slot: 'tail', summary: 'An animated fox tail with a white tip.', priceMinor: 0, currency: 'EUR', builtinId: 'fox_tail' },
  { id: 'stardust_aura', slug: 'stardust-aura', title: 'Stardust aura', slot: 'particles', summary: 'A cloud of violet stars that follows your character.', priceMinor: 0, currency: 'EUR', builtinId: 'stardust_aura' },
  { id: 'stardust_trail', slug: 'stardust-trail', title: 'Stardust trail', slot: 'particles', summary: 'Leave a fading trail of stars as you move.', priceMinor: 0, currency: 'EUR', builtinId: 'stardust_trail' },
]

/** Highest price an administrator can set, in euro cents. */
export const DECORATION_PRICE_MAX = 100_00

/** A stored price in euro cents; anything that is not a whole number in range counts as free. */
export function decorationPriceMinor(value: unknown): number {
  return Number.isInteger(value) && Number(value) > 0 && Number(value) <= DECORATION_PRICE_MAX ? Number(value) : 0
}

/** Free decorations are for everyone; paid ones only for accounts that bought them. */
export function decorationWearable(item: Pick<Decoration, 'id' | 'priceMinor'>, owned: readonly string[]) {
  return !item.priceMinor || owned.includes(item.id)
}

/** The published decorations of a wear list that an account may wear. */
export function wearableIds(wear: readonly string[], items: Pick<Decoration, 'id' | 'priceMinor'>[], owned: readonly string[]) {
  return wear.filter((id) => {
    const item = items.find(entry => entry.id === id)
    return Boolean(item && decorationWearable(item, owned))
  })
}

export function decorationPrice(item: Pick<Decoration, 'priceMinor' | 'currency'>) {
  return item.priceMinor === 0 ? 'Free' : new Intl.NumberFormat('en', { style: 'currency', currency: item.currency }).format(item.priceMinor / 100)
}
