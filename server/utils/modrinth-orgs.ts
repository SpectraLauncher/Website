import type { H3Event } from 'h3'
import { saveProjectImage } from './catalog-images'
import { exec, one, q } from './db'
import { newId } from './ids'
import { modrinthDownload, modrinthGet, type ModrinthOrganization } from './modrinth-api'
import { link, linksFor } from './modrinth-import'

const INVITE_TTL_MS = 7 * 24 * 3600_000

export type OrgImport =
  | { id: string, status: 'imported' | 'already', path: string, invited?: number }
  | { id: string, status: 'refused', reason: string }

/** A Modrinth role says nothing we can map; the owner's hand becomes an admin here, the rest members. */
export const roleFor = (member: ModrinthOrganization['members'][number]) => (member.is_owner ? 'admin' : 'member')

async function freeOrgSlug(wanted: string): Promise<string> {
  const base = wanted.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'org'
  for (const slug of [base, ...Array.from({ length: 8 }, (_, i) => `${base}-${i + 2}`)]) {
    if (!await one('SELECT 1 FROM organization WHERE lower(slug) = $1', [slug])) return slug
  }
  return `${base}-${newId().slice(0, 6).toLowerCase()}`
}

export async function importOrganization(event: H3Event, user: { id: string }, token: string, modrinthId: string): Promise<OrgImport> {
  const org = await modrinthGet<ModrinthOrganization>(`/v3/organization/${encodeURIComponent(modrinthId)}`, token)
  if (!org) return { id: modrinthId, status: 'refused', reason: 'not found on Modrinth' }
  const linked = (await linksFor([org.id])).get(org.id)
  if (linked) return { id: org.id, status: 'already', path: linked }

  const me = await modrinthGet<{ id: string }>('/v2/user', token)
  if (!me || !org.members.some(member => member.user.id === me.id && member.is_owner)) {
    return { id: org.id, status: 'refused', reason: 'only the owner on Modrinth can import it' }
  }

  // Through better-auth, as the create form does: it owns these tables and the
  // ceiling on how many organizations an account may start.
  const created = await useAuth().api.createOrganization({
    body: { name: org.name.slice(0, 120), slug: await freeOrgSlug(org.slug) },
    headers: event.headers,
  }) as { id: string, slug: string } | null
  if (!created) return { id: org.id, status: 'refused', reason: 'could not create the organization' }

  await exec('UPDATE organization SET metadata = $2 WHERE id = $1',
    [created.id, JSON.stringify({ summary: org.description.slice(0, 400), description: '', links: {} })])
  await link(org.id, { org: created.id }, user.id)

  if (org.icon_url) {
    try {
      const logo = await saveProjectImage(await modrinthDownload(org.icon_url, 2 * 1024 * 1024), {
        key: `orgs/${created.id}.webp`, size: 256, maxBytes: 2 * 1024 * 1024, context: 'organization', ownerId: user.id, subjectId: created.id,
      })
      await exec('UPDATE organization SET logo = $2 WHERE id = $1', [created.id, logo])
    }
    catch (error) { console.warn('[modrinth import] org logo', created.id, error) }
  }

  let invited = 0
  for (const member of org.members) {
    if (member.user.id === me.id || member.accepted === false) continue
    await exec(`INSERT INTO modrinth_org_member (org_id, modrinth_user_id, role, inviter_id) VALUES ($1, $2, $3, $4)
      ON CONFLICT DO NOTHING`, [created.id, member.user.id, roleFor(member), user.id])
  }
  for (const account of await q<{ accountId: string, userId: string }>(
    `SELECT "accountId", "userId" FROM account WHERE "providerId" = 'modrinth' AND "accountId" = ANY($1)`,
    [org.members.map(member => member.user.id)])) {
    invited += await inviteWaiting(account.accountId, account.userId)
  }

  return { id: org.id, status: 'imported', path: `/org/${created.slug}`, invited }
}

/**
 * Turns the organizations a Modrinth account was waiting for into invitations to
 * the Spectra account it is now linked to. Written into better-auth's table
 * directly: there is no inviter session to call its API with when this runs.
 */
export async function inviteWaiting(modrinthUserId: string, userId: string): Promise<number> {
  const waiting = await q<{ org_id: string, role: string, inviter_id: string }>(
    'DELETE FROM modrinth_org_member WHERE modrinth_user_id = $1 RETURNING org_id, role, inviter_id', [modrinthUserId])
  const user = await one<{ email: string }>('SELECT email FROM "user" WHERE id = $1', [userId])
  if (!user) return 0

  let invited = 0
  for (const row of waiting) {
    const member = await one('SELECT 1 FROM member WHERE "organizationId" = $1 AND "userId" = $2', [row.org_id, userId])
    const pending = await one(`SELECT 1 FROM invitation WHERE "organizationId" = $1 AND lower(email) = lower($2) AND status = 'pending'`, [row.org_id, user.email])
    if (member || pending) continue
    await exec(`INSERT INTO invitation (id, "organizationId", email, role, status, "expiresAt", "createdAt", "inviterId")
      VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7)`,
    [newId(), row.org_id, user.email, row.role, new Date(Date.now() + INVITE_TTL_MS), new Date(), row.inviter_id])
    invited++
  }
  return invited
}
