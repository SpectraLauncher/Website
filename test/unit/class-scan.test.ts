import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { capabilitiesOf, classFindings, readClassPool } from '../../server/utils/class-scan'
import { scanArchive } from '../../server/utils/file-scan'
import { writeZip } from '../../server/utils/zip'

// A class file reduced to what the scanner reads: the header and the constant
// pool, laid out the way javac lays it out, including the two-slot long that
// trips naive readers.
function classFile(calls: Array<[string, string]>, strings: string[] = []): Buffer {
  const entries: Buffer[] = []
  let next = 1
  const add = (bytes: Buffer, slots = 1) => {
    entries.push(bytes)
    const index = next
    next += slots
    return index
  }
  const u2 = (n: number) => Buffer.from([n >> 8, n & 0xFF])
  const utf8 = (text: string) => {
    const body = Buffer.from(text, 'utf8')
    return add(Buffer.concat([Buffer.from([1]), u2(body.length), body]))
  }

  add(Buffer.concat([Buffer.from([5]), Buffer.alloc(8, 7)]), 2)
  for (const [owner, name] of calls) {
    const ownerClass = add(Buffer.concat([Buffer.from([7]), u2(utf8(owner))]))
    const nat = add(Buffer.concat([Buffer.from([12]), u2(utf8(name)), u2(utf8('()V'))]))
    add(Buffer.concat([Buffer.from([10]), u2(ownerClass), u2(nat)]))
  }
  for (const text of strings) add(Buffer.concat([Buffer.from([8]), u2(utf8(text))]))

  return Buffer.concat([Buffer.from([0xCA, 0xFE, 0xBA, 0xBE, 0, 0, 0, 61]), u2(next), ...entries, Buffer.alloc(16)])
}

const findings = (calls: Array<[string, string]>, strings: string[] = []) =>
  classFindings(readClassPool(classFile(calls, strings))!, 'a/B.class').map(f => `${f.severity}:${f.code}`)

describe('czytanie tablicy stalych', () => {
  it('wyciaga wywolania i napisy, takze za dwuslotowym longiem', () => {
    const pool = readClassPool(classFile([['java/lang/Runtime', 'exec']], ['hello']))!
    expect([...pool.calls]).toEqual(['java/lang/Runtime.exec'])
    expect(pool.strings).toEqual(['hello'])
  })

  it('nie zgaduje na plikach, ktore nie sa klasa albo sa uciete', () => {
    expect(readClassPool(Buffer.from('not a class at all'))).toBeNull()
    expect(readClassPool(classFile([['java/lang/Runtime', 'exec']]).subarray(0, 30))).toBeNull()
  })
})

describe('co klasa potrafi i co to znaczy', () => {
  it('pojedyncza zdolnosc nie jest zarzutem', () => {
    expect(findings([['java/lang/Runtime', 'exec']])).toEqual([])
    expect(findings([['java/net/URLClassLoader', '<init>']])).toEqual([])
    expect(findings([['java/net/URL', 'openConnection']])).toEqual([])
    expect([...capabilitiesOf(readClassPool(classFile([['java/lang/ProcessBuilder', 'start']]))!)]).toEqual(['exec'])
  })

  it('ladowanie kodu z sieci albo z odkodowanych bajtow', () => {
    expect(findings([['java/net/URL', 'openConnection'], ['java/lang/ClassLoader', 'defineClass']])).toEqual(['medium:remote_code'])
    expect(findings([['java/util/Base64$Decoder', 'decode'], ['java/lang/invoke/MethodHandles$Lookup', 'defineClass']])).toEqual(['medium:remote_code'])
  })

  it('pobranie i uruchomienie programu', () => {
    expect(findings([['java/net/URL', 'openStream'], ['java/lang/ProcessBuilder', '<init>']])).toEqual(['medium:download_and_run'])
  })

  it('token sesji gracza obok polaczen sieciowych', () => {
    expect(findings([['net/minecraft/client/User', 'getAccessToken'], ['java/net/http/HttpClient', 'send']])).toEqual(['medium:session_token'])
    expect(findings([['net/minecraft/client/User', 'getAccessToken']])).toEqual([])

    for (const [owner, name] of [
      ['net/minecraft/class_320', 'method_1674'],
      ['net/minecraft/client/User', 'm_92547_'],
      ['net/minecraft/util/Session', 'func_148254_d'],
      ['net/minecraft/client/User', 'getSessionId'],
    ] as const) {
      expect(findings([[owner, name], ['java/net/URL', 'openConnection']]), `${owner}.${name}`).toEqual(['medium:session_token'])
    }
  })

  it('miejsca, po ktore siegaja stealery, i autostart', () => {
    expect(findings([], ['\\discord\\Local Storage\\leveldb'])).toEqual(['high:credential_access'])
    expect(findings([], ['/.minecraft/launcher_accounts.json'])).toEqual(['high:credential_access'])
    expect(findings([], ['Google/Chrome/User Data/Default/Login Data'])).toEqual(['high:credential_access'])
    expect(findings([], ['Microsoft\\Windows\\Start Menu\\Programs\\Startup\\x.bat'])).toEqual(['high:persistence'])
    expect(findings([], ['Software\\Microsoft\\Windows\\CurrentVersion\\Run'])).toEqual(['high:persistence'])
  })

  it('zwykle napisy i biblioteki nie wzbudzaja podejrzen', () => {
    expect(findings([['java/lang/StringBuilder', 'append']], ['Hello, world', 'org/iq80/leveldb/DB', 'Data loaded'])).toEqual([])
  })
})

describe('w skanerze', () => {
  const fabric = { name: 'fabric.mod.json', data: Buffer.from('{"schemaVersion":1,"id":"x","version":"1"}') }

  it('stealer schowany w bibliotece moda trafia do czlowieka ze wskazaniem klasy', () => {
    const grab = classFile([['java/net/URL', 'openConnection']], ['Local Storage\\leveldb'])
    const lib = writeZip([{ name: 'a/Grab.class', data: grab }])
    const result = scanArchive(writeZip([fabric, { name: 'META-INF/jars/lib.jar', data: lib }]))
    expect(result.verdict).toBe('flagged')
    expect(result.findings).toContainEqual({
      code: 'credential_access', severity: 'high', detail: 'META-INF/jars/lib.jar!/a/Grab.class refers to Local Storage\\leveldb',
      sha1: createHash('sha1').update(grab).digest('hex'),
    })
  })

  it('same zdolnosci zapisuje raz na plik i zostawia go czystym', () => {
    const result = scanArchive(writeZip([
      fabric,
      { name: 'a/Open.class', data: classFile([['java/lang/Runtime', 'exec']]) },
      { name: 'a/Again.class', data: classFile([['java/lang/Runtime', 'exec']]) },
    ]))
    expect(result.verdict).toBe('clean')
    expect(result.findings).toEqual([{
      code: 'capability', severity: 'low', detail: 'exec, first in a/Open.class',
      sha1: createHash('sha1').update(classFile([['java/lang/Runtime', 'exec']])).digest('hex'),
    }])
  })
})
