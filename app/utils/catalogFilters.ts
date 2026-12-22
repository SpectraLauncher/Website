import { CATEGORY_GROUPS, categoriesFor, loadersForType, type ProjectType } from '~~/shared/utils/catalog-types'
import { DISCLOSURE_KEYS, DISCLOSURES } from '~~/shared/utils/disclosures'

export type FilterCard = 'compatibility' | 'content' | 'advanced'

export interface FilterSection {
  key: string
  card: FilterCard
  title: string
  options: readonly string[]
  /** Query-string key a picked option goes into; absent when it can only be excluded. */
  include?: string
  /** Query-string key an excluded option goes into; absent when it cannot be excluded. */
  exclude?: string
  labelKey?: string
  marks?: 'loader'
  icons?: Record<string, string>
  kind?: 'versions' | 'project'
}

// Proxies rather than plugins: they get a heading of their own, as on Modrinth.
const PLUGIN_PLATFORMS = ['bungeecord', 'velocity', 'waterfall', 'geyser']

const ENVIRONMENT_TYPES: readonly ProjectType[] = ['mod', 'modpack']

// Every query-string key the sidebar writes, and what the search API calls it.
// Keys sharing an API name are merged.
export const FILTER_PARAMS: Record<string, string> = {
  v: 'gameVersions',
  l: 'loaders',
  nl: 'notLoaders',
  e: 'environment',
  c: 'categories',
  nc: 'notCategories',
  r: 'anyCategories',
  nr: 'notCategories',
  dep: 'dependsOn',
  nd: 'notDisclosures',
  os: 'openSource',
  nos: 'openSource',
  mg: 'modgradePassed',
}

const DISCLOSURE_ICONS: Record<string, string> = Object.fromEntries(DISCLOSURE_KEYS.map(key => [key, DISCLOSURES[key].icon]))

export function filterSections(type?: ProjectType): FilterSection[] {
  const sections: FilterSection[] = []

  if (type !== 'addon') {
    sections.push({ key: 'gameVersions', card: 'compatibility', title: 'catalog.filter.gameVersion', options: [], include: 'v', kind: 'versions' })
  }

  const loaders = type ? loadersForType(type === 'modpack' ? 'mod' : type) : []
  const platforms = type === 'plugin' ? loaders.filter(l => PLUGIN_PLATFORMS.includes(l)) : []
  const own = loaders.filter(l => !platforms.includes(l))
  if (own.length > 1) {
    sections.push({
      key: 'loaders',
      card: 'compatibility',
      title: type === 'schematic' ? 'catalog.filter.format' : 'catalog.filter.loader',
      options: own,
      include: 'l',
      exclude: 'nl',
      labelKey: 'catalog.loaderNames',
      marks: 'loader',
    })
  }
  if (platforms.length) {
    sections.push({ key: 'platforms', card: 'compatibility', title: 'catalog.filter.platform', options: platforms, include: 'l', exclude: 'nl', labelKey: 'catalog.loaderNames', marks: 'loader' })
  }

  if (type && ENVIRONMENT_TYPES.includes(type)) {
    sections.push({
      key: 'environment', card: 'compatibility', title: 'catalog.environment',
      options: ['client', 'server'], include: 'e', labelKey: 'catalog.environments',
      icons: { client: 'i-uil-desktop', server: 'i-uil-server' },
    })
  }

  const groups = type ? (CATEGORY_GROUPS[type] ?? { categories: categoriesFor(type) }) : {}
  for (const [group, options] of Object.entries(groups)) {
    if (!options.length) continue
    // A pack has one resolution, so picking two means either, not both.
    const anyOf = group === 'resolutions'
    sections.push({
      key: `category-${group}`,
      card: 'content',
      title: `catalog.filter.groups.${group}`,
      options,
      include: anyOf ? 'r' : 'c',
      exclude: anyOf ? 'nr' : 'nc',
      labelKey: 'catalog.categoryNames',
    })
  }

  sections.push({
    key: 'dependsOn',
    card: 'content',
    title: type === 'modpack' ? 'catalog.filter.includedContent' : 'catalog.filter.dependsOn',
    options: [],
    include: 'dep',
    kind: 'project',
  })

  sections.push(
    { key: 'openSource', card: 'advanced', title: 'catalog.filter.projectDetails', options: ['open_source'], include: 'os', exclude: 'nos', labelKey: 'catalog.filter' },
    { key: 'modgrade', card: 'advanced', title: 'catalog.filter.security', options: ['modgrade_passed'], include: 'mg', labelKey: 'catalog.filter', icons: { modgrade_passed: 'i-uil-shield-check' } },
    { key: 'disclosures', card: 'advanced', title: 'catalog.filter.disclosures', options: DISCLOSURE_KEYS, exclude: 'nd', labelKey: 'disclosures', icons: DISCLOSURE_ICONS },
  )

  return sections
}

export function filterKeys(sections: FilterSection[]): string[] {
  return [...new Set(sections.flatMap(s => [s.include, s.exclude].filter((k): k is string => !!k)))]
}

export function searchFilters(picked: Record<string, string[]>): Record<string, string> {
  const merged: Record<string, string[]> = {}
  for (const [key, values] of Object.entries(picked)) {
    const name = FILTER_PARAMS[key]
    if (!name || !values.length) continue
    merged[name] = [...merged[name] ?? [], ...values]
  }

  const out = Object.fromEntries(Object.entries(merged).map(([name, values]) => [name, values.join(',')]))
  if (picked.os?.length) out.openSource = 'true'
  else if (picked.nos?.length) out.openSource = 'false'
  else delete out.openSource
  if (picked.mg?.includes('modgrade_passed')) out.modgradePassed = 'true'
  else delete out.modgradePassed
  return out
}

export type ChipState = 'off' | 'included' | 'excluded'

export function chipState(section: FilterSection, picked: Record<string, string[]>, option: string): ChipState {
  if (section.include && picked[section.include]?.includes(option)) return 'included'
  if (section.exclude && picked[section.exclude]?.includes(option)) return 'excluded'
  return 'off'
}

/** Plain click: on, or off again. A chip that can only be excluded toggles its exclusion. */
export function toggleChip(section: FilterSection, picked: Record<string, string[]>, option: string, exclude = false) {
  const target = exclude || !section.include ? section.exclude : section.include
  const other = target === section.include ? section.exclude : section.include
  if (!target) return
  const on = picked[target]?.includes(option)
  picked[target] = on ? picked[target]!.filter(v => v !== option) : [...picked[target] ?? [], option]
  if (other) picked[other] = (picked[other] ?? []).filter(v => v !== option)
}
