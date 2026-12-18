import { isActiveType, projectPath } from '../../shared/utils/catalog-types'
import { q } from './db'
import { idsQuery, importTypeOf, modrinthGet, type ModrinthCollection, type ModrinthOrganization, type ModrinthProject } from './modrinth-api'

interface TeamMember { user: { id: string }, is_owner?: boolean, accepted?: boolean }
type WithTeam = ModrinthProject & { team: string }

/** Only the owner of a project, or an owner of the organization holding it, may bring it over. */
export function ownsProject(project: WithTeam, me: string, teams: Map<string, TeamMember[]>, orgs: ModrinthOrganization[]): boolean {
  if (teams.get(project.team)?.some(member => member.user.id === me && member.is_owner)) return true
  const org = project.organization ? orgs.find(entry => entry.id === project.organization) : null
  return Boolean(org?.members.some(member => member.user.id === me && member.is_owner))
}

export async function importableFor(token: string) {
  const me = await modrinthGet<{ id: string, username: string }>('/v2/user', token)
  if (!me) throw createError({ statusCode: 409, statusMessage: 'connect your Modrinth account again' })

  const [all, collections] = await Promise.all([
    modrinthGet<{ projects: { id: string }[], organizations: ModrinthOrganization[] }>(`/v3/user/${me.id}/all-projects`, token),
    modrinthGet<ModrinthCollection[]>(`/v3/user/${me.id}/collections`, token),
  ])
  const orgs = all?.organizations ?? []
  const ids = (all?.projects ?? []).map(project => project.id)
  const projects = ids.length ? await modrinthGet<WithTeam[]>(`/v2/projects?ids=${idsQuery(ids)}`, token) ?? [] : []
  const teamIds = [...new Set(projects.map(project => project.team))]
  const teamList = teamIds.length ? await modrinthGet<TeamMember[][]>(`/v3/teams?ids=${idsQuery(teamIds)}`, token) ?? [] : []
  const teams = new Map(teamIds.map((id, index) => [id, teamList[index] ?? []]))

  const linked = await linksFor([...projects.map(p => p.id), ...orgs.map(o => o.id), ...(collections ?? []).map(c => c.id)])

  return {
    account: { id: me.id, username: me.username },
    projects: projects.map((project) => {
      const type = importTypeOf(project)
      return {
        id: project.id,
        slug: project.slug,
        title: project.title,
        summary: project.description,
        icon: project.icon_url,
        status: project.status,
        organization: project.organization ?? null,
        versions: project.versions.length,
        type,
        owned: ownsProject(project, me.id, teams, orgs),
        supported: Boolean(type && isActiveType(type)),
        local: linked.get(project.id) ?? null,
      }
    }),
    organizations: orgs.map(org => ({
      id: org.id,
      slug: org.slug,
      name: org.name,
      icon: org.icon_url,
      owned: org.members.some(member => member.user.id === me.id && member.is_owner),
      local: linked.get(org.id) ?? null,
    })),
    collections: (collections ?? []).map(collection => ({
      id: collection.id,
      name: collection.name,
      icon: collection.icon_url,
      projects: collection.projects.length,
      local: linked.get(collection.id) ?? null,
    })),
  }
}

/** Where each already imported Modrinth id lives here. */
export async function linksFor(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map()
  const rows = await q<{ modrinth_id: string, type: string | null, slug: string | null, org_slug: string | null, collection_id: string | null }>(
    `SELECT l.modrinth_id, p.type, p.slug, o.slug AS org_slug, l.collection_id
     FROM modrinth_link l
     LEFT JOIN project p ON p.id = l.project_id
     LEFT JOIN organization o ON o.id = l.org_id
     WHERE l.modrinth_id = ANY($1)`, [ids])
  return new Map(rows.map(row => [row.modrinth_id,
    row.slug ? projectPath(row.type as never, row.slug) : row.org_slug ? `/org/${row.org_slug}` : `/collection/${row.collection_id}`]))
}
