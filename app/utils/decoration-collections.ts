import { filterDecorations, type CatalogBundle, type Decoration } from '../../shared/utils/decorations'

export type CollectionTone = 'green' | 'violet' | 'cyan' | 'amber' | 'rose'
export interface DecorationCollection {
  bundle: CatalogBundle
  items: Decoration[]
  artwork: Decoration[]
  tone: CollectionTone
}

const collectionTones = new Map<string, CollectionTone>([
  ['christmas', 'green'], ['arcana', 'violet'], ['crystal-and-glow', 'cyan'], ['stardust', 'violet'], ['wild-side', 'amber'],
])
const tones: CollectionTone[] = ['green', 'violet', 'cyan', 'amber', 'rose']

export function decorationCollections(items: Decoration[], bundles: CatalogBundle[]): DecorationCollection[] {
  return bundles.flatMap((bundle, index) => {
    const available = filterDecorations(items, { bundle })
    if (!available.length) return []
    const lead = available.find(item => item.slot === 'back') ?? available[0]!
    const support = available.find(item => item.id !== lead.id)
    return [{ bundle, items: available, artwork: support ? [lead, support] : [lead], tone: collectionTones.get(bundle.slug) ?? tones[index % tones.length]! }]
  })
}

export const COLLECTION_TINT: Record<CollectionTone, string> = { green: '#9fdcb8', violet: '#9b84ff', cyan: '#4dd2ff', amber: '#f0c674', rose: '#f3a1ad' }
export const DECORATION_TAG_TONE = { new: 'accent', popular: 'warm', seasonal: 'free', limited: 'rose' } as const

export function relatedDecorations(item: Decoration, items: Decoration[], limit = 12) {
  const others = items.filter(entry => entry.id !== item.id)
  const shared = (entry: Decoration) => entry.tags?.filter(tag => item.tags?.includes(tag)).length ?? 0
  return {
    sameSlot: others.filter(entry => entry.slot === item.slot).slice(0, limit),
    more: others.filter(entry => entry.slot !== item.slot).sort((a, b) => shared(b) - shared(a)).slice(0, limit),
  }
}
