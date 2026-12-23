
export const PROJECT_TYPES = [
  'mod', 'plugin', 'modpack', 'shader', 'resourcepack', 'datapack', 'schematic', 'server', 'addon', 'cosmetic',
] as const
export type ProjectType = typeof PROJECT_TYPES[number]

// To hold a type back while it is in the works, leave it out of this list.
export const ACTIVE_TYPES: readonly ProjectType[] = PROJECT_TYPES

export const LAUNCHER_TYPES: readonly ProjectType[] = ['addon']

// Decorations are projects in the database but have their own catalog, review
// and admin section. The main catalog, its queue and its reports never list them,
// and nothing else ever reaches the decoration lists.
export const DECORATION_TYPES: readonly ProjectType[] = ['cosmetic']
export const PROJECT_CATALOG_TYPES: readonly ProjectType[] = ACTIVE_TYPES.filter(type => !DECORATION_TYPES.includes(type))

export function isDecorationType(value: unknown): boolean {
  return DECORATION_TYPES.includes(value as ProjectType)
}

export function isActiveType(value: unknown): value is ProjectType {
  return ACTIVE_TYPES.includes(value as ProjectType)
}

// Registry: URL prefix per project type. Adding a sixth type means an entry
// here, an entry in PROJECT_TYPES and a page in app/pages/<prefix>/[slug].vue.
export const TYPE_PREFIX: Record<ProjectType, string> = {
  mod: 'mod',
  plugin: 'plugin',
  modpack: 'pack',
  shader: 'shader',
  resourcepack: 'resourcepack',
  datapack: 'datapack',
  schematic: 'schematic',
  server: 'server',
  addon: 'addon',
  cosmetic: 'decorations',
}

export const VERSION_CHANNELS = ['release', 'beta', 'alpha'] as const
export type VersionChannel = typeof VERSION_CHANNELS[number]

export const PROJECT_STATUSES = [
  'draft',
  'pending',
  'published',
  'unlisted',
  'private',
  'archived',
  'rejected',
  'removed',
] as const
export type ProjectStatus = typeof PROJECT_STATUSES[number]

// Two different questions, and conflating them is how an unlisted project ends
// up in a sitemap.
//
// LISTED  — may appear in search, listings, facets, the sitemap and feeds.
// LINKABLE — may be opened by anyone holding the address.
//
// Everything outside LINKABLE is 404 to anyone who does not own it.
export const LISTED_STATUSES: readonly ProjectStatus[] = ['published', 'archived']
export const LINKABLE_STATUSES: readonly ProjectStatus[] = ['published', 'archived', 'unlisted']

export function isProjectStatus(value: unknown): value is ProjectStatus {
  return PROJECT_STATUSES.includes(value as ProjectStatus)
}

// What the author asks for. The status is where the project actually is, which
// is not the same thing until a moderator agrees — a project can sit in `draft`
// for a week while its author intends it to end up public.
export const VISIBILITIES = ['public', 'unlisted', 'private'] as const
export type Visibility = typeof VISIBILITIES[number]

// Where each choice lands once it is approved. Private is the exception: it is
// never visible to anybody else, so there is nothing for a moderator to look at
// and it goes straight there.
export const VISIBILITY_STATUS: Record<Visibility, ProjectStatus> = {
  public: 'published',
  unlisted: 'unlisted',
  private: 'private',
}

export function isVisibility(value: unknown): value is Visibility {
  return VISIBILITIES.includes(value as Visibility)
}

export function needsReview(visibility: Visibility): boolean {
  return visibility !== 'private'
}

// The status a new project starts in. Anything heading for other people's eyes
// starts as a draft its author still has to submit.
export function initialStatus(visibility: Visibility): ProjectStatus {
  return visibility === 'private' ? 'private' : 'draft'
}

// Statuses a moderator has already said yes to.
export const APPROVED_STATUSES: readonly string[] = ['published', 'unlisted']

// What changing the visibility does to a project that already exists. Split out
// because the interesting part is not the SQL: an approved project may move
// between listed and unlisted on its own — unlisting is narrower, and putting
// back something already reviewed is not a new decision — while anything else
// goes back to being a draft and waits its turn.
export function applyVisibility(
  status: string,
  requested: string,
  visibility: Visibility,
  approved = false,
): { status: string, requested: string } {
  const kept = requested === 'unlisted' ? 'unlisted' : 'published'
  if (visibility === 'private') return { status: 'private', requested: kept }

  const target = VISIBILITY_STATUS[visibility]

  if (APPROVED_STATUSES.includes(status) || (status === 'private' && approved)) {
    return { status: target, requested: target }
  }

  // A submission already in the queue keeps its place; a removed or archived
  // project is not somewhere its author can leave by editing a form.
  if (status === 'pending' || status === 'removed' || status === 'archived') {
    return { status, requested: target }
  }

  return { status: 'draft', requested: target }
}

// Reading it back the other way, for a form that has to show what was chosen.
export function visibilityOf(status: string, requested: string): Visibility {
  if (status === 'private') return 'private'
  if (status === 'unlisted') return 'unlisted'
  if (status === 'published' || status === 'archived') return 'public'

  return isVisibility(requested) ? requested : 'public'
}

// The moderation queue. A draft is somebody still working; only a submission
// asks for a decision, which is why the two are separate states.
export const QUEUED_STATUSES: readonly ProjectStatus[] = ['pending']

// What an author may put into the queue. A rejected project goes back in once
// it has been fixed; a removed one does not requeue itself.
export const SUBMITTABLE_STATUSES: readonly ProjectStatus[] = ['draft', 'rejected']

export function isQueued(status: string): boolean {
  return QUEUED_STATUSES.includes(status as ProjectStatus)
}

export function approvalAfter(status: string, approved: number | null, now: number): number | null {
  if (APPROVED_STATUSES.includes(status)) return approved ?? now
  if (status === 'rejected' || status === 'removed') return null
  return approved
}

export function isSubmittable(status: string): boolean {
  return SUBMITTABLE_STATUSES.includes(status as ProjectStatus)
}

export function isListed(status: string): boolean {
  return LISTED_STATUSES.includes(status as ProjectStatus)
}

export function isLinkable(status: string): boolean {
  return LINKABLE_STATUSES.includes(status as ProjectStatus)
}

export const DEPENDENCY_KINDS = ['required', 'optional', 'incompatible', 'embedded'] as const
export type DependencyKind = typeof DEPENDENCY_KINDS[number]

// Registry: licences offered in the form. SPDX identifiers except for 'ARR',
// which SPDX has no code for and which is the most common choice in Minecraft
// modding. Anything outside the list goes in as 'other' with project.license_url.
export const LICENSES = [
  'MIT',
  'Apache-2.0',
  'LGPL-3.0-only',
  'LGPL-2.1-only',
  'GPL-3.0-only',
  'MPL-2.0',
  'BSD-3-Clause',
  'ISC',
  'Zlib',
  'Unlicense',
  'CC0-1.0',
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
  'CC-BY-NC-SA-4.0',
  'ARR',
  'other',
] as const
export const LICENSE_LATER_EDITIONS = {
  'LGPL-3.0-only': 'LGPL-3.0-or-later',
  'LGPL-2.1-only': 'LGPL-2.1-or-later',
  'GPL-3.0-only': 'GPL-3.0-or-later',
} as const

const LATER_EDITION_LICENSES = Object.values(LICENSE_LATER_EDITIONS)
const VALID_LICENSES: readonly string[] = [...LICENSES, ...LATER_EDITION_LICENSES]
export type License = typeof LICENSES[number] | typeof LATER_EDITION_LICENSES[number]

// What the "open source" filter means: licences the OSI has approved. The
// Creative Commons ones are open but not software licences, so they stay out.
export const OSI_LICENSES: readonly License[] = [
  'MIT', 'Apache-2.0', 'LGPL-3.0-only', 'LGPL-2.1-only', 'GPL-3.0-only',
  'MPL-2.0', 'BSD-3-Clause', 'ISC', 'Zlib', 'Unlicense',
  ...LATER_EDITION_LICENSES,
]

export function isProjectType(value: unknown): value is ProjectType {
  return PROJECT_TYPES.includes(value as ProjectType)
}

export function isLauncherType(value: unknown): boolean {
  return LAUNCHER_TYPES.includes(value as ProjectType)
}

// A server is an address, not a file: it has no versions, no licence and no
// client or server side.
export function hasVersions(type: unknown): boolean {
  return type !== 'server'
}

export function isVersionChannel(value: unknown): value is VersionChannel {
  return VERSION_CHANNELS.includes(value as VersionChannel)
}

export function isLicense(value: unknown): value is License {
  return typeof value === 'string' && VALID_LICENSES.includes(value)
}

export const SOURCE_HOSTS: readonly string[] = ['github.com', 'gitlab.com', 'codeberg.org']

export const LICENSE_PROBLEMS = ['license-required', 'license-url-required', 'source-required'] as const
export type LicenseProblem = typeof LICENSE_PROBLEMS[number]

export function needsSource(license: unknown): boolean {
  return isLicense(license) && license !== 'ARR' && license !== 'other'
}

export function isSourceUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value.trim())
    const [owner, repo] = url.pathname.split('/').filter(Boolean)
    return url.protocol === 'https:'
      && SOURCE_HOSTS.includes(url.hostname.replace(/^www\./, ''))
      && Boolean(owner && repo)
  }
  catch {
    return false
  }
}

export function licenseProblem(input: {
  license?: unknown
  licenseUrl?: unknown
  links?: Record<string, unknown> | null
}): LicenseProblem | null {
  if (!isLicense(input.license)) return 'license-required'
  if (input.license === 'other' && !(typeof input.licenseUrl === 'string' && input.licenseUrl.trim())) {
    return 'license-url-required'
  }
  if (needsSource(input.license) && !isSourceUrl(input.links?.source)) return 'source-required'
  return null
}

export function projectPath(type: ProjectType, slug: string): string {
  return `/${TYPE_PREFIX[type]}/${slug}`
}

// The front row of a project's categories. Three is what fits on a card without
// the list becoming the card.
export const MAX_FEATURED_CATEGORIES = 3

export const ENVIRONMENTS = ['client', 'server'] as const
export type Environment = typeof ENVIRONMENTS[number]

// Registry: types whose categories the catalog filters show under several
// headings, the way Modrinth splits them. A group listed here is also what the
// type offers in CATEGORIES. To add a heading: a key here and a
// catalog.filter.groups.<key> string per locale.
export const CATEGORY_GROUPS: Partial<Record<ProjectType, Record<string, readonly string[]>>> = {
  resourcepack: {
    categories: ['combat', 'decoration', 'realistic', 'simplistic', 'themed', 'tweaks', 'vanilla-like'],
    features: ['audio', 'blocks', 'entities', 'environment', 'equipment', 'fonts', 'gui', 'items', 'locale', 'models'],
    resolutions: ['8x-', '16x', '32x', '48x', '64x', '128x', '256x', '512x+'],
  },
  shader: {
    categories: ['cartoon', 'fantasy', 'realistic', 'semi-realistic', 'vanilla-like'],
    features: ['atmosphere', 'bloom', 'colored-lighting', 'foliage', 'path-tracing', 'pbr', 'performance', 'reflections', 'shadows'],
    performance: ['potato', 'low', 'medium', 'high', 'screenshot'],
  },
  server: {
    gameplay: [
      'anarchy', 'battle-royale', 'bedwars', 'factions', 'gens', 'kitpvp', 'lifesteal', 'minigames', 'oneblock',
      'parkour', 'prison', 'racing', 'rpg', 'skyblock', 'towns', 'vanilla-like',
    ],
    features: [
      'bosses', 'classes', 'custom-content', 'dungeons', 'economy', 'media', 'personal-worlds', 'plots', 'pokemon',
      'pve', 'pvp', 'questing', 'teams',
    ],
    meta: [
      'adventure-mode', 'creative-mode', 'hardcore-mode', 'survival-mode', 'crossplay', 'keep-inventory', 'network',
      'offline-mode', 'whitelisted', 'world-resets',
    ],
    community: ['competitive', 'creator-community', 'mmo', 'recording-smp', 'roleplay', 'smp', 'social', 'technical'],
  },
}

const grouped = (type: ProjectType) => Object.values(CATEGORY_GROUPS[type] ?? {}).flat()

// Registry: the categories offered per project type. Adding one is a line here
// (or in CATEGORY_GROUPS) plus a translation under catalog.categoryNames.
export const CATEGORIES: Record<ProjectType, readonly string[]> = {
  cosmetic: ['head', 'back', 'tail', 'companion', 'particles', 'animation'],
  mod: [
    'adventure', 'cursed', 'decoration', 'economy', 'equipment', 'food',
    'game-mechanics', 'library', 'magic', 'management', 'minigame', 'mobs',
    'optimization', 'social', 'storage', 'technology', 'transportation', 'utility',
  ],
  modpack: [
    'adventure', 'challenging', 'combat', 'kitchen-sink', 'lightweight',
    'magic', 'multiplayer', 'optimization', 'quests', 'technology',
  ],
  resourcepack: grouped('resourcepack'),
  shader: grouped('shader'),
  server: grouped('server'),
  datapack: [
    'adventure', 'decoration', 'equipment', 'game-mechanics', 'magic', 'minigame',
    'mobs', 'technology', 'tweaks', 'utility', 'worldgen',
  ],
  schematic: [
    'base', 'farm', 'house', 'interior', 'landscape', 'medieval', 'modern',
    'redstone', 'ship', 'statue', 'storage', 'tower', 'transport',
  ],
  plugin: [
    'admin-tools', 'anti-grief', 'chat', 'economy', 'game-mechanics', 'library',
    'minigame', 'moderation', 'permissions', 'protection', 'social',
    'teleportation', 'utility', 'world-management', 'worldgen',
  ],
  addon: [
    'appearance', 'instances', 'integrations', 'library', 'locale', 'social', 'theme', 'utility',
  ],
}

export function isEnvironment(value: unknown): value is Environment {
  return ENVIRONMENTS.includes(value as Environment)
}

export function categoriesFor(type: ProjectType): readonly string[] {
  return CATEGORIES[type] ?? []
}

// Registry: loader -> the project types it makes a project a member of. A jar
// can carry descriptors for several platforms at once, and such a project
// belongs in every listing those platforms belong to — a plugin that also ships
// a Fabric descriptor is findable under both.
//
// The type column stays single and decides the canonical URL; membership of a
// listing is derived from here.
export const LOADER_TYPES: Record<string, ProjectType[]> = {
  fabric: ['mod'],
  quilt: ['mod'],
  forge: ['mod'],
  neoforge: ['mod'],
  modloader: ['mod'],
  babric: ['mod'],
  rift: ['mod'],
  nilloader: ['mod'],
  ornithe: ['mod'],
  liteloader: ['mod'],
  'legacy-fabric': ['mod'],
  'java-agent': ['mod'],
  bukkit: ['plugin'],
  spigot: ['plugin'],
  paper: ['plugin'],
  purpur: ['plugin'],
  folia: ['plugin'],
  sponge: ['plugin'],
  bungeecord: ['plugin'],
  velocity: ['plugin'],
  waterfall: ['plugin'],
  geyser: ['plugin'],
  iris: ['shader'],
  optifine: ['shader'],
  canvas: ['shader'],
  vanilla: ['shader'],
  minecraft: ['resourcepack'],
  datapack: ['datapack'],
  litematic: ['schematic'],
  sponge_schematic: ['schematic'],
  structure: ['schematic'],
  mcedit: ['schematic'],
}

export function loadersForType(type: ProjectType): string[] {
  return Object.entries(LOADER_TYPES)
    .filter(([, types]) => types.includes(type))
    .map(([loader]) => loader)
}

// Only jars move between listings: a mod that also ships a Paper descriptor is
// a plugin too. A modpack or a shader naming Fabric is still not a mod.
export const CROSS_LISTED_TYPES: readonly ProjectType[] = ['mod', 'plugin', 'datapack']

export function crossListedLoaders(type: ProjectType): string[] {
  return CROSS_LISTED_TYPES.includes(type) ? loadersForType(type) : []
}
