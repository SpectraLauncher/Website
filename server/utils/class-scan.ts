// Reads what a compiled Java class refers to without running or decompiling it.
// Every method a class calls and every string literal it holds sits in its
// constant pool, so walking that table answers "can this class start a process,
// load code it downloaded, or read a browser's saved passwords" in microseconds.
//
// None of it is proof. A mod may open a link with Runtime.exec, and a library
// may legitimately build a class loader. The rules below weigh capabilities in
// combination, and only a handful of targets no mod has any reason to touch are
// treated as serious on their own.

export interface ClassPool {
  calls: Set<string>
  strings: string[]
}

const MAGIC = 0xCAFEBABE

/** The constant pool of a class file, or null when the bytes are not one. */
export function readClassPool(body: Buffer): ClassPool | null {
  if (body.length < 10 || body.readUInt32BE(0) !== MAGIC) return null

  const count = body.readUInt16BE(8)
  const utf8: Array<string | undefined> = []
  const classes: Array<number | undefined> = []
  const nameAndType: Array<[number, number] | undefined> = []
  const methods: Array<[number, number]> = []
  const stringRefs: number[] = []

  let at = 10
  const need = (n: number) => {
    if (at + n > body.length) throw new RangeError('truncated constant pool')
  }

  try {
    for (let i = 1; i < count; i++) {
      need(1)
      const tag = body[at++]!
      switch (tag) {
        case 1: {
          need(2)
          const length = body.readUInt16BE(at)
          need(2 + length)
          utf8[i] = body.toString('utf8', at + 2, at + 2 + length)
          at += 2 + length
          break
        }
        case 7:
          need(2)
          classes[i] = body.readUInt16BE(at)
          at += 2
          break
        case 8:
          need(2)
          stringRefs.push(body.readUInt16BE(at))
          at += 2
          break
        case 10:
        case 11:
          need(4)
          methods.push([body.readUInt16BE(at), body.readUInt16BE(at + 2)])
          at += 4
          break
        case 12:
          need(4)
          nameAndType[i] = [body.readUInt16BE(at), body.readUInt16BE(at + 2)]
          at += 4
          break
        case 3: case 4: case 9: case 17: case 18:
          at += 4
          break
        // Long and Double take two slots in the table.
        case 5: case 6:
          at += 8
          i++
          break
        case 15:
          at += 3
          break
        case 16: case 19: case 20:
          at += 2
          break
        default:
          return null
      }
    }
  }
  catch {
    return null
  }

  const calls = new Set<string>()
  for (const [owner, nat] of methods) {
    const className = utf8[classes[owner] ?? 0]
    const pair = nameAndType[nat]
    const methodName = pair ? utf8[pair[0]] : undefined
    if (className && methodName) calls.add(`${className}.${methodName}`)
  }

  return { calls, strings: stringRefs.map(i => utf8[i]).filter((s): s is string => s !== undefined) }
}

// Registry of what a class can do, keyed by the calls that give it away.
// To add a capability: a name and its owner.method entries, then decide in
// classFindings() what it means alone and in company, e.g.
//   clipboard: ['java/awt/datatransfer/Clipboard.getContents'],
const CAPABILITIES = {
  exec: [
    'java/lang/Runtime.exec',
    'java/lang/ProcessBuilder.<init>',
    'java/lang/ProcessBuilder.start',
  ],
  loadsCode: [
    'java/net/URLClassLoader.<init>',
    'java/net/URLClassLoader.newInstance',
    'java/lang/ClassLoader.defineClass',
    'java/security/SecureClassLoader.defineClass',
    'java/lang/invoke/MethodHandles$Lookup.defineClass',
    'java/lang/invoke/MethodHandles$Lookup.defineHiddenClass',
    'sun/misc/Unsafe.defineClass',
    'sun/misc/Unsafe.defineAnonymousClass',
  ],
  network: [
    'java/net/URL.openConnection',
    'java/net/URL.openStream',
    'java/net/http/HttpClient.send',
    'java/net/http/HttpClient.sendAsync',
    'java/net/Socket.<init>',
  ],
  decodes: [
    'java/util/Base64$Decoder.decode',
  ],
  nativeCode: [
    'java/lang/System.load',
    'java/lang/System.loadLibrary',
    'java/lang/Runtime.load',
    'java/lang/Runtime.loadLibrary',
  ],
  // The names a shipped jar calls, which are not the names in a dev workspace:
  // each loader remaps to its own runtime names. Read from the published mappings.
  sessionToken: [
    // Mojang names: NeoForge 1.20.5+, and every loader from 26.1, which ships unobfuscated.
    'net/minecraft/client/User.getAccessToken',
    'net/minecraft/client/User.getSessionId',
    // Fabric and Quilt, intermediary (class_320 is Session in yarn, 1.14 to 1.21).
    'net/minecraft/class_320.method_1674',
    'net/minecraft/class_320.method_1675',
    // Forge 1.17 to 1.20, SRG members on Mojang classes.
    'net/minecraft/client/User.m_92547_',
    'net/minecraft/client/User.m_92544_',
    // Forge 1.12 to 1.16, SRG members on MCP classes.
    'net/minecraft/util/Session.func_148254_d',
    'net/minecraft/util/Session.func_111286_b',
  ],
} as const

export type Capability = keyof typeof CAPABILITIES

// Files and places no mod has a reason to read or write: the stores that token
// stealers and info stealers go for, and the spots that make a program start
// with Windows. Matched as fragments of string literals.
//
// To add one: a fragment specific enough that a translation string or a
// library name cannot contain it by accident.
const STOLEN_STORES = [
  'Local Storage\\leveldb',
  'Local Storage/leveldb',
  'Login Data',
  'launcher_accounts.json',
  'launcher_accounts_microsoft_store.json',
  'wallet.dat',
  'Telegram Desktop\\tdata',
  'Telegram Desktop/tdata',
]

const PERSISTENCE = [
  'Start Menu\\Programs\\Startup',
  'Start Menu/Programs/Startup',
  'CurrentVersion\\Run',
  'LaunchAgents/',
  '.config/autostart',
]

export interface ClassFinding {
  code: string
  severity: 'low' | 'medium' | 'high'
  detail: string
}

export function capabilitiesOf(pool: ClassPool): Set<Capability> {
  const found = new Set<Capability>()
  for (const [name, calls] of Object.entries(CAPABILITIES) as Array<[Capability, readonly string[]]>) {
    if (calls.some(call => pool.calls.has(call))) found.add(name)
  }
  return found
}

/**
 * What a single class gives away. Capabilities alone come back as the `low`
 * `capability` code and never decide a verdict by themselves; the scanner
 * records them once per file so a moderator sees what the code can do.
 */
export function classFindings(pool: ClassPool, where: string): ClassFinding[] {
  const out: ClassFinding[] = []
  const has = capabilitiesOf(pool)

  for (const text of pool.strings) {
    const store = STOLEN_STORES.find(fragment => text.includes(fragment))
    if (store) out.push({ code: 'credential_access', severity: 'high', detail: `${where} refers to ${store}` })
    const spot = PERSISTENCE.find(fragment => text.includes(fragment))
    if (spot) out.push({ code: 'persistence', severity: 'high', detail: `${where} refers to ${spot}` })
  }

  // Modrinth's rules, and ours, forbid a mod from fetching code at runtime:
  // a class that can both reach the network or unpack hidden bytes and turn
  // bytes into a class is the shape of a staged loader.
  if (has.has('loadsCode') && (has.has('network') || has.has('decodes'))) {
    out.push({ code: 'remote_code', severity: 'medium', detail: `${where} can load code it downloaded or decoded` })
  }

  if (has.has('exec') && (has.has('network') || has.has('decodes'))) {
    out.push({ code: 'download_and_run', severity: 'medium', detail: `${where} can start a program next to network or decoding calls` })
  }

  if (has.has('sessionToken') && has.has('network')) {
    out.push({ code: 'session_token', severity: 'medium', detail: `${where} reads the player's session token and opens connections` })
  }

  return out
}
