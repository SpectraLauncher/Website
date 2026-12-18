import { readFileSync } from 'node:fs'

import { beforeEach, describe, expect, it } from 'vitest'

import { postPreviewKey, readPostPreview, writePostPreview } from '../../app/utils/postPreview'

const store = new Map<string, string>()
globalThis.localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value) },
} as Storage

const read = (file: string) => readFileSync(file, 'utf8')
const draft = { title: 'Hello', summary: 'Short', cover: null, body: { type: 'doc', content: [] } }

describe('podglad wpisu', () => {
  beforeEach(() => store.clear())

  it('szkic z edytora wraca w karcie podgladu, osobno dla kazdego wpisu', () => {
    writePostPreview('a', draft)
    expect(readPostPreview('a')).toEqual(draft)
    expect(readPostPreview('b')).toBeNull()
  })

  it('zepsuty albo obcy wpis w localStorage nie wywraca strony', () => {
    store.set(postPreviewKey('a'), '{not json')
    expect(readPostPreview('a')).toBeNull()
    store.set(postPreviewKey('a'), JSON.stringify({ title: 1 }))
    expect(readPostPreview('a')).toBeNull()
  })

  it('strona podgladu jest tylko dla admina, a dane czyta z endpointu admina', () => {
    const page = read('app/pages/admin/preview/[id].vue')
    expect(page).toMatch(/middleware: 'admin'/)
    expect(page).toContain('/api/admin/posts/')
    expect(read('server/api/admin/posts/[id].get.ts')).toMatch(/requireAdmin\(event\)/)
  })

  it('podglad i opublikowany wpis rysuje ten sam komponent i ten sam renderer', () => {
    expect(read('app/pages/admin/preview/[id].vue')).toMatch(/<NewsArticle[\s\S]*renderPostDoc|renderPostDoc[\s\S]*<NewsArticle/)
    expect(read('app/pages/news/[slug].vue')).toContain('<NewsArticle')
    expect(read('server/utils/posts.ts')).toContain('renderPostDoc(row.body)')
  })

  it('edytor tresci ma prawdziwa wysokosc, nie klase skladana w locie', () => {
    const editor = read('app/components/ui/RichEditor.vue')
    expect(editor).not.toMatch(/min-h-\[\$\{/)
    expect(editor).toMatch(/style: `min-height: \$\{/)
  })
})
