import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { fixture, hasFixtures } from '../fixtures'

import { globalFindingKey, isMalicious, judge, scanArchive, worstSeverity } from '../../server/utils/file-scan'
import { MODGRADE_MALWARE } from '../../server/utils/modgrade-feed'
import { writeZip } from '../../server/utils/zip'

const scan = (name: string) => scanArchive(fixture(name))

const codes = (name: string) => scan(name).findings.map(f => f.code)

// Published builds by other people, so they are not in the repository; see
// test/fixtures/README.md. This is the half of the suite a fresh clone cannot
// run, and it is the half that matters most: a scanner that flags clean mods is
// worse than no scanner, because a moderator stops believing it within a week.
const CLEAN = [
  'Jade-1.20.1-Forge-11.13.3.jar',
  'Jade-1.21.1-NeoForge-15.10.6.jar',
  'Jade-mc26.1-Fabric-26.1.9.jar',
  'veinminer-paper-2.12.1.jar',
  'worldedit-bukkit-7.4.5.jar',
  'TAB v6.1.2.jar',
  'Better-Leaves-9.5.zip',
  'ComplementaryReimagined_r5.9.zip',
]

describe('nie krzyczy na porzadne pliki', () => {
  it('wygenerowany mod przechodzi jako czysty', () => {
    const result = scan('sample-fabric-mod.jar')
    expect(result.verdict, JSON.stringify(result.findings)).toBe('clean')
  })

  describe.skipIf(!hasFixtures(...CLEAN))('prawdziwe buildy', () => {
    it.each(CLEAN)('%s przechodzi jako czysty', (name) => {
      const result = scan(name)
      expect(result.verdict, JSON.stringify(result.findings)).toBe('clean')
    })

    it('naprawde czyta zawartosc, a nie tylko liste nazw', () => {
      expect(scan('Jade-1.20.1-Forge-11.13.3.jar').scanned).toBeGreaterThan(0)
    })
  })
})

describe('lapie to, po co powstal', () => {
  it('plik wykonywalny w jarze', () => {
    expect(codes('scan-executable.jar')).toContain('executable_entry')
    expect(scan('scan-executable.jar').verdict).toBe('flagged')
  })

  // Renaming is the cheapest trick, so the name alone is not enough.
  it('plik wykonywalny podszywajacy sie pod obrazek', () => {
    expect(codes('scan-disguised.jar')).toContain('disguised_executable')
  })

  it('adres hostingu dowolnych bajtow w kodzie', () => {
    const result = scan('scan-beacon.jar')
    expect(result.findings.map(f => f.code)).toContain('suspicious_host')
    expect(result.findings.find(f => f.code === 'suspicious_host')!.detail)
      .toContain('pastebin.com')
  })

  it('adres w zasobie, a nie w kodzie, to rada dla gracza', () => {
    const result = scanArchive(writeZip([
      { name: 'fabric.mod.json', data: Buffer.from('{"schemaVersion":1,"id":"x","version":"1"}') },
      { name: 'lang/fr/strings.json', data: Buffer.from('{"help":"collez le log sur pastebin.com"}') },
    ]))
    expect(result.findings.map(f => f.code)).not.toContain('suspicious_host')
  })

  it('zip bomba nie przechodzi jako czysta', () => {
    expect(scan('zip-bomb.zip').verdict).not.toBe('clean')
  })
})

describe('werdykt', () => {
  it('nieczytelne archiwum nie jest ani czyste, ani oskarzone', () => {
    const result = scanArchive(Buffer.from('to nie jest zip'))
    expect(result.verdict).toBe('unreadable')
    expect(result.findings[0]!.severity).toBe('medium')
  })

  it('najciezsze znalezisko wygrywa', () => {
    expect(worstSeverity([
      { code: 'a', severity: 'low', detail: '' },
      { code: 'b', severity: 'high', detail: '' },
      { code: 'c', severity: 'medium', detail: '' },
    ])).toBe('high')

    expect(worstSeverity([])).toBeNull()
  })

  // A hundred copies of one line buries the other findings.
  it('nie powtarza tego samego znaleziska', () => {
    const result = scan('scan-executable.jar')
    const keys = result.findings.map(f => `${f.code}:${f.detail}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('zaglada do archiwow w srodku', () => {
  const file = (name: string, data: string | Uint8Array) =>
    ({ name, data: typeof data === 'string' ? Buffer.from(data) : data })
  const fabric = file('fabric.mod.json', '{"schemaVersion":1,"id":"host","version":"1.0.0"}')
  const classWith = (text: string) => Buffer.concat([Buffer.from([0xCA, 0xFE, 0xBA, 0xBE, 0, 0, 0, 65]), Buffer.from(text)])

  it('czysty jar-in-jar zostaje czysty', () => {
    const lib = writeZip([file('a/Lib.class', classWith('net/example/Lib'))])
    const result = scanArchive(writeZip([fabric, file('META-INF/jars/lib.jar', lib)]))
    expect(result.verdict, JSON.stringify(result.findings)).toBe('clean')
    expect(result.scanned).toBe(2)
  })

  it('znajduje beacon w bibliotece schowanej w modzie i mowi gdzie', () => {
    const lib = writeZip([file('a/Payload.class', classWith('https://pastebin.com/raw/x'))])
    const result = scanArchive(writeZip([fabric, file('META-INF/jars/lib.jar', lib)]))
    expect(result.verdict).toBe('flagged')
    expect(result.findings).toContainEqual(expect.objectContaining({
      code: 'suspicious_host', detail: 'META-INF/jars/lib.jar!/a/Payload.class contacts pastebin.com',
    }))
  })

  it('znajduje plik wykonywalny w modzie z overrides modpacka', () => {
    const mod = writeZip([fabric, file('natives/run.exe', 'MZ\x90\x00 this program')])
    const pack = writeZip([file('modrinth.index.json', '{"formatVersion":1,"game":"minecraft","files":[]}'), file('overrides/mods/extra.jar', mod)])
    const codes = scanArchive(pack).findings.map(f => `${f.code}:${f.detail}`)
    expect(codes).toContain('executable_entry:overrides/mods/extra.jar!/natives/run.exe')
    expect(codes).toContain('disguised_executable:overrides/mods/extra.jar!/natives/run.exe looks like a windows executable')
  })

  it('jar, ktory nie jest archiwum, nie przechodzi jako czysty', () => {
    const result = scanArchive(writeZip([fabric, file('META-INF/jars/broken.jar', 'not a zip')]))
    expect(result.verdict).toBe('flagged')
    expect(result.findings[0]!.code).toBe('nested_unreadable')
  })

  it('zbyt gleboka matrioszka trafia do czlowieka', () => {
    let inner = writeZip([file('a.class', classWith('x'))])
    for (let i = 0; i < 6; i++) inner = writeZip([file(`l${i}.jar`, inner)])
    const result = scanArchive(inner)
    expect(result.verdict).toBe('flagged')
    expect(result.findings.map(f => f.code)).toContain('nesting_too_deep')
  })

  it('archiwum napompowane wpisami nie wraca jako czyste, gdy skanerowi skonczy sie budzet', () => {
    const empties = (n: number) => writeZip(Array.from({ length: n }, (_, i) => file(`e${i}`, '')))
    const chunk = empties(19_000)
    const result = scanArchive(writeZip(Array.from({ length: 6 }, (_, i) => file(`part${i}.zip`, chunk))))
    expect(result.verdict).toBe('flagged')
    expect(result.findings.map(f => f.code)).toContain('scan_incomplete')
  })
})

describe('server-pack start scripts', () => {
  const file = (name: string, text: string) => ({ name, data: Buffer.from(text) })
  const jar = { name: 'server.jar', data: writeZip([file('META-INF/MANIFEST.MF', 'Manifest-Version: 1.0\n')]) }
  const shell = file('start.sh', '#!/bin/sh\nexec java -Xms1G -Xmx4G -jar server.jar nogui\n')
  const batch = file('run.bat', '@echo off\r\njava -Xmx4G -jar "server.jar" nogui\r\n')

  it('accepts simple Java wrappers in a server pack only', () => {
    const body = writeZip([jar, shell, batch])
    expect(scanArchive(body, undefined, { serverPack: true }).verdict).toBe('clean')
    expect(scanArchive(body).findings.filter(f => f.code === 'executable_entry')).toHaveLength(2)
  })

  it('still flags additional commands and launchers missing their JAR', () => {
    const custom = file('start.sh', `${shell.data.toString()}echo Extra\n`)
    for (const body of [writeZip([jar, custom]), writeZip([batch])]) {
      expect(scanArchive(body, undefined, { serverPack: true }).findings.map(f => f.code)).toContain('executable_entry')
    }
  })

  it('still checks ModGrade hashes on wrappers and bundled JARs', () => {
    const index = new Map([shell, jar].map(entry => [
      createHash('sha1').update(entry.data).digest('hex'),
      'https://modgrade.com/minecraft/mods/example',
    ]))
    const result = scanArchive(writeZip([jar, shell]), index, { serverPack: true })
    expect(result.findings.filter(f => f.code === MODGRADE_MALWARE)).toHaveLength(2)
  })
})

describe('werdykty moderatora', () => {
  const host = { code: 'suspicious_host', severity: 'medium' as const, detail: 'a/B.class contacts pastebin.com' }
  const exec = { code: 'capability', severity: 'low' as const, detail: 'exec, first in a/B.class' }
  const incomplete = { code: 'scan_incomplete', severity: 'medium' as const, detail: 'stopped' }

  it('znalezisko uznane za bezpieczne przestaje decydowac', () => {
    expect(judge('flagged', [host, exec], new Map())).toBe('flagged')
    expect(judge('flagged', [host, exec], new Map([['suspicious_host:a/B.class contacts pastebin.com', 'safe']]))).toBe('clean')
  })

  it('znalezisko uznane za zlosliwe decyduje zawsze, nawet niskie', () => {
    expect(judge('clean', [exec], new Map([['capability:exec, first in a/B.class', 'unsafe']]))).toBe('flagged')
  })

  it('werdykt nie dotyczy znalezisk o jednym pliku ani nieczytelnego archiwum', () => {
    expect(judge('flagged', [incomplete], new Map([['scan_incomplete:stopped', 'safe']]))).toBe('flagged')
    expect(judge('unreadable', [], new Map())).toBe('unreadable')
  })
})

describe('confirmed ModGrade detections', () => {
  const sourceUrl = 'https://modgrade.com/minecraft/mods/example'
  const hash = (body: Uint8Array) => createHash('sha1').update(body).digest('hex')

  it('still scans an archive that matched by its upload hash', () => {
    const body = fixture('scan-executable.jar')
    const result = scanArchive(body, new Map([[hash(body), sourceUrl]]))
    expect(result.findings.map(f => f.code)).toContain('executable_entry')
    expect(result.findings[0]).toMatchObject({ code: MODGRADE_MALWARE, sourceUrl, sha1: hash(body) })
  })

  it('blocks an exact file match even when it cannot be read as a ZIP', () => {
    const body = Buffer.from('not a ZIP')
    const result = scanArchive(body, new Map([[hash(body), sourceUrl]]))
    expect(result.verdict).toBe('flagged')
    expect(result.findings.map(f => f.code)).toEqual([MODGRADE_MALWARE, 'unreadable'])
    expect(isMalicious(result.findings, new Map())).toBe(true)
  })

  it('checks embedded bytes and declared downloads without dropping matches after other findings', () => {
    const embedded = writeZip([{ name: 'data.txt', data: Buffer.from('sample') }])
    const sha1 = 'a'.repeat(40)
    const manifest = { formatVersion: 1, game: 'minecraft', files: [{ path: 'mods/sample.jar', hashes: { sha1 } }] }
    const body = writeZip([
      ...Array.from({ length: 60 }, (_, i) => ({ name: `helper-${i}.exe`, data: Buffer.from('fixture') })),
      { name: 'modrinth.index.json', data: Buffer.from(JSON.stringify(manifest)) },
      { name: 'overrides/mods/disguised.bin', data: embedded },
    ])
    const result = scanArchive(body, new Map([[hash(embedded), sourceUrl], [sha1, sourceUrl]]))
    expect(result.findings.filter(f => f.code === MODGRADE_MALWARE).map(f => f.detail)).toEqual([
      'modrinth.index.json → mods/sample.jar (declared download)', 'overrides/mods/disguised.bin',
    ])
    expect(result.scanned).toBeGreaterThan(1)
  })
})

describe('werdykty dla wszystkich projektow', () => {
  const host = { code: 'suspicious_host', severity: 'medium' as const, detail: 'a/B.class contacts pastebin.com', sha1: 'aa' }

  it('ida za bajtami, nie za sciezka', () => {
    expect(globalFindingKey(host)).toBe('suspicious_host@aa')
    expect(judge('flagged', [host], new Map([['suspicious_host@aa', 'safe']]))).toBe('clean')
    expect(judge('flagged', [{ ...host, sha1: 'bb' }], new Map([['suspicious_host@aa', 'safe']]))).toBe('flagged')
  })

  it('zlosliwe gdziekolwiek wygrywa z bezpiecznym w projekcie', () => {
    const decisions = new Map([['suspicious_host:a/B.class contacts pastebin.com', 'safe' as const], ['suspicious_host@aa', 'unsafe' as const]])
    expect(judge('flagged', [host], decisions)).toBe('flagged')
  })

  it('znalezisko bez odczytanych bajtow albo o jednym pliku nie ma klucza globalnego', () => {
    expect(globalFindingKey({ code: 'executable_entry', severity: 'high', detail: 'x.exe' })).toBeNull()
    expect(globalFindingKey({ code: 'scan_incomplete', severity: 'medium', detail: 'stopped', sha1: 'aa' })).toBeNull()
  })
})
