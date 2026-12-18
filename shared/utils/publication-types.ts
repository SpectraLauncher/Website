import { loadersForType, type ProjectType } from './catalog-types'

export type CompatibilityField = 'loaders' | 'gameVersions' | 'packFormat'

export interface PublicationRules {
  /** Extensions the primary file may have. */
  files: readonly string[]
  /** What a version must state before players can tell whether it fits their game. */
  compatibility: readonly CompatibilityField[]
  /** Whose loaders the version names, when not its own: a modpack runs on a mod loader. */
  loadersOf?: ProjectType
  /** Runs code on a player's machine or server, so a scan has to pass before review. */
  scan: boolean
  /** What a moderator checks beyond the shared checklist. */
  review: readonly string[]
}

// Registry: the publication types that share Project → Version → File. None of
// them takes uploads yet: a type opens when it is added to ACTIVE_TYPES.
// Launcher addons and decorations have their own rules and stay out of here.
//
// To add a type: an entry here, plus PROJECT_TYPES, TYPE_PREFIX, CATEGORIES and
// LOADER_TYPES in catalog-types.ts, e.g.
//   world: { files: ['.zip'], compatibility: ['gameVersions'], scan: false, review: ['content'] },
export const PUBLICATION_TYPES = {
  mod: { files: ['.jar'], compatibility: ['loaders', 'gameVersions'], scan: true, review: ['code', 'license', 'dependencies'] },
  modpack: { files: ['.mrpack'], compatibility: ['loaders', 'gameVersions'], loadersOf: 'mod', scan: true, review: ['modList', 'redistribution', 'overrides'] },
  shader: { files: ['.zip'], compatibility: ['loaders', 'gameVersions'], scan: false, review: ['content', 'license'] },
  resourcepack: { files: ['.zip'], compatibility: ['packFormat'], scan: false, review: ['content', 'license'] },
  datapack: { files: ['.zip'], compatibility: ['packFormat', 'gameVersions'], scan: false, review: ['content', 'functions', 'license'] },
  schematic: { files: ['.litematic', '.schem', '.schematic', '.nbt'], compatibility: ['loaders', 'gameVersions'], scan: false, review: ['content', 'fileFormat', 'requiredMods'] },
  plugin: { files: ['.jar'], compatibility: ['loaders', 'gameVersions'], scan: true, review: ['code', 'license', 'dependencies'] },
} as const satisfies Partial<Record<ProjectType, PublicationRules>>

export type PublicationType = keyof typeof PUBLICATION_TYPES

export function isPublicationType(value: unknown): value is PublicationType {
  return typeof value === 'string' && Object.hasOwn(PUBLICATION_TYPES, value)
}

export interface CompatibilityInput {
  loaders?: readonly string[]
  gameVersions?: readonly string[]
  meta?: Record<string, unknown> | null
  files?: readonly { filename: string, primary?: boolean }[]
}

/** What a version of this type still lacks, as `compatibility.<field>` codes. */
export function compatibilityProblems(type: string, version: CompatibilityInput): string[] {
  if (!isPublicationType(type)) return []
  const rules: PublicationRules = PUBLICATION_TYPES[type]
  const problems: string[] = []
  const allowed = loadersForType(rules.loadersOf ?? type)
  const loaders = version.loaders ?? []

  if (rules.compatibility.includes('loaders') && (!loaders.length || loaders.some(loader => !allowed.includes(loader)))) {
    problems.push('loaders')
  }
  if (rules.compatibility.includes('gameVersions') && !version.gameVersions?.length) problems.push('gameVersions')
  if (rules.compatibility.includes('packFormat') && typeof version.meta?.packFormat !== 'number') problems.push('packFormat')

  const primary = version.files?.find(file => file.primary) ?? version.files?.[0]
  if (primary && !rules.files.some(ext => primary.filename.toLowerCase().endsWith(ext))) problems.push('file')
  return problems
}
