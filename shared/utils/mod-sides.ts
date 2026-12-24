export const MOD_SIDES = ['client', 'server', 'both'] as const
export type ModSide = typeof MOD_SIDES[number]

export interface ModSideRow {
  id: string
  name: string
  side: ModSide
  modrinth: string | null
  updated: number
}

export const MOD_SIDE_SOURCES = ['modrinth', 'spectra'] as const
export type ModSideSource = typeof MOD_SIDE_SOURCES[number]

/** A mod in one of the catalogs, with what its page says about sides. */
export interface ModSideHit {
  project: string
  name: string
  icon: string | null
  client: string
  server: string
  /** Known up front only for mods in our own catalog. */
  ids: string[]
}

export const isModSide = (value: unknown): value is ModSide => MOD_SIDES.includes(value as ModSide)

export function cleanModId(value: unknown): string | null {
  const id = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return /^[a-z0-9][a-z0-9_.-]{0,63}$/.test(id) ? id : null
}
