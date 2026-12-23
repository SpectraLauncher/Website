
import { LAUNCHER_RELEASES_URL as RELEASES, LAUNCHER_REPO_URL } from '~~/shared/utils/launcher-links'

export interface LauncherDownloads {
  winInstaller: string
  winMsi: string
  macArm: string
  macIntel: string
  linuxAppImage: string
  linuxDeb: string
}

export interface LauncherVersion {
  version: string | null
  downloadUrl: string
  releasesUrl: string
  downloads: LauncherDownloads
}

const FALLBACK: LauncherVersion = {
  version: null,
  downloadUrl: RELEASES,
  releasesUrl: RELEASES,
  downloads: {
    winInstaller:  RELEASES,
    winMsi:        RELEASES,
    macArm:        RELEASES,
    macIntel:      RELEASES,
    linuxAppImage: RELEASES,
    linuxDeb:      RELEASES,
  }
}

export function useLauncherVersion() {
  return useFetch<LauncherVersion>('/api/version', {
    key: dataKeys.launcherVersion(),
    lazy: true,
    default: () => FALLBACK
  })
}

// The pages describe 1.4.0. Until it is the latest release, its features are marked as coming soon.
export function useLauncherSoon() {
  const { data } = useLauncherVersion()
  const { t } = useI18n()
  const badge = computed(() => data.value?.version?.startsWith('1.3.') ? t('launcherPage.soon') : '')
  const inline = computed(() => badge.value && ` (${badge.value.toLowerCase()})`)
  return { badge, inline }
}

export const GITHUB_REPO = LAUNCHER_REPO_URL
