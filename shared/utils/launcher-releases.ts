export interface GithubRelease {
  tag_name: string
  published_at: string | null
  html_url: string
  body: string | null
  draft: boolean
  prerelease: boolean
}

export interface LauncherRelease {
  version: string
  date: string | null
  url: string
  body: string
}

/** Stable launcher versions, newest first, without the download table and the emoji GitHub shows. */
export function launcherReleases(list: GithubRelease[]): LauncherRelease[] {
  return list
    .filter(release => !release.draft && !release.prerelease && /^v\d/.test(release.tag_name))
    .map(release => ({
      version: release.tag_name.slice(1),
      date: release.published_at,
      url: release.html_url,
      body: ((release.body ?? '').split(/^## .*What's Changed.*$/m)[1] ?? '')
        .replace(/^(#+) [^\p{L}\p{N}\r\n]+/gmu, '$1 ')
        .trim(),
    }))
    .filter(release => release.body)
}
