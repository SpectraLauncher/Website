import { createRequire } from 'node:module'
import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { testPostgres } from '../helpers/postgres'

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('the project limit', () => {
  let pool: pg.Pool
  let close = async () => {}
  let limits: typeof import('../../server/utils/account-limits')

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    vi.stubGlobal('createError', createRequire(require.resolve('nuxt/package.json'))('h3').createError)
    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, limits JSONB);
      CREATE TABLE project (id TEXT PRIMARY KEY, owner_id TEXT, type TEXT)`)
    await pool.query(`INSERT INTO "user" (id, limits) VALUES ('staff', '{"projects": 2}')`)
    limits = await import('../../server/utils/account-limits')
  }, 60_000)

  afterAll(async () => {
    vi.unstubAllGlobals()
    await close()
  })

  it('does not count decorations, which are the platform\'s', async () => {
    await pool.query(`INSERT INTO project (id, owner_id, type) VALUES ('c1', 'staff', 'cosmetic'), ('c2', 'staff', 'cosmetic'), ('c3', 'staff', 'cosmetic'), ('m1', 'staff', 'mod')`)
    expect(await limits.limitState('staff', 'projects')).toEqual({ current: 1, max: 2 })
    await expect(limits.requireHeadroom('staff', 'projects')).resolves.toBeUndefined()

    await pool.query(`INSERT INTO project (id, owner_id, type) VALUES ('a1', 'staff', 'addon')`)
    await expect(limits.requireHeadroom('staff', 'projects')).rejects.toMatchObject({ statusCode: 409 })
  })
})
