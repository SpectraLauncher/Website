import type { DiscordInsight, ModgradeInsight, RepositoryInsight } from '../../shared/utils/project-insights'

function webUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port ? url : null
  }
  catch { return null }
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

async function get(url: string) {
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'Spectra (https://usespectra.app)' },
      redirect: 'error', signal: AbortSignal.timeout(4_000),
    })
    if (response.ok) return { body: await response.json(), headers: response.headers }
  }
  catch { /* Each provider can be temporarily unavailable. */ }
  return null
}

async function listCount(url: string) {
  const result = await get(url)
  if (!Array.isArray(result?.body)) return null
  const total = result.headers.get('x-total')
  if (total && /^\d+$/.test(total)) return Number(total)
  const link = result.headers.get('link')
  const last = link?.match(/<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="last"/)
  return last ? Number(last[1]) : link ? null : result.body.length
}

export const repositoryInsight = defineCachedFunction(async (hostname: string, slug: string): Promise<RepositoryInsight> => {
  const url = `https://${hostname}/${slug}`
  if (hostname === 'gitlab.com') {
    const api = `https://gitlab.com/api/v4/projects/${encodeURIComponent(slug)}`
    const [repo, issues, pulls] = await Promise.all([
      get(api), listCount(`${api}/issues?state=opened&per_page=1`),
      listCount(`${api}/merge_requests?scope=all&state=opened&per_page=1`),
    ])
    return { url, stars: count(repo?.body?.star_count), forks: count(repo?.body?.forks_count), issues, pulls }
  }
  const api = hostname === 'github.com' ? `https://api.github.com/repos/${slug}` : `https://codeberg.org/api/v1/repos/${slug}`
  const [repo, githubPulls] = await Promise.all([
    get(api), hostname === 'github.com' ? listCount(`${api}/pulls?state=open&per_page=1`) : null,
  ])
  const total = count(repo?.body?.open_issues_count)
  const pulls = hostname === 'github.com' ? githubPulls : count(repo?.body?.open_pr_counter ?? repo?.body?.open_pr_count)
  const issues = hostname === 'github.com' ? total !== null && pulls !== null ? Math.max(0, total - pulls) : null : total
  return { url, stars: count(repo?.body?.stargazers_count ?? repo?.body?.stars_count), forks: count(repo?.body?.forks_count), issues, pulls }
}, { name: 'project-repository-insight', maxAge: 1800 })

export function projectRepository(value: string) {
  const url = webUrl(value)
  if (!url || !['github.com', 'gitlab.com', 'codeberg.org'].includes(url.hostname)) return null
  const segments = url.pathname.split('/').filter(Boolean)
  const marker = segments.indexOf('-')
  const repo = url.hostname === 'gitlab.com' ? segments.slice(0, marker === -1 ? undefined : marker) : segments.slice(0, 2)
  if (!repo.at(-1)) return null
  repo[repo.length - 1] = repo.at(-1)!.replace(/\.git$/, '')
  if (repo.length < 2 || repo.some(value => !/^(?!\.{1,2}$)[a-z0-9_.-]{1,100}$/i.test(value))) return null
  return { hostname: url.hostname, slug: repo.join('/') }
}

export function projectDiscordInvite(value: string) {
  const url = webUrl(value)
  if (!url) return null
  if (url.hostname === 'discord.gg') return /^\/([a-z0-9-]{2,64})\/?$/i.exec(url.pathname)?.[1] ?? null
  if (url.hostname === 'discord.com' || url.hostname === 'discordapp.com') {
    return /^\/invite\/([a-z0-9-]{2,64})\/?$/i.exec(url.pathname)?.[1] ?? null
  }
  return null
}

export const discordInsight = defineCachedFunction(async (invite: string): Promise<DiscordInsight> => {
  const result = await get(`https://discord.com/api/v10/invites/${encodeURIComponent(invite)}?with_counts=true`)
  const guild = result?.body?.guild
  const icon = typeof guild?.id === 'string' && /^\d+$/.test(guild.id) && typeof guild.icon === 'string' && /^(?:a_)?[a-f0-9]+$/i.test(guild.icon)
    ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=64` : null
  return {
    url: `https://discord.gg/${invite}`,
    name: typeof guild?.name === 'string' ? guild.name : null,
    description: typeof guild?.description === 'string' ? guild.description : null,
    icon,
    members: count(result?.body?.approximate_member_count),
    online: count(result?.body?.approximate_presence_count),
  }
}, { name: 'project-discord-insight', maxAge: 300 })

export const modgradeInsight = defineCachedFunction(async (platform: 'modrinth' | 'modrinth_slug' | 'curseforge_slug', id: string): Promise<ModgradeInsight | null> => {
  const result = await get(`https://modgrade.com/api/v1/projects?${platform}=${encodeURIComponent(id)}`)
  const project = result?.body?.results?.[0]?.project
  const url = typeof project?.url === 'string' ? webUrl(project.url) : null
  if (url?.hostname !== 'modgrade.com' || !['passed', 'warning', 'malware', 'not_checked'].includes(project.security)) return null
  const checkedAt = Date.parse(project.checked_at ?? '')
  return {
    url: url.href,
    title: typeof project.title === 'string' ? project.title : null,
    security: project.security,
    latest: count(project.coverage?.latest_files),
    checked: count(project.coverage?.checked),
    checkedAt: Number.isFinite(checkedAt) ? checkedAt : null,
  }
}, { name: 'project-modgrade-insight-v2', maxAge: 7200 })

const passedModrinthBatch = defineCachedFunction(async (ids: string[]): Promise<Record<string, string>> => {
  const result = await get(`https://modgrade.com/api/v1/projects?modrinth=${ids.map(encodeURIComponent).join(',')}`)
  if (!Array.isArray(result?.body?.results)) throw createError({ statusCode: 503, statusMessage: 'ModGrade results unavailable' })
  const passed: Record<string, string> = {}
  for (const entry of result.body.results) {
    const project = entry?.project
    const id = typeof entry?.query === 'string' ? entry.query.slice('modrinth:'.length) : ''
    if (entry?.found !== true || entry.query !== `modrinth:${id}` || !ids.includes(id)
      || project?.modrinth_id !== id || project.security !== 'passed') continue
    const url = typeof project.url === 'string' ? webUrl(project.url) : null
    if (url?.hostname === 'modgrade.com') passed[id] = url.href
  }
  return passed
}, { name: 'modgrade-passed-projects', maxAge: 600, getKey: ids => ids.join('-') })

export async function modgradePassedProjects(): Promise<Map<string, string>> {
  // Only projects with a confirmed Modrinth association and a mirrored latest
  // public version are eligible. Arbitrary project links and hashes stay out of this lookup.
  const linked = await q<{ project_id: string, modrinth_id: string }>(
    `SELECT p.id AS project_id, link.modrinth_id
     FROM modrinth_link link JOIN project p ON p.id = link.project_id
     JOIN LATERAL (
       SELECT id FROM version WHERE project_id = p.id AND NOT held AND NOT awaiting_scan
       ORDER BY created DESC, id DESC LIMIT 1
     ) latest ON TRUE
     JOIN modrinth_version mirrored ON mirrored.version_id = latest.id AND mirrored.modrinth_id IS NOT NULL
     WHERE p.status = ANY($1) AND link.modrinth_id ~ '^[A-Za-z0-9]{8}$'
     ORDER BY link.modrinth_id`, [LISTED_STATUSES])
  const matches = new Map<string, string>()
  for (let start = 0; start < linked.length; start += 100) {
    const batch = linked.slice(start, start + 100)
    const passed = await passedModrinthBatch(batch.map(row => row.modrinth_id))
    for (const row of batch) {
      if (passed[row.modrinth_id]) matches.set(row.project_id, passed[row.modrinth_id]!)
    }
  }
  return matches
}

export function externalCatalogProject(value: string): ['modrinth_slug' | 'curseforge_slug', string] | null {
  const url = webUrl(value)
  if (url?.hostname === 'modrinth.com') {
    const slug = /^\/(?:mod|plugin|modpack|shader|datapack|resourcepack|project)\/([a-z0-9_-]+)\/?$/i.exec(url.pathname)?.[1]
    if (slug) return ['modrinth_slug', slug]
  }
  if (url && ['www.curseforge.com', 'curseforge.com'].includes(url.hostname)) {
    const slug = /^\/minecraft\/(?:mc-mods|modpacks|bukkit-plugins|texture-packs|shaders|data-packs)\/([a-z0-9_-]+)\/?$/i.exec(url.pathname)?.[1]
    if (slug) return ['curseforge_slug', slug]
  }
  return null
}
