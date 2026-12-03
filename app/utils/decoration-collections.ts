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
