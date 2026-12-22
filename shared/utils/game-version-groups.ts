export interface PickableVersion {
  id: string
  type: string
  released: number
}

export interface VersionGroup {
  key: string
  versions: string[]
  release: boolean
}

const SNAPSHOTS = 'Snapshots'

// Minecraft's manifest is one flat list in release order, and a picker built
// straight off it is four hundred buttons. Grouping is what makes it usable:
// releases collapse to their major line, and a snapshot joins the line it leads
// to rather than starting one of its own.
//
// A snapshot only names its own line when it starts with something like `1.21-`
// or `25w`; anything else — `3D-Shareware-v1.34` and friends — belongs to
// whatever line was last seen, which is why the manifest order matters.
const NAMES_ITS_LINE = /^\d(\d\.|\.\d)/

function line(id: string): string {
  return id.split('-')[0]!.split('.').slice(0, 2).join('.')
}

export function groupVersions(versions: PickableVersion[]): VersionGroup[] {
  const newest = [...versions].sort((a, b) => b.released - a.released)

  const groups = new Map<string, { versions: string[], release: boolean }>()
  let current = ''

  for (const version of newest) {
    const isRelease = version.type === 'release'

    if (isRelease || !current || NAMES_ITS_LINE.test(version.id)) {
      current = line(version.id)
    }

    const key = isRelease ? current : `${current} ${SNAPSHOTS}`
    const group = groups.get(key) ?? { versions: [], release: isRelease }
    group.versions.push(version.id)
    groups.set(key, group)
  }

  return [...groups.entries()].map(([key, group]) => ({ key, ...group }))
}

export function isReleaseGroup(key: string): boolean {
  return !key.endsWith(SNAPSHOTS)
}

const RELEASE = /^\d+(\.\d+){0,2}$/

function ordinal(id: string, index: number): number {
  return Number(id.split('.')[index] ?? 0)
}

function byRelease(a: string, b: string): number {
  for (let i = 0; i < 3; i++) {
    const diff = ordinal(a, i) - ordinal(b, i)
    if (diff) return diff
  }
  return 0
}

/**
 * The one line a card has room for, out of a list that can run to thirty
 * entries. Only proper releases order arithmetically — `24w14a` and `1.21-pre1`
 * do not, which is the same reason server/utils/game-versions.ts refuses to
 * parse them — so the range spans the releases and everything else is counted.
 */
export function gameVersionRange(versions: string[]): string {
  const releases = versions.filter(version => RELEASE.test(version)).sort(byRelease)
  const others = versions.length - releases.length

  const span = releases.length > 1
    ? `${releases[0]} – ${releases.at(-1)}`
    : releases[0] ?? ''

  if (!others) return span
  return span ? `${span} +${others}` : `+${others}`
}

/** Join releases only where every patch between the endpoints is supported. */
export function compatibilityRanges(versions: string[]): string[] {
  const distinct = [...new Set(versions)]
  const releases = distinct.filter(version => RELEASE.test(version)).sort(byRelease)
  const groups: string[][] = []
  for (const version of releases) {
    const last = groups.at(-1)?.at(-1)
    if (last && ordinal(last, 0) === ordinal(version, 0) && ordinal(last, 1) === ordinal(version, 1)
      && ordinal(version, 2) === ordinal(last, 2) + 1) groups.at(-1)!.push(version)
    else groups.push([version])
  }
  return [...groups.reverse().map(group => group.length > 1 ? `${group[0]}-${group.at(-1)}` : group[0]!),
    ...distinct.filter(version => !RELEASE.test(version))]
}
