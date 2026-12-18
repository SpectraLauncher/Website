import { createRequire } from 'node:module'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import * as types from '../../shared/utils/catalog-types'
import { testPostgres } from '../helpers/postgres'

const notifyFollowers = vi.fn(async () => [])
const notifyStaff = vi.fn(async () => [])
const policy = { scanGate: true }

vi.mock('../../server/utils/project-notify', () => ({ notifyFollowers, notifyStaff }))
vi.mock('../../server/utils/platform-policy', () => ({ platformPolicy: async () => policy }))
vi.mock('../../server/utils/content-store', () => ({ readContent: async () => null }))

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('a release waits for its malware scan', () => {
  let pool: pg.Pool
  let close = async () => {}
  let catalog: typeof import('../../server/utils/catalog')
  let scans: typeof import('../../server/utils/scan-queue')

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...roles, ...types, ...db })) vi.stubGlobal(name, fn)
    vi.stubGlobal('createError', h3.createError)
    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY); CREATE TABLE organization (id TEXT PRIMARY KEY); CREATE TABLE member (id TEXT PRIMARY KEY)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    catalog = await import('../../server/utils/catalog')
    scans = await import('../../server/utils/scan-queue')
    await pool.query(`INSERT INTO "user"(id, username) VALUES ('maker', 'maker')`)
    await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated, approved)
      VALUES ('p1', 'p1', 'addon', 'maker', 'p1', 's', 'd', 'published', '{}', 1, 1, 1)`)
  }, 60_000)

  afterAll(async () => {
    vi.unstubAllGlobals()
    await close()
  })

  beforeEach(() => {
    notifyFollowers.mockClear()
    notifyStaff.mockClear()
    policy.scanGate = true
  })

  let n = 0
  async function release(verdicts: Array<string | null>, hold: 'scan' | 'review' | null = 'scan') {
    const version = await catalog.createVersion('p1', { number: `1.${++n}` }, hold)
    const files: string[] = []
    for (const [i, verdict] of verdicts.entries()) {
      const id = `${version.id}-f${i}`
      await pool.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, object_key, is_primary, scan_verdict, created)
        VALUES ($1, $2, $1, 1, $1, $1, $1, $3, $4, 1)`, [id, version.id, i === 0, verdict])
      files.push(id)
    }
    return { id: version.id, files }
  }
  const state = async (id: string) =>
    (await pool.query('SELECT held, awaiting_scan FROM version WHERE id = $1', [id])).rows[0]
  const setVerdict = (file: string, verdict: string) =>
    pool.query('UPDATE version_file SET scan_verdict = $2 WHERE id = $1', [file, verdict])

  it('is hidden from players while it waits, and out of the staff queue', async () => {
    const { id } = await release([null])
    expect(await state(id)).toEqual({ held: true, awaiting_scan: true })
    expect((await catalog.versionsOf('p1')).map(v => v.id)).not.toContain(id)
    expect((await catalog.heldVersions()).map(v => v.id)).not.toContain(id)
  })

  it('goes out once every file is clean, and tells the followers once', async () => {
    const { id, files } = await release([null, null])
    await setVerdict(files[0]!, 'clean')
    await scans.settleVersion(files[0]!)
    expect(await state(id)).toEqual({ held: true, awaiting_scan: true })

    await setVerdict(files[1]!, 'clean')
    await Promise.all([scans.settleVersion(files[0]!), scans.settleVersion(files[1]!)])
    expect(await state(id)).toEqual({ held: false, awaiting_scan: false })
    expect(notifyFollowers).toHaveBeenCalledTimes(1)
    expect((await catalog.versionsOf('p1')).map(v => v.id)).toContain(id)
  })

  it('goes to a moderator instead when any file is flagged', async () => {
    const { id, files } = await release([null, 'flagged'])
    await setVerdict(files[0]!, 'clean')
    await scans.settleVersion(files[0]!)
    expect(await state(id)).toEqual({ held: true, awaiting_scan: false })
    expect(notifyStaff).toHaveBeenCalledTimes(1)
    expect(notifyFollowers).not.toHaveBeenCalled()
    expect((await catalog.heldVersions()).map(v => v.id)).toContain(id)
  })

  it('treats a file it cannot read back as flagged', async () => {
    const { id, files } = await release([null])
    await scans.scanFile(files[0]!)
    expect((await pool.query('SELECT scan_verdict FROM version_file WHERE id = $1', [files[0]])).rows[0].scan_verdict).toBe('unreadable')
    expect(await state(id)).toEqual({ held: true, awaiting_scan: false })
  })

  it('takes a released version back down when a rescan flags it', async () => {
    const { id, files } = await release(['clean'], null)
    expect(await state(id)).toEqual({ held: false, awaiting_scan: false })
    await setVerdict(files[0]!, 'flagged')
    await scans.settleVersion(files[0]!)
    expect(await state(id)).toEqual({ held: true, awaiting_scan: false })
    expect(notifyStaff).toHaveBeenCalledTimes(1)
  })

  it('never lets a clean scan release a version a moderator still has to review', async () => {
    const { id, files } = await release(['clean'], 'review')
    await scans.settleVersion(files[0]!)
    expect(await state(id)).toEqual({ held: true, awaiting_scan: false })
    expect(notifyFollowers).not.toHaveBeenCalled()
  })

  it('lets a waiting version out without judging it when the scan gate is off', async () => {
    const { id, files } = await release(['flagged'])
    policy.scanGate = false
    await scans.settleVersion(files[0]!)
    expect(await state(id)).toEqual({ held: false, awaiting_scan: false })
    expect(notifyStaff).not.toHaveBeenCalled()
  })

  it('releasing by hand clears the wait as well', async () => {
    const { id } = await release([null])
    await catalog.releaseVersion(id)
    expect(await state(id)).toEqual({ held: false, awaiting_scan: false })
  })
})
