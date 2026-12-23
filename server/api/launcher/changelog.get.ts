import { LAUNCHER_REPO_URL } from '../../../shared/utils/launcher-links'
import { launcherReleases, type GithubRelease } from '../../../shared/utils/launcher-releases'

const RELEASES = `${LAUNCHER_REPO_URL.replace('github.com', 'api.github.com/repos')}/releases?per_page=100`

// Throws instead of returning an empty list: a failed answer is not cached, so the next visitor tries again.
export default defineCachedEventHandler(async () => {
  const list = await $fetch<GithubRelease[]>(RELEASES, { headers: { Accept: 'application/vnd.github+json' }, timeout: 10_000 })
    .catch(() => { throw createError({ statusCode: 502, statusMessage: 'The release list is not available' }) })
  return launcherReleases(list)
}, { maxAge: 30 * 60, name: 'launcher-changelog', getKey: () => 'releases' })
