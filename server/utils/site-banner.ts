import { exec, one } from './db'
import { type BannerSettings, DEFAULT_BANNER, parseBanner } from '../../shared/utils/site-banner'

const BANNER_KEY = 'banner'

export async function siteBanner(): Promise<BannerSettings> {
  const row = await one<{ value: unknown }>(
    'SELECT value FROM platform_setting WHERE key = $1', [BANNER_KEY])

  if (!row) return DEFAULT_BANNER
  return parseBanner(row.value) ?? { ...DEFAULT_BANNER, enabled: false }
}

export async function saveSiteBanner(banner: BannerSettings): Promise<void> {
  await exec(
    `INSERT INTO platform_setting (key, value, updated) VALUES ($1, $2, $3)
     ON CONFLICT (key) DO UPDATE SET value = $2, updated = $3`,
    [BANNER_KEY, JSON.stringify(banner), Date.now()],
  )
}
