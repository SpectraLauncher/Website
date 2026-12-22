
import { createHash } from 'node:crypto'

import { type Capability, capabilitiesOf, classFindings, readClassPool } from './class-scan'
import { MODGRADE_MALWARE, type ModgradeIndex } from './modgrade-feed'
import { openZip, relaxJson, unsafeEntryName, type Zip, type ZipEntry, ZIP_LIMITS, ZipError, type ZipLimits } from './zip'

// What a scan can conclude. Nothing here approves a file: the scanner raises a
// hand, a person decides. Treating a heuristic as a verdict is how a legitimate
// mod gets deleted and a clever one gets waved through.
export const SCAN_VERDICTS = ['clean', 'flagged', 'unreadable'] as const
export type ScanVerdict = typeof SCAN_VERDICTS[number]

export const FINDING_SEVERITIES = ['low', 'medium', 'high'] as const
export type FindingSeverity = typeof FINDING_SEVERITIES[number]

export interface Finding {
  code: string
  severity: FindingSeverity
  detail: string
  /** sha1 of the entry the finding was read from, when it was read at all. */
  sha1?: string
  sourceUrl?: string
}

export interface ScanResult {
  verdict: ScanVerdict
  findings: Finding[]
  scanned: number
}

// Native payloads have no business inside a mod jar. Extension alone is weak,
// since anyone can rename, so the magic bytes are checked too.
const EXECUTABLE_EXTENSIONS = [
  '.exe', '.dll', '.scr', '.bat', '.cmd', '.com', '.msi',
  '.so', '.dylib', '.sh', '.ps1', '.vbs', '.jse', '.wsf',
]

const MAGIC: Array<[string, number[]]> = [
  ['windows executable', [0x4D, 0x5A]],
  ['linux executable', [0x7F, 0x45, 0x4C, 0x46]],
  ['macos executable', [0xCF, 0xFA, 0xED, 0xFE]],
]

// Archives the scanner opens and walks like the file around them: jar-in-jar
// libraries, resource packs bundled in a mod, and the mods, resource packs and
// shaders a modpack carries in its overrides. Malware hides one level down
// exactly because a scanner that stops at the outer file never sees it.
const NESTED_EXTENSIONS = ['.jar', '.zip', '.mrpack', '.litemod']

// Archives it cannot read. Recorded, so a person knows something went unread.
const OPAQUE_ARCHIVE_EXTENSIONS = ['.7z', '.rar', '.tar', '.gz']

// Hosts a mod has no reason to contact at runtime. Fractureiser pulled its
// later stages from exactly this kind of place.
//
// To add a host: one entry here. Keep it to hosts that serve arbitrary
// user-uploaded bytes, not to every domain that has ever hosted something bad.
const SUSPICIOUS_HOSTS = [
  'pastebin.com',
  'paste.ee',
  'hastebin.com',
  'anonfiles.com',
  'discord.com/api/webhooks',
  'discordapp.com/api/webhooks',
  'transfer.sh',
  'file.io',
  'temp.sh',
  '0x0.st',
]

// Markers left by the fractureiser family, which hit this ecosystem in 2023. A
// hit is not proof, but it is worth a person's time every single time.
const KNOWN_MARKERS = [
  'fractureiser',
  'dcQ3Bg1n',
]

const STRING_SCAN_BYTES = 2 * 1024 * 1024
const BYTE_SCAN_MAX_ENTRY = 8 * 1024 * 1024
const MAX_FINDINGS = 50

const MAX_DEPTH = 4

// One budget for the file and everything inside it, so nesting cannot multiply
// the work. Running out is a finding rather than a silent stop: an archive
// padded until the scanner gives up must not come back clean.
const READ_BUDGET_BYTES = 768 * 1024 * 1024
const ENTRY_BUDGET = 100_000

// A nested jar is read whole before it is opened, so the per-entry cap has to
// reach the size of a real bundled mod; the ratio limit still stops a bomb.
const SCAN_LIMITS: ZipLimits = { ...ZIP_LIMITS, maxEntryUncompressed: 128 * 1024 * 1024 }

function endsWithAny(name: string, suffixes: string[]): string | null {
  const lower = name.toLowerCase()
  return suffixes.find(suffix => lower.endsWith(suffix)) ?? null
}

function magicOf(body: Buffer): string | null {
  for (const [label, bytes] of MAGIC) {
    if (bytes.every((byte, i) => body[i] === byte)) return label
  }
  return null
}

// Only an ordinary Java server invocation can omit the executable-entry finding.
// The referenced JAR remains subject to every archive and hash check.
function isServerStartScript(zip: Zip, entry: ZipEntry): boolean {
  const name = entry.name
  const match = /^(overrides\/|server-overrides\/)?(?:run|start)\.(sh|bat|cmd)$/i.exec(name)
  if (!match || entry.uncompressedSize < 1 || entry.uncompressedSize > 4096) return false

  const folder = match[1] ?? ''
  const shell = match[2]!.toLowerCase() === 'sh'
  const names = new Set<string>()
  for (const candidate of zip.entries) {
    const key = candidate.name.toLowerCase()
    if (names.has(key)) return false
    names.add(key)
  }
  if (['java', 'java.exe', 'java.com', 'java.bat', 'java.cmd'].some(executable => names.has(folder.toLowerCase() + executable))) return false

  let text: string | null
  try { text = zip.readText(name) }
  catch { return false }
  if (!text || /[^\t\n\r\x20-\x7e]/.test(text)) return false
  const lines = text.split(/\r?\n/).map(line => line.replace(/^[\t ]+|[\t ]+$/g, '')).filter(Boolean)

  if (shell && /^#!(?:\/bin\/(?:sh|bash)|\/usr\/bin\/env (?:sh|bash))$/.test(lines[0] ?? '')) lines.shift()
  if (!shell && /^@echo off$/i.test(lines[0] ?? '')) lines.shift()
  if (lines.length !== 1) return false
  const command = shell ? lines[0]!.replace(/^exec[\t ]+/, '') : lines[0]!
  const java = /^java(?:[\t ]+-Xm[sx][1-9]\d{0,4}[KkMmGg]){0,2}[\t ]+-jar[\t ]+(?:"([a-zA-Z0-9][a-zA-Z0-9._ -]*\.jar)"|([a-zA-Z0-9][a-zA-Z0-9._-]*\.jar))(?:[\t ]+nogui)?$/.exec(command)
  return Boolean(java && zip.has(folder + (java[1] ?? java[2])))
}

interface Walk {
  add: (code: string, severity: FindingSeverity, detail: string, sha1?: string, sourceUrl?: string) => void
  checkHash: (sha1: string, detail: string) => void
  checkPackDependencies: boolean
  serverPack: boolean
  bytes: number
  entries: number
  scanned: number
  exhausted: boolean
  capabilities: Map<Capability, { where: string, sha1: string }>
}

function walk(zip: Zip, path: string, depth: number, run: Walk) {
  for (const entry of zip.entries) {
    if (run.exhausted) return
    if (++run.entries > ENTRY_BUDGET) {
      run.exhausted = true
      return
    }

    const where = path + entry.name

    if (unsafeEntryName(entry.name)) {
      run.add('path_traversal', 'high', where)
      continue
    }

    if (endsWithAny(entry.name, EXECUTABLE_EXTENSIONS) && !(run.serverPack && depth === 0 && isServerStartScript(zip, entry))) {
      run.add('executable_entry', 'high', where)
    }

    if (endsWithAny(entry.name, OPAQUE_ARCHIVE_EXTENSIONS)) {
      run.add('nested_archive', 'low', where)
    }

    // An entry that expands far beyond its stored size is what makes an archive
    // a bomb. The reader refuses to decompress it, so without this the scan
    // would report a clean file that nothing can actually process.
    const ratio = entry.compressedSize > 0
      ? entry.uncompressedSize / entry.compressedSize
      : 0

    if (entry.uncompressedSize > SCAN_LIMITS.maxEntryUncompressed || ratio > SCAN_LIMITS.maxRatio) {
      run.add('compression_bomb', 'high', `${where} expands to ${entry.uncompressedSize} bytes`)
      continue
    }

    const namedArchive = endsWithAny(entry.name, NESTED_EXTENSIONS) !== null
    const packIndex = run.checkPackDependencies && entry.name === 'modrinth.index.json'
    if (!namedArchive && (entry.uncompressedSize <= 3 || entry.uncompressedSize >= BYTE_SCAN_MAX_ENTRY)) {
      if (packIndex) run.add('scan_incomplete', 'medium', `${where} is outside the manifest scan limit`)
      continue
    }

    if (run.bytes + entry.uncompressedSize > READ_BUDGET_BYTES) {
      run.exhausted = true
      return
    }
    run.bytes += entry.uncompressedSize

    let content: Buffer | null = null
    try {
      content = zip.read(entry.name)
    }
    catch {
      run.add('entry_unreadable', 'low', where)
      continue
    }
    if (!content) continue

    const sha1 = createHash('sha1').update(content).digest('hex')
    run.checkHash(sha1, where)
    if (packIndex) checkPackHashes(content, where, run)

    if (namedArchive || content.subarray(0, 4).equals(ZIP_HEADER)) {
      if (depth >= MAX_DEPTH) {
        run.add('nesting_too_deep', 'medium', where)
        continue
      }
      let inner: Zip
      try {
        inner = openZip(content, SCAN_LIMITS)
      }
      catch (e) {
        run.add('nested_unreadable', 'medium',
          `${where}: ${e instanceof ZipError ? e.message : 'archive could not be opened'}`)
        continue
      }
      walk(inner, `${where}!/`, depth + 1, run)
      continue
    }

    run.scanned++
    // A class file starts with CAFEBABE, so it never matches these.
    const disguised = magicOf(content)
    if (disguised) {
      run.add('disguised_executable', 'high', `${where} looks like a ${disguised}`, sha1)
    }

    const text = content.subarray(0, STRING_SCAN_BYTES).toString('latin1')

    // Only in code. A host named in a language file or a readme is advice to
    // the player (WorldEdit tells French players to paste logs there), and
    // nothing in a resource can open a connection by itself.
    for (const host of entry.name.endsWith('.class') ? SUSPICIOUS_HOSTS : []) {
      if (text.includes(host)) run.add('suspicious_host', 'medium', `${where} contacts ${host}`, sha1)
    }

    for (const marker of KNOWN_MARKERS) {
      if (text.includes(marker)) run.add('known_marker', 'high', `${where} carries ${marker}`, sha1)
    }

    const pool = entry.name.endsWith('.class') ? readClassPool(content) : null
    if (pool) {
      for (const finding of classFindings(pool, where)) run.add(finding.code, finding.severity, finding.detail, sha1)
      for (const capability of capabilitiesOf(pool)) {
        if (!run.capabilities.has(capability)) run.capabilities.set(capability, { where, sha1 })
      }
    }
  }
}

const ZIP_HEADER = Buffer.from([0x50, 0x4B, 0x03, 0x04])

function checkPackHashes(content: Buffer, where: string, run: Walk) {
  try {
    const index = JSON.parse(relaxJson(content.toString('utf8'))) as {
      formatVersion?: unknown
      game?: unknown
      files?: Array<{ path?: unknown, hashes?: { sha1?: unknown } } | null>
    } | null
    if (index?.formatVersion !== 1 || index.game !== 'minecraft' || !Array.isArray(index.files)) return
    for (const file of index.files) {
      const sha1 = file?.hashes?.sha1
      if (typeof sha1 === 'string' && typeof file?.path === 'string') {
        run.checkHash(sha1.toLowerCase(), `${where} → ${file.path} (declared download)`)
      }
    }
  }
  catch {
    run.add('scan_incomplete', 'medium', `${where} could not be read as a modpack manifest`)
  }
}

export function scanArchive(body: Uint8Array, known?: ModgradeIndex, options?: { serverPack?: boolean }): ScanResult {
  const findings: Finding[] = []
  const add = (code: string, severity: FindingSeverity, detail: string, sha1?: string, sourceUrl?: string) =>
    findings.push({ code, severity, detail, ...(sha1 ? { sha1 } : {}), ...(sourceUrl ? { sourceUrl } : {}) })

  let confirmed = 0
  const checkHash = (sha1: string, detail: string) => {
    const sourceUrl = known?.get(sha1)
    if (sourceUrl && confirmed < MAX_FINDINGS) {
      confirmed++
      add(MODGRADE_MALWARE, 'high', detail, sha1, sourceUrl)
    }
  }
  if (known?.size) checkHash(createHash('sha1').update(body).digest('hex'), 'Uploaded file')

  let zip
  try {
    zip = openZip(body, SCAN_LIMITS)
  }
  catch (e) {
    // A file the reader refuses is not automatically hostile, it may simply be a
    // format we do not handle, but it cannot be published unexamined either.
    add('unreadable', 'medium', e instanceof ZipError ? e.message : 'archive could not be opened')
    return { verdict: confirmed ? 'flagged' : 'unreadable', findings, scanned: 0 }
  }

  const run: Walk = {
    add, checkHash, checkPackDependencies: Boolean(known?.size), serverPack: options?.serverPack === true,
    bytes: 0, entries: 0, scanned: 0, exhausted: false, capabilities: new Map(),
  }
  walk(zip, '', 0, run)

  // Once per file, not per class: what the code is able to do is context for
  // whoever reviews it, and a hundred lines of it would bury the findings.
  for (const [capability, { where, sha1 }] of run.capabilities) {
    add('capability', 'low', `${capability}, first in ${where}`, sha1)
  }

  if (run.exhausted) {
    add('scan_incomplete', 'medium',
      `stopped after ${run.entries} entries and ${Math.round(run.bytes / 1048576)} MB; the rest was not read`)
  }

  // One finding of each kind is enough for a person to go and look; a hundred
  // copies of the same line only buries the other findings.
  const seen = new Set<string>()
  const unique = findings.filter((finding) => {
    const key = `${finding.code}:${finding.detail}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).sort((a, b) => findingPriority(b) - findingPriority(a)).slice(0, MAX_FINDINGS)

  // Only medium and high decide the verdict. A low finding is worth recording
  // and worth a glance, but a real plugin ships a language pack as a nested
  // archive, and a scanner that flags WorldEdit is one nobody reads after a week.
  const decisive = unique.some(f => f.severity !== 'low')

  return {
    verdict: decisive ? 'flagged' : 'clean',
    findings: unique,
    scanned: run.scanned,
  }
}

function findingPriority(finding: Finding): number {
  if (finding.code === MODGRADE_MALWARE) return 3
  return FINDING_SEVERITIES.indexOf(finding.severity)
}

export type FindingVerdict = 'safe' | 'unsafe'

// Findings about this one upload rather than about the code inside it. A
// verdict on them says nothing about the next file, so they never carry over.
const PER_FILE_CODES = ['unreadable', 'missing', 'scan_incomplete', 'nested_unreadable', 'entry_unreadable', MODGRADE_MALWARE]

export function findingKey(finding: Finding): string {
  return `${finding.code}:${finding.detail}`
}

// The key a verdict for every project is kept under. It names the bytes, not
// the path: a path is the uploader's to choose, so a verdict on a path would let
// anyone name a stealer after a class somebody once cleared.
export function globalFindingKey(finding: Finding): string | null {
  return finding.sha1 && carriesVerdict(finding) ? `${finding.code}@${finding.sha1}` : null
}

export function carriesVerdict(finding: Finding): boolean {
  return !PER_FILE_CODES.includes(finding.code)
}

/** Unsafe anywhere wins over safe anywhere: either scope can take a file down. */
export function decisionOf(finding: Finding, decisions: ReadonlyMap<string, FindingVerdict>): FindingVerdict | undefined {
  if (!carriesVerdict(finding)) return undefined
  const global = globalFindingKey(finding)
  const found = [decisions.get(findingKey(finding)), global ? decisions.get(global) : undefined]
  if (found.includes('unsafe')) return 'unsafe'
  return found.includes('safe') ? 'safe' : undefined
}

/** A confirmed feed match or a moderator verdict marks the file as malicious. */
export function isMalicious(findings: Finding[], decisions: ReadonlyMap<string, FindingVerdict>): boolean {
  return findings.some(finding => finding.code === MODGRADE_MALWARE || decisionOf(finding, decisions) === 'unsafe')
}

/**
 * The verdict once moderators' earlier decisions are counted, this project's
 * and those for every project: a finding marked safe no longer decides
 * anything, one marked unsafe always does, whatever its severity.
 */
export function judge(
  verdict: ScanVerdict,
  findings: Finding[],
  decisions: ReadonlyMap<string, FindingVerdict>,
): ScanVerdict {
  if (verdict === 'unreadable') return verdict

  const open = findings.some((finding) => {
    const decision = decisionOf(finding, decisions)
    if (decision === 'unsafe') return true
    return finding.severity !== 'low' && decision !== 'safe'
  })

  return open ? 'flagged' : 'clean'
}

export function worstSeverity(findings: Finding[]): FindingSeverity | null {
  if (findings.some(f => f.severity === 'high')) return 'high'
  if (findings.some(f => f.severity === 'medium')) return 'medium'
  return findings.length ? 'low' : null
}
