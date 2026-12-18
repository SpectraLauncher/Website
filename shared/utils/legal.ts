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
  { id: 'terms', path: '/terms', icon: 'i-uil-file-contract' },
  { id: 'rules', path: '/legal/rules', icon: 'i-uil-balance-scale' },
  { id: 'copyright', path: '/legal/copyright', icon: 'i-uil-copyright' },
  { id: 'refunds', path: '/legal/refunds', icon: 'i-uil-euro', gate: 'decorations' },
  { id: 'privacy', path: '/privacy', icon: 'i-uil-lock' },
  { id: 'cookies', path: '/cookies', icon: 'i-uil-pizza-slice' },
  { id: 'security', path: '/legal/security', icon: 'i-uil-shield' },
] as const

export type LegalDocument = typeof LEGAL_DOCUMENTS[number]['id']

export const LEGAL_IDS = LEGAL_DOCUMENTS.map(doc => doc.id) as readonly LegalDocument[]

export function legalPath(id: LegalDocument): string {
  return LEGAL_DOCUMENTS.find(doc => doc.id === id)!.path
}
