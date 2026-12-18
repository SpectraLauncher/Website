import { readFileSync } from 'node:fs'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildPackTree, type PackTreeEntry } from '../../app/utils/packTree'
import { writeZip } from '../../server/utils/zip'

vi.mock('../../server/utils/content-store', () => ({
  readContent: async (key: string) => stored.get(key) ?? null,
  publicContentUrl: (key: string) => `https://files.spectra.test/${key}`,
}))

const stored = new Map<string, Uint8Array>()
const { modpackEntries } = await import('../../server/utils/mrpack')

const g = globalThis as Record<string, unknown>
const visible = vi.fn(async () => true)
const version = vi.fn()
const file = vi.fn()
const exec = vi.fn()
g.defineEventHandler = (handler: unknown) => handler
g.getRouterParam = (_e: unknown, name: string) => ({ slug: 'pack', version: 'v1' })[name]
g.requireCatalogRead = async () => null
g.projectByIdOrSlug = async () => ({ id: 'p1' })
g.visibleProject = visible
g.versionById = version
g.one = file
g.exec = exec
g.readContent = async (key: string) => stored.get(key) ?? null
const route = (await import('../../server/api/catalog/project/[slug]/versions/[version]/files.get')).default as (e: unknown) => Promise<{ entries: PackTreeEntry[] }>

const entry = (path: string, size = 1, source: PackTreeEntry['source'] = 'download'): PackTreeEntry => ({ path, size, source, side: null })

describe('drzewko plikow modpacka', () => {
  it('foldery przed plikami, alfabetycznie, z suma rozmiarow i liczba plikow', () => {
    const tree = buildPackTree([
      entry('mods/sodium.jar', 10),
      entry('options.txt', 1, 'override'),
      entry('config/a/b.toml', 2, 'override'),
      entry('mods/iris.jar', 5),
    ])
    expect(tree.map(n => n.name)).toEqual(['config', 'mods', 'options.txt'])
    expect(tree[1]).toMatchObject({ path: 'mods', size: 15, files: 2 })
    expect(tree[1]!.children.map(n => n.name)).toEqual(['iris.jar', 'sodium.jar'])
    expect(tree[0]!.children[0]).toMatchObject({ name: 'a', path: 'config/a', files: 1 })
    expect(tree[2]!.entry?.source).toBe('override')
  })

  it('czyta pobierane pliki z indeksu i nadpisania z archiwum', () => {
    expect(modpackEntries(readFileSync('test/fixtures/sample-pack.mrpack'))).toEqual([
      { path: 'mods/sodium.jar', size: 1234, source: 'download', side: null },
      expect.objectContaining({ path: expect.stringContaining('.jar'), source: 'download' }),
      expect.objectContaining({ path: 'config/example.toml', source: 'override', side: null }),
    ])
  })

  it('zna strone klienta i serwera, pomija foldery i sciezki wychodzace poza instancje', () => {
    const pack = writeZip([
      { name: 'modrinth.index.json', data: Buffer.from(JSON.stringify({ files: [{ path: '../evil.jar', fileSize: 1 }] })) },
      { name: 'client-overrides/shaderpacks/a.zip', data: Buffer.from('x') },
      { name: 'server-overrides/server.properties', data: Buffer.from('y') },
      { name: 'overrides/config/', data: Buffer.alloc(0) },
    ])
    expect(modpackEntries(pack)).toEqual([
      { path: 'shaderpacks/a.zip', size: 1, source: 'override', side: 'client' },
      { path: 'server.properties', size: 1, source: 'override', side: 'server' },
    ])
  })

  it('zwykle archiwum to nie modpack', () => {
    expect(modpackEntries(writeZip([{ name: 'a.txt', data: Buffer.from('a') }]))).toBeNull()
    expect(modpackEntries(Buffer.from('not a zip'))).toBeNull()
  })
})

describe('GET .../versions/{version}/files', () => {
  beforeEach(() => {
    visible.mockReset().mockResolvedValue(true)
    version.mockReset().mockResolvedValue({ id: 'v1', project_id: 'p1' })
    file.mockReset()
    exec.mockReset()
    stored.set('k1', readFileSync('test/fixtures/sample-pack.mrpack'))
  })

  it('ukryty projekt, wersja czekajaca na przeglad albo z innego projektu to 404', async () => {
    visible.mockResolvedValue(false)
    await expect(route({})).rejects.toMatchObject({ statusCode: 404 })
    visible.mockResolvedValue(true)
    version.mockResolvedValue(undefined)
    await expect(route({})).rejects.toMatchObject({ statusCode: 404 })
    version.mockResolvedValue({ id: 'v1', project_id: 'other' })
    await expect(route({})).rejects.toMatchObject({ statusCode: 404 })
    expect(file).not.toHaveBeenCalled()
  })

  it('czyta archiwum raz i zapamietuje wynik', async () => {
    file.mockResolvedValue({ id: 'f1', object_key: 'k1', pack_tree: null })
    const { entries } = await route({})
    expect(entries.map(e => e.path)).toContain('config/example.toml')
    expect(exec).toHaveBeenCalledWith(expect.stringContaining('pack_tree'), ['f1', JSON.stringify(entries)])

    exec.mockReset()
    file.mockResolvedValue({ id: 'f1', object_key: 'missing', pack_tree: entries })
    expect((await route({})).entries).toEqual(entries)
    expect(exec).not.toHaveBeenCalled()
  })

  it('wersja bez pliku .mrpack nie ma zawartosci', async () => {
    file.mockResolvedValue(undefined)
    await expect(route({})).resolves.toEqual({ entries: [] })
  })
})
