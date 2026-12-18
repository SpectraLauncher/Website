import { createRequire } from 'node:module'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import * as types from '../../shared/utils/catalog-types'
import { testPostgres } from '../helpers/postgres'

vi.mock('../../server/utils/catalog-images', () => ({ saveProjectImage: async (_: unknown, o: { key: string }) => `https://r2/${o.key}` }))

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('importing organizations from Modrinth', () => {
  let pool: pg.Pool
  let close = async () => {}
  let orgs: typeof import('../../server/utils/modrinth-orgs')
  const http = globalThis.fetch
  let api: Record<string, unknown> = {}

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...roles, ...types, ...db })) vi.stubGlobal(name, fn)
    vi.stubGlobal('createError', h3.createError)
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL) => {
      const path = String(input).replace('https://api.modrinth.com', '')
      return path in api ? new Response(JSON.stringify(api[path])) : new Response('png')
    }))
    vi.stubGlobal('useAuth', () => ({ api: { createOrganization: async ({ body }: { body: { name: string, slug: string } }) => {
      const id = `org-${body.slug}`
      await pool.query(`INSERT INTO organization (id, name, slug) VALUES ($1, $2, $3)`, [id, body.name, body.slug])
      await pool.query(`INSERT INTO member (id, "organizationId", "userId", role) VALUES ($1, $2, 'author', 'owner')`, [`m-${id}`, id])
      return { id, slug: body.slug }
    } } }))

    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, email TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY);
      CREATE TABLE organization (id TEXT PRIMARY KEY, name TEXT, slug TEXT, logo TEXT, metadata TEXT);
      CREATE TABLE member (id TEXT PRIMARY KEY, "organizationId" TEXT, "userId" TEXT, role TEXT);
      CREATE TABLE invitation (id TEXT PRIMARY KEY, "organizationId" TEXT, email TEXT, role TEXT, status TEXT, "expiresAt" TIMESTAMPTZ, "createdAt" TIMESTAMPTZ, "inviterId" TEXT, "teamId" TEXT);
      CREATE TABLE account (id TEXT PRIMARY KEY, "providerId" TEXT, "accountId" TEXT, "userId" TEXT)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    await pool.query(`INSERT INTO "user"(id, username, email) VALUES ('author', 'author', 'a@x.pl'), ('friend', 'friend', 'f@x.pl'), ('late', 'late', 'l@x.pl')`)
    await pool.query(`INSERT INTO account (id, "providerId", "accountId", "userId") VALUES ('a1', 'modrinth', 'mr-author', 'author'), ('a2', 'modrinth', 'mr-friend', 'friend')`)
    orgs = await import('../../server/utils/modrinth-orgs')
  }, 60_000)

  afterAll(async () => {
    vi.unstubAllGlobals()
    globalThis.fetch = http
    await close()
  })

  let n = 0
  let id = ''
  beforeEach(() => {
    id = `O${++n}`
    api = {
      '/v2/user': { id: 'mr-author', username: 'author' },
      [`/v3/organization/${id}`]: {
        id, slug: `Studio ${n}`, name: 'Studio', description: 'We make mods', icon_url: `https://cdn.modrinth.com/data/${id}/icon.png`,
        members: [
          { user: { id: 'mr-author', username: 'author' }, role: 'Owner', is_owner: true, accepted: true },
          { user: { id: 'mr-friend', username: 'friend' }, role: 'Dev', is_owner: false, accepted: true },
          { user: { id: 'mr-late', username: 'late' }, role: 'Art', is_owner: false, accepted: true },
          { user: { id: 'mr-pending', username: 'pending' }, role: 'Art', is_owner: false, accepted: false },
        ],
      },
    }
  })

  const run = () => orgs.importOrganization({} as never, { id: 'author' }, 'mro_token', id)
  const invitations = async (org: string) => (await pool.query(`SELECT email, role, "inviterId" FROM invitation WHERE "organizationId" = $1 ORDER BY email`, [org])).rows

  it('creates the organization, keeps its logo and invites the members who linked Modrinth', async () => {
    const result = await run()
    expect(result).toEqual({ id, status: 'imported', path: `/org/studio-${n}`, invited: 1 })
    const org = `org-studio-${n}`
    expect((await pool.query('SELECT logo, metadata FROM organization WHERE id = $1', [org])).rows[0]).toEqual({
      logo: `https://r2/orgs/${org}.webp`, metadata: JSON.stringify({ summary: 'We make mods', description: '', links: {} }),
    })
    expect(await invitations(org)).toEqual([{ email: 'f@x.pl', role: 'member', inviterId: 'author' }])
    expect((await run()).status).toBe('already')
  })

  it('invites a member later, once they link Modrinth, and only once', async () => {
    await run()
    const org = `org-studio-${n}`
    expect(await orgs.inviteWaiting('mr-late', 'late')).toBeGreaterThan(0)
    expect(await orgs.inviteWaiting('mr-late', 'late')).toBe(0)
    expect((await invitations(org)).map(row => row.email)).toEqual(['f@x.pl', 'l@x.pl'])
    expect(await orgs.inviteWaiting('mr-pending', 'late')).toBe(0)
  })

  it('refuses anybody but an owner on Modrinth', async () => {
    api['/v2/user'] = { id: 'mr-friend', username: 'friend' }
    expect(await run()).toMatchObject({ status: 'refused' })
    expect((await pool.query(`SELECT 1 FROM organization WHERE slug = $1`, [`studio-${n}`])).rowCount).toBe(0)
  })
})
