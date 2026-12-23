import { createServer, type Server } from 'node:net'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { ask, isPublicAddress, pingServer, readAnswer, readStatus } from '../../server/utils/server-ping'
import { CATEGORIES, categoriesFor } from '../../shared/utils/catalog-types'
import { checklistItems, checklistState, isReadyToSubmit } from '../../shared/utils/project-checklist'
import { SERVER_LANGUAGES, SERVER_REGIONS, cleanServer, parseServerAddress, serverProblem } from '../../shared/utils/server-project'
import { DEFAULT_FILTERS, FILTER_PARAMS, filterSections, searchFilters } from '../../app/utils/catalogFilters'
import { sortedLanguages } from '../../app/utils/languageName'
import { serverBody, serverDraft } from '../../app/utils/serverDraft'

const locales = ['en', 'pl'].map(loc => JSON.parse(readFileSync(`i18n/locales/${loc}.json`, 'utf8')))

describe('server address', () => {
  it('takes what a game can open', () => {
    expect(parseServerAddress('Play.Example.com')).toEqual({ host: 'play.example.com', port: null })
    expect(parseServerAddress(' play.example.com:25570 ')).toEqual({ host: 'play.example.com', port: 25570 })
    expect(parseServerAddress('1.2.3.4:25565')).toEqual({ host: '1.2.3.4', port: 25565 })
    expect(parseServerAddress('[2606:4700::1111]:25565')).toEqual({ host: '2606:4700::1111', port: 25565 })
  })

  it('refuses the rest', () => {
    for (const value of ['', 'localhost', 'http://example.com', 'a b.com', 'example.com:0', 'example.com:70000', 'x@example.com', '-a.com', 'example.com/x', null, 5]) {
      expect(parseServerAddress(value), String(value)).toBeNull()
    }
  })
})

describe('server details', () => {
  it('keeps only what it knows', () => {
    expect(cleanServer({ address: 'Play.Example.com', region: 'europe', languages: ['pl', 'xx', 'en'], recommended: '1.21.4', evil: 1 }))
      .toEqual({ address: 'play.example.com', bedrock: null, region: 'europe', languages: ['en', 'pl'], recommended: '1.21.4', packVersion: null })
    expect(cleanServer({ address: 'nope' })).toBe('address')
    expect(cleanServer({ address: 'a.com', bedrock: '://' })).toBe('bedrock')
    expect(cleanServer({ address: 'a.com', region: 'mars' })).toBe('region')
  })

  it('lets the modpack decide the version', () => {
    expect(cleanServer({ address: 'a.com', recommended: '1.20', packVersion: 'v1' })).toMatchObject({ recommended: null, packVersion: 'v1' })
  })

  it('goes to review without a licence or a file, but not without an address, a region and a version', () => {
    const base = { type: 'server', summary: 'A quiet survival server.', description: 'x'.repeat(90), categories: ['smp'] }
    const server = { address: 'a.com', region: 'europe', recommended: '1.21' }
    expect(isReadyToSubmit({ ...base, meta: { server } })).toBe(true)
    expect(isReadyToSubmit(base)).toBe(false)
    expect(serverProblem({ ...server, region: null } as never)).toBe('region')
    expect(serverProblem({ ...server, recommended: null } as never)).toBe('recommended')
    expect(serverProblem({ address: 'a.com', region: 'europe', packVersion: 'v1' })).toBeNull()
    expect(checklistItems('server')).not.toContain('license')
    expect(checklistItems('mod')).not.toContain('server')
    expect(checklistState({}).server).toBe(true)
  })
})

describe('server filters', () => {
  it('offers the headings Modrinth has, in its order, with servers that are up picked', () => {
    expect(filterSections('server').map(section => section.key)).toEqual([
      'kind', 'category-features', 'category-gameplay', 'category-meta', 'category-community',
      'gameVersions', 'region', 'languages', 'status', 'disclosures',
    ])
    expect(DEFAULT_FILTERS.server).toEqual({ st: ['online'] })
  })

  it('sends every one of them to the search', () => {
    for (const section of filterSections('server')) {
      for (const key of [section.include, section.exclude]) if (key) expect(FILTER_PARAMS[key], key).toBeTruthy()
    }
    expect(searchFilters({ r: ['pvp', 'smp'], sr: ['europe'], nsr: ['asia'], sk: ['modpack'], st: ['online'], lang: ['pl'] })).toEqual({
      anyCategories: 'pvp,smp', regions: 'europe', notRegions: 'asia', serverKinds: 'modpack', serverStatus: 'online', languages: 'pl',
    })
  })

  it('has a name for every category and region in every locale', () => {
    expect(categoriesFor('server')).toEqual(CATEGORIES.server)
    for (const dict of locales) {
      for (const category of CATEGORIES.server) expect(dict.catalog.categoryNames[category], category).toBeTruthy()
      for (const region of SERVER_REGIONS) expect(dict.catalog.server.regions[region], region).toBeTruthy()
    }
  })

  it('puts English and the language of the reader first', () => {
    expect(sortedLanguages(SERVER_LANGUAGES, 'pl').slice(0, 2)).toEqual(['en', 'pl'])
    expect(sortedLanguages(SERVER_LANGUAGES, 'en')).toHaveLength(SERVER_LANGUAGES.length)
  })
})

describe('where a ping may go', () => {
  it('only to public addresses', () => {
    for (const ip of ['1.1.1.1', '2606:4700::1111']) expect(isPublicAddress(ip), ip).toBe(true)
    for (const ip of ['127.0.0.1', '10.0.0.1', '172.20.0.3', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255',
      '::1', '::', '::ffff:127.0.0.1', '64:ff9b::7f00:1', 'fd00::1', 'fe80::1', '2002:7f00:1::', '2001:db8::1', 'example.com']) {
      expect(isPublicAddress(ip), ip).toBe(false)
    }
  })

  it('never to the machine itself or a system port', async () => {
    await expect(pingServer('127.0.0.1:25565')).rejects.toThrow('not a public address')
    await expect(pingServer('169.254.169.254:8080')).rejects.toThrow('not a public address')
    await expect(pingServer('1.1.1.1:80')).rejects.toThrow('port not allowed')
  })
})

describe('server list ping', () => {
  let server: Server | undefined
  afterEach(() => server?.close())

  const listen = (answer: (write: (data: Buffer) => void) => void) => new Promise<number>((resolve) => {
    server = createServer((socket) => {
      socket.on('error', () => {})
      socket.once('data', () => answer(data => socket.write(data)))
    }).listen(0, '127.0.0.1', () => resolve((server!.address() as { port: number }).port))
  })
  const varint = (value: number) => {
    const bytes: number[] = []
    for (; value > 127; value >>>= 7) bytes.push((value & 127) | 128)
    return Buffer.from([...bytes, value])
  }
  const status = (json: string) => {
    const text = Buffer.from(json)
    const body = Buffer.concat([varint(0), varint(text.length), text])
    return Buffer.concat([varint(body.length), body])
  }
  const ANSWER = JSON.stringify({
    version: { name: 'Paper 1.21.4', protocol: 769 }, players: { online: 12, max: 100 },
    description: { text: '§aWelcome ', extra: [{ text: 'home' }, '\n§lline two'] }, favicon: `data:image/png;base64,${'A'.repeat(9000)}`,
  })

  it('reads players, version and the message, however the bytes arrive', async () => {
    const data = status(ANSWER)
    const port = await listen((write) => {
      write(data.subarray(0, 2))
      setTimeout(() => write(data.subarray(2, 500)), 20)
      setTimeout(() => write(data.subarray(500)), 40)
    })
    expect(await ask('127.0.0.1', port, 'play.example.com')).toEqual({ players: 12, max: 100, version: 'Paper 1.21.4', motd: 'Welcome home line two' })
  })

  it('gives up on nonsense and on answers without an end', async () => {
    const port = await listen(write => write(status('not json')))
    await expect(ask('127.0.0.1', port, 'a.com')).rejects.toThrow()
    expect(() => readStatus(varint(5_000_000))).toThrow('answer too long')
    expect(() => readStatus(Buffer.alloc(8, 0xFF))).toThrow('bad answer')
    expect(readStatus(Buffer.alloc(0))).toBeNull()
  })

  it('does not believe numbers a server made up', () => {
    expect(readAnswer('{"players":{"online":-5,"max":1e99},"version":{"name":"x\\u0000y"}}'))
      .toEqual({ players: 0, max: 1_000_000, version: 'x y', motd: '' })
  })
})

describe('the page of a server', () => {
  const read = (path: string) => readFileSync(path, 'utf8')

  it('names a publisher, not a creator or an owner, and has no file scan', () => {
    const sidebar = read('app/components/project/Sidebar.vue')
    expect(sidebar).toContain("project.type === 'server' ? 'catalog.publisher' : 'catalog.creators'")
    expect(sidebar).toContain(`v-if="project.type !== 'server' || owner.kind === 'organization'"`)
    expect(sidebar).toContain(':files="hasVersions(project.type)"')
    expect(read('app/components/project/Insights.vue')).toMatch(/v-if="files"[^>]*>\s*<h2[^>]*>ModGrade/)
  })

  it('keeps both ways to join in the form but sends only the chosen one', () => {
    const draft = serverDraft({ address: 'a.com', region: 'europe', packVersion: 'pack-1' }, ['1.21.4'])
    expect(draft.modded).toBe(true)
    draft.recommended = '1.21.4'
    expect(serverBody(draft)).toMatchObject({ packVersion: 'pack-1', recommended: null, gameVersions: ['1.21.4'] })
    draft.modded = false
    expect(serverBody(draft)).toMatchObject({ packVersion: null, recommended: '1.21.4' })
    expect(serverBody(draft)).not.toHaveProperty('modded')
    expect(serverProblem(serverBody(serverDraft()) as never)).toBe('address')
  })
})
