import type { CatalogVersion } from '~/types/catalog'

export function clientDownload(version: CatalogVersion | null | undefined) {
  const files = version?.files.filter(file => !file.serverPack && file.url !== null) ?? []
  return files.find(file => file.primary) ?? files[0] ?? null
}

export function serverDownload(version: CatalogVersion | null | undefined) {
  return version?.files.find(file => file.serverPack && file.url !== null) ?? null
}
