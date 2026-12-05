// Every legal document, in the order the hub lists them. The id is the key into
// the locale files; the path is where it answers. The three that predate the hub
// keep their top-level address, because they are linked from outside this site.
//
// To add a document: an entry here, a page rendering <LegalPage :section="id" />,
// and a `<id>` block per locale with title, intro, updated and sections.
//
// A document or section marked with gate 'decorations' shows only to visitors the
// decorations gate lets in, so the shop's terms open together with the shop.
export const LEGAL_DOCUMENTS = [
  { id: 'terms', path: '/terms', icon: 'i-pixelarticons-hand' },
  { id: 'rules', path: '/legal/rules', icon: 'i-pixelarticons-scale' },
  { id: 'copyright', path: '/legal/copyright', icon: 'i-pixelarticons-letter-c-circle' },
  { id: 'refunds', path: '/legal/refunds', icon: 'i-pixelarticons-euro', gate: 'decorations' },
  { id: 'privacy', path: '/privacy', icon: 'i-pixelarticons-lock' },
  { id: 'cookies', path: '/cookies', icon: 'i-pixelarticons-cake' },
  { id: 'security', path: '/legal/security', icon: 'i-pixelarticons-shield' },
] as const

export type LegalDocument = typeof LEGAL_DOCUMENTS[number]['id']

export const LEGAL_IDS = LEGAL_DOCUMENTS.map(doc => doc.id) as readonly LegalDocument[]

export function legalPath(id: LegalDocument): string {
  return LEGAL_DOCUMENTS.find(doc => doc.id === id)!.path
}
