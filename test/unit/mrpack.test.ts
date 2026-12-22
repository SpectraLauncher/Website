import { readFileSync } from 'node:fs'

import { beforeAll, describe, expect, it, vi } from 'vitest'

import { externalRef } from '../../server/utils/dependencies'
import { readArchiveInfo } from '../../server/utils/mod-manifest'
import { mrpackProblems, MRPACK_DOWNLOAD_HOSTS, readModpackFile, serverPackDependencies } from '../../server/utils/mrpack'
import { writeZip } from '../../server/utils/zip'

const stored = new Map<string, Uint8Array>()
vi.mock('../../server/utils/content-store', () => ({
  readContent: async (key: string) => stored.get(key) ?? null,
  publicContentUrl: (key: string) => `https://files.spectra.test/${key}`,
}))

const pack = readArchiveInfo(readFileSync('test/fixtures/sample-pack.mrpack'))

describe('czytanie mrpacka', () => {
  it('rozpoznaje modpack, a nie zwykle archiwum', () => {
    expect(pack.kind).toBe('modpack')
    expect(pack.name).toBe('Spectra Test Pack')
    expect(pack.version).toBe('1.2.0')
  })

  it('wyprowadza loader z klucza zaleznosci', () => {
    expect(pack.loaders).toEqual(['fabric'])
    expect(pack.gameVersionRange).toBe('1.20.1')
  })

  it('zbiera liste plikow z hashami', () => {
    expect(pack.packFiles).toHaveLength(2)
    expect(pack.packFiles[0]!.path).toBe('mods/sodium.jar')
    expect(pack.packFiles[0]!.hashes.sha512).toHaveLength(128)
    expect(pack.packFiles[0]!.size).toBe(1234)
  })
})

describe('externalRef', () => {
  // Adres CDN Modrintha niesie identyfikator projektu i wersji, wiec zaleznosc
  // wskazuje na konkretny projekt, a nie na goly link do pliku.
  it('wyciaga identyfikatory z adresu cdn', () => {
    const ref = externalRef(pack.packFiles[0]!)
    expect(ref.source).toBe('modrinth')
    expect(ref.projectId).toBe('AANobbMI')
    expect(ref.versionId).toBe('vvvvvvvv')
  })

  it('obcy adres zostaje samym linkiem', () => {
    const ref = externalRef(pack.packFiles[1]!)
    expect(ref.source).toBeUndefined()
    expect(ref.downloads).toEqual(['https://example.com/local-only.jar'])
    expect(ref.sha512).toHaveLength(128)
  })
})

const good = () => ({
  path: 'mods/sodium.jar',
  hashes: { sha1: 'a'.repeat(40), sha512: 'b'.repeat(128) },
  downloads: ['https://cdn.modrinth.com/data/AANobbMI/versions/vvvvvvvv/sodium.jar'],
  fileSize: 1234,
  env: { client: 'required', server: 'unsupported' },
})
const index = (files: unknown[], extra: Record<string, unknown> = {}) =>
  ({ formatVersion: 1, game: 'minecraft', dependencies: { minecraft: '1.20.1' }, files, ...extra })
const problemsWith = (patch: Record<string, unknown>) => mrpackProblems(index([{ ...good(), ...patch }]), false)

describe('zasady indeksu mrpack, jak w Modrinth', () => {
  it('poprawny indeks przechodzi', () => {
    expect(mrpackProblems(index([good()]), false)).toEqual([])
  })

  it('wymaga obu hashy', () => {
    expect(problemsWith({ hashes: { sha512: 'b'.repeat(128) } })).toEqual(['mods/sodium.jar: needs a sha1 hash'])
    expect(problemsWith({ hashes: { sha1: 'a'.repeat(40), sha512: 'short' } })).toEqual(['mods/sodium.jar: needs a sha512 hash'])
  })

  it('pobiera tylko z dozwolonych hostow i tylko po https', () => {
    expect(problemsWith({ downloads: ['https://example.com/x.jar'] }))
      .toEqual(['mods/sodium.jar: downloads from example.com, which packs may not use'])
    for (const url of [
      'http://cdn.modrinth.com/x.jar',
      'https://cdn.modrinth.com:8443/x.jar',
      'https://user:pass@cdn.modrinth.com/x.jar',
      'https://CDN.modrinth.com/x.jar',
      'https://cdn.modrinth.com/a/../x.jar',
      'not a url',
    ]) {
      expect(problemsWith({ downloads: [url] }), url).toEqual([`mods/sodium.jar: ${url} is not a plain https address`])
    }
    expect(problemsWith({ downloads: ['https://cdn.modrinth.com.evil.example/x.jar'] })[0]).toContain('which packs may not use')
    expect(problemsWith({ downloads: [] })).toEqual(['mods/sodium.jar: needs at least one download address'])
    expect(MRPACK_DOWNLOAD_HOSTS).toEqual(['cdn.modrinth.com', 'github.com', 'raw.githubusercontent.com', 'gitlab.com'])
  })

  it('nie pozwala zapisac pliku poza folderem instancji', () => {
    for (const path of ['../evil.jar', 'mods/../../evil.jar', '/etc/passwd', 'C:/Windows/evil.dll', 'mods\\evil.jar', 'mods//x.jar', './x.jar', '']) {
      expect(problemsWith({ path })[0], path).toMatch(/the path must stay inside the instance folder$/)
    }
    expect(mrpackProblems(index([good(), good()]), false)).toEqual(['mods/sodium.jar: listed twice'])
  })

  it('sprawdza gre, format, rozmiar i strony srodowiska', () => {
    expect(mrpackProblems(index([good()], { game: 'terraria', formatVersion: 2 }), false))
      .toEqual(['formatVersion must be 1', 'game must be "minecraft"'])
    expect(problemsWith({ fileSize: -1 })).toEqual(['mods/sodium.jar: fileSize must be a whole number of bytes'])
    expect(problemsWith({ env: { client: 'sometimes' } })).toEqual(['mods/sodium.jar: env sides must be required, optional or unsupported'])
    expect(mrpackProblems(index([]), false)).toEqual(['the pack has no files and no overrides'])
    expect(mrpackProblems(index([]), true)).toEqual([])
  })

  it('przykladowy mrpack z fixtures ma plik z obcego hosta i nie przeszedlby', () => {
    expect(pack.packFiles[1]!.downloads).toEqual(['https://example.com/local-only.jar'])
  })
})

describe('lista plikow modpacka pochodzi z samego pliku', () => {
  beforeAll(() => {
    vi.stubGlobal('createError', (input: { statusCode: number, statusMessage: string }) =>
      Object.assign(new Error(input.statusMessage), input))
  })
  const pack = (value: unknown, extra: Array<{ name: string, data: Uint8Array }> = []) =>
    writeZip([{ name: 'modrinth.index.json', data: Buffer.from(JSON.stringify(value)) }, ...extra])

  it('accepts a separate ZIP and reads dependencies from a server modpack', () => {
    const files = [{ name: 'config/server.properties', data: Buffer.from('motd=Test') }]
    expect(serverPackDependencies(writeZip(files), 'server.zip')).toEqual([])
    expect(serverPackDependencies(pack(index([good()])), 'server.mrpack')).toMatchObject([{ path: good().path, hashes: good().hashes }])
    expect(() => serverPackDependencies(writeZip(files), 'server.mrpack')).toThrow('Modrinth index')
    expect(() => serverPackDependencies(writeZip([]), 'empty.zip')).toThrow('empty')
  })

  it('czyta pliki z indeksu i dopuszcza nasz wlasny magazyn', async () => {
    stored.set('ok', pack(index([good(), { ...good(), path: 'mods/own.jar', downloads: ['https://files.spectra.test/catalog/own.jar'] }])))
    expect((await readModpackFile('ok'))!.map(file => file.path)).toEqual(['mods/sodium.jar', 'mods/own.jar'])
  })

  it('odrzuca indeks z problemem, z trescia dla autora', async () => {
    stored.set('bad', pack(index([{ ...good(), downloads: ['https://example.com/x.jar'] }])))
    await expect(readModpackFile('bad')).rejects.toMatchObject({
      statusCode: 400, statusMessage: 'modpack index: mods/sodium.jar: downloads from example.com, which packs may not use',
    })
  })

  it('zwykly jar nie jest modpackiem', async () => {
    stored.set('jar', writeZip([{ name: 'fabric.mod.json', data: Buffer.from('{}') }]))
    expect(await readModpackFile('jar')).toBeNull()
  })

  it('trasy nie przyjmuja listy plikow od klienta', () => {
    const catalog = readFileSync('server/utils/catalog.ts', 'utf8')
    expect(catalog).not.toContain('packFiles')
    for (const route of ['server/utils/publish-version.ts', 'server/api/admin/catalog/versions/[id]/files.post.ts']) {
      const source = readFileSync(route, 'utf8')
      expect(source, route).toMatch(/packFiles = .*await readModpackFile\(/)
      expect(source, route).toMatch(/replaceDependencies\(version\.id, packFiles(?:, client)?\)/)
      expect(source, route).not.toContain('body.packFiles')
    }
  })
})
