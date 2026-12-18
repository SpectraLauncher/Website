import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import { testPostgres } from '../helpers/postgres'

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('owner hands out roles over HTTP', () => {
  const server = createServer()
  let base = ''
  let pool: pg.Pool
  let close = async () => {}

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...roles, ...db })) vi.stubGlobal(name, fn)
    for (const name of ['defineEventHandler', 'readBody', 'createError', 'getRouterParam', 'getHeader']) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('requireUser', async (event: unknown) => {
      const id = h3.getHeader(event, 'x-user')
      const user = id && await db.one('SELECT id, username, role FROM "user" WHERE id = $1', [id])
      if (!user) throw h3.createError({ statusCode: 401, statusMessage: 'sign in' })
      return user
    })
    const admin = await import('../../server/utils/admin')
    const invites = await import('../../server/utils/staff-invites')
    const audit = await import('../../server/utils/audit')
    for (const [name, fn] of Object.entries({ ...admin, ...invites, ...audit })) vi.stubGlobal(name, fn)

    await pool.query('CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, role TEXT); CREATE TABLE session (id TEXT PRIMARY KEY, "userId" TEXT NOT NULL)')
    await (await import('../../server/utils/schema-staff')).ensureStaffSchema()
    await (await import('../../server/utils/schema-audit')).ensureAuditSchema()

    const router = h3.createRouter()
    router.patch('/users/:id/role', (await import('../../server/api/admin/users/[id]/role.patch')).default)
    const app = h3.createApp()
    app.use(router)
    server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as any).port}`
  }, 60_000)

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()))
    vi.unstubAllGlobals()
    await close()
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE staff_action, staff_invite, session, "user" CASCADE')
    await pool.query(`INSERT INTO "user"(id, username, role) VALUES
      ('owner', 'owner', 'owner'), ('owner2', 'owner2', 'owner'), ('admin', 'admin', 'admin'),
      ('mod', 'mod', 'moderator'), ('player', 'player', NULL)`)
    await pool.query(`INSERT INTO session(id, "userId") VALUES ('s-admin', 'admin'), ('s-player', 'player')`)
  })

  const patch = (target: string, role: unknown, as?: string) => fetch(`${base}/users/${target}/role`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...(as ? { 'x-user': as } : {}) },
    body: JSON.stringify({ role }),
  })
  const roleOf = async (id: string) => (await pool.query('SELECT role FROM "user" WHERE id = $1', [id])).rows[0]?.role ?? null

  it('answers 404 to everybody below the owner and changes nothing', async () => {
    expect((await patch('player', 'admin')).status).toBe(401)
    for (const as of ['player', 'mod', 'admin']) expect((await patch('player', 'admin', as)).status, as).toBe(404)
    expect(await roleOf('player')).toBeNull()
  })

  it('grants a role, logs it and closes an open invitation that would overwrite it', async () => {
    await pool.query(`INSERT INTO staff_invite(id, user_id, role, inviter, created, expires) VALUES ('i1', 'player', 'admin', 'owner', 1, $1)`, [Date.now() + 60_000])
    expect((await patch('player', 'moderator', 'owner')).status).toBe(200)
    expect(await roleOf('player')).toBe('moderator')
    expect((await pool.query(`SELECT status FROM staff_invite WHERE id = 'i1'`)).rows[0].status).toBe('revoked')
    expect((await pool.query(`SELECT action, actor_id, meta FROM staff_action`)).rows).toEqual([
      { action: 'role.grant', actor_id: 'owner', meta: { from: null, to: 'moderator' } },
    ])
    expect((await pool.query(`SELECT 1 FROM session WHERE "userId" = 'player'`)).rowCount).toBe(1)
  })

  it('signs a demoted account out and records the revoke', async () => {
    expect((await patch('admin', 'moderator', 'owner')).status).toBe(200)
    expect((await pool.query(`SELECT 1 FROM session WHERE "userId" = 'admin'`)).rowCount).toBe(0)
    expect((await patch('admin', '', 'owner')).status).toBe(200)
    expect(await roleOf('admin')).toBeNull()
    expect((await pool.query(`SELECT action FROM staff_action ORDER BY created, action`)).rows.map(r => r.action)).toEqual(['role.grant', 'role.revoke'])
  })

  it('keeps the owners: none demotes another, the last one cannot step down', async () => {
    expect((await patch('owner2', 'admin', 'owner')).status).toBe(409)
    expect((await patch('owner2', 'admin', 'owner2')).status).toBe(200)
    expect((await patch('owner', null, 'owner')).status).toBe(409)
    expect(await roleOf('owner')).toBe('owner')
  })

  it('refuses a role that does not exist', async () => {
    expect((await patch('player', 'superuser', 'owner')).status).toBe(400)
    expect((await patch('nobody', 'admin', 'owner')).status).toBe(404)
  })
})
