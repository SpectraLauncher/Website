import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import * as types from '../../shared/utils/catalog-types'
import { writeZip } from '../../server/utils/zip'
import { testPostgres } from '../helpers/postgres'

const notifyFollowers = vi.fn(async () => [])
const notifyStaff = vi.fn(async () => [])
const policy = { scanGate: true }
const modgrade = new Map<string, string>()

vi.mock('../../server/utils/project-notify', () => ({ notifyFollowers, notifyStaff }))
vi.mock('../../server/utils/platform-policy', () => ({ platformPolicy: async () => policy }))
vi.mock('../../server/utils/modgrade-feed', async importOriginal => ({
  ...await importOriginal<typeof import('../../server/utils/modgrade-feed')>(),
  modgradeIndex: async () => modgrade,
}))
const contents = new Map<string, Uint8Array>()
const moved: Array<[string, string]> = []
vi.mock('../../server/utils/content-store', () => ({
  readContent: async (key: string) => contents.get(key) ?? null,
  contentKey: (sha512: string, name: string) => `content/${sha512}/${name}`,
  quarantineKey: (sha512: string, name: string) => `quarantine/secret-${sha512}/${name}`,
  moveContent: async (from: string, to: string) => {
    moved.push([from, to])
    return true
  },
  dropContent: async () => {},
}))

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('a release waits for its malware scan', () => {
  let pool: pg.Pool
  let close = async () => {}
  let catalog: typeof import('../../server/utils/catalog')
  let scans: typeof import('../../server/utils/scan-queue')
  const server = createServer()
  let base = ''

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
    await pool.query(`INSERT INTO "user"(id, username, role) VALUES ('maker', 'maker', NULL), ('mod', 'mod', 'moderator')`)

    for (const name of ['defineEventHandler', 'readBody', 'getHeader']) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('requireUser', async (event: unknown) => {
      const user = await db.one('SELECT id, role FROM "user" WHERE id = $1', [h3.getHeader(event, 'x-user') ?? ''])
      if (!user) throw h3.createError({ statusCode: 401 })
      return user
    })
    vi.stubGlobal('optionalUser', async (event: unknown) => (globalThis as any).requireUser(event).catch(() => null))
    const admin = await import('../../server/utils/admin')
    for (const [name, fn] of Object.entries({ ...admin, ...catalog, ...scans })) vi.stubGlobal(name, fn)
    vi.stubGlobal('recordStaffAction', vi.fn())
    const router = h3.createRouter()
    router.post('/verdicts', (await import('../../server/api/admin/catalog/scans/verdicts.post')).default)
    const app = h3.createApp()
    app.use(router)
    server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as any).port}`
    await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated, approved)
      VALUES ('p1', 'p1', 'addon', 'maker', 'p1', 's', 'd', 'published', '{}', 1, 1, 1)`)
  }, 60_000)

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()))
    vi.unstubAllGlobals()
    await close()
  })

  beforeEach(() => {
    notifyFollowers.mockClear()
    notifyStaff.mockClear()
    policy.scanGate = true
    modgrade.clear()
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

  it('holds a ModGrade match even with the heuristic scan gate off', async () => {
    policy.scanGate = false
    const body = writeZip([{ name: 'data.txt', data: Buffer.from('synthetic sample') }])
    const sha1 = createHash('sha1').update(body).digest('hex')
    modgrade.set(sha1, 'https://modgrade.com/minecraft/mods/example')
    const { id, files } = await release([null], null)
    contents.set(files[0]!, body)

    await scans.scanFile(files[0]!)

    expect(await state(id)).toEqual({ held: true, awaiting_scan: false })
    expect(notifyFollowers).not.toHaveBeenCalled()
    const file = (await pool.query('SELECT malicious, scan_verdict, scan_findings FROM version_file WHERE id = $1', files)).rows[0]
    expect(file).toMatchObject({ malicious: true, scan_verdict: 'flagged', scan_findings: [{ code: 'modgrade_malware', sha1 }] })
    expect((await scans.projectScans('p1'))[files[0]!]!.findings[0]!.carries).toBe(false)
    await expect(catalog.releaseVersion(id)).rejects.toMatchObject({ statusCode: 409 })
    await expect(scans.assertNoModgradeBlocks('p1')).rejects.toMatchObject({ statusCode: 409 })

    contents.delete(files[0]!)
    await scans.scanFile(files[0]!)
    expect(await state(id)).toEqual({ held: true, awaiting_scan: false })
    await expect(catalog.releaseVersion(id)).rejects.toMatchObject({ statusCode: 409 })

    const replacement = writeZip([{ name: 'data.txt', data: Buffer.from('replacement') }])
    const key = `${files[0]!}-replacement`
    contents.set(key, replacement)
    await catalog.attachFile(id, {
      filename: files[0]!, size: replacement.byteLength, key,
      sha1: createHash('sha1').update(replacement).digest('hex'),
      sha512: createHash('sha512').update(replacement).digest('hex'),
    })
    expect(await state(id)).toEqual({ held: true, awaiting_scan: false })
    await scans.scanFile(files[0]!)
    expect(await state(id)).toEqual({ held: false, awaiting_scan: false })
  })

  it('releasing by hand clears the wait as well', async () => {
    const { id } = await release([null])
    await catalog.releaseVersion(id)
    expect(await state(id)).toEqual({ held: false, awaiting_scan: false })
  })

  describe('a moderator verdict on a finding', () => {
    const exe = () => writeZip([
      { name: 'fabric.mod.json', data: Buffer.from('{"schemaVersion":1,"id":"x","version":"1"}') },
      { name: 'natives/helper.exe', data: Buffer.from('MZ\x90\x00 helper binary') },
    ])
    async function upload() {
      const { id, files } = await release([null])
      contents.set(files[0]!, exe())
      await scans.scanFile(files[0]!)
      return { id, file: files[0]! }
    }
    const verdictOf = async (file: string) =>
      (await pool.query('SELECT scan_verdict FROM version_file WHERE id = $1', [file])).rows[0].scan_verdict
    const decide = (as: string | null, key: string, verdict: unknown) => fetch(`${base}/verdicts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(as ? { 'x-user': as } : {}) },
      body: JSON.stringify({ projectId: 'p1', key, verdict }),
    })
    const announced = async (id: string) => {
      const { number } = (await pool.query('SELECT number FROM version WHERE id = $1', [id])).rows[0]
      return notifyFollowers.mock.calls.filter((call: any[]) => call[1]?.version === number).length
    }
    const keys = async () => Object.values(await scans.projectScans('p1')).flatMap(scan => scan.findings).filter(f => f.carries).map(f => f.key)

    it('answers 404 to nobody and to a player, and changes nothing', async () => {
      await upload()
      const [key] = await keys()
      expect((await decide(null, key!, 'safe')).status).toBe(404)
      expect((await decide('maker', key!, 'safe')).status).toBe(404)
      expect((await pool.query('SELECT count(*)::int AS n FROM scan_finding_verdict')).rows[0].n).toBe(0)
    })

    it('clears the flagged file, and the next version with the same finding goes out by itself', async () => {
      const first = await upload()
      expect(await verdictOf(first.file)).toBe('flagged')
      expect(await state(first.id)).toEqual({ held: true, awaiting_scan: false })

      notifyFollowers.mockClear()
      for (const key of new Set(await keys())) {
        expect((await decide('mod', key, 'safe')).status, key).toBe(200)
      }
      expect(await verdictOf(first.file)).toBe('clean')
      expect(await state(first.id)).toEqual({ held: false, awaiting_scan: false })
      expect(await announced(first.id)).toBe(1)

      notifyFollowers.mockClear()
      const next = await upload()
      expect(await verdictOf(next.file)).toBe('clean')
      expect(await state(next.id)).toEqual({ held: false, awaiting_scan: false })
      expect(notifyFollowers).toHaveBeenCalledTimes(1)
    })

    it('a finding called malicious takes every version carrying it down', async () => {
      const out = await upload()
      expect(await state(out.id)).toEqual({ held: false, awaiting_scan: false })
      const [key] = await keys()
      expect((await decide('mod', key!, 'unsafe')).status).toBe(200)
      expect(await verdictOf(out.file)).toBe('flagged')
      expect(await state(out.id)).toEqual({ held: true, awaiting_scan: false })

      notifyFollowers.mockClear()
      expect((await decide('mod', key!, 'safe')).status).toBe(200)
      expect(await state(out.id)).toEqual({ held: false, awaiting_scan: false })
      expect(await announced(out.id)).toBe(0)

      expect((await decide('mod', key!, null)).status).toBe(200)
      expect((await pool.query('SELECT count(*)::int AS n FROM scan_finding_verdict WHERE finding_key = $1', [key])).rows[0].n).toBe(0)
    })

    it('a verdict for every project follows the same bytes into another project, and only them', async () => {
      await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated, approved)
        VALUES ('other', 'other', 'addon', 'maker', 'other', 's', 'd', 'published', '{}', 1, 1, 1)`)
      const paste = (text: string) => writeZip([
        { name: 'fabric.mod.json', data: Buffer.from('{"schemaVersion":1,"id":"x","version":"1"}') },
        { name: 'a/Net.class', data: Buffer.from(text) },
      ])
      async function uploadTo(project: string, body: Uint8Array) {
        const version = await catalog.createVersion(project, { number: `g${++n}` }, 'scan')
        const id = `${version.id}-g`
        await pool.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, object_key, is_primary, created)
          VALUES ($1, $2, 'x.jar', 1, $1, $1, $1, TRUE, 1)`, [id, version.id])
        contents.set(id, body)
        await scans.scanFile(id)
        return id
      }

      const here = await uploadTo('p1', paste('posts logs to pastebin.com'))
      const there = await uploadTo('other', paste('posts logs to pastebin.com'))
      const elsewhere = await uploadTo('other', paste('posts crash reports to pastebin.com'))
      expect([await verdictOf(here), await verdictOf(there), await verdictOf(elsewhere)]).toEqual(['flagged', 'flagged', 'flagged'])

      const finding = Object.values(await scans.projectScans('p1'))
        .flatMap(scan => scan.findings)
        .find(f => f.code === 'suspicious_host' && f.canDecideGlobally)!
      const res = await fetch(`${base}/verdicts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-user': 'mod' },
        body: JSON.stringify({ projectId: 'p1', key: finding.key, verdict: 'safe', scope: 'global' }),
      })
      expect(res.status).toBe(200)
      expect([await verdictOf(here), await verdictOf(there), await verdictOf(elsewhere)]).toEqual(['clean', 'clean', 'flagged'])

      expect((await decide('mod', finding.key, null)).status).toBe(200)
      expect([await verdictOf(here), await verdictOf(there)]).toEqual(['flagged', 'flagged'])
    })

    it('only a moderator, never the scanner alone, puts a file on the launchers\' delete list', async () => {
      const out = await upload()
      const { sha1 } = (await pool.query('SELECT sha1 FROM version_file WHERE id = $1', [out.file])).rows[0]
      const malicious = () => scans.maliciousFiles([sha1, 'f'.repeat(40)], 'sha1')
      const [key] = await keys()

      await decide('mod', key!, null)
      expect(await verdictOf(out.file)).toBe('flagged')
      expect(await malicious()).toEqual([])

      expect((await decide('mod', key!, 'unsafe')).status).toBe(200)
      expect(await malicious()).toEqual([sha1])

      expect((await decide('mod', key!, 'safe')).status).toBe(200)
      expect(await malicious()).toEqual([])
    })

    it('a version held for review stays held for a person, whatever the scan says', async () => {
      const { id, files } = await release([null], 'review')
      contents.set(files[0]!, exe())
      await scans.scanFile(files[0]!)
      expect(await state(id)).toEqual({ held: true, awaiting_scan: false })
    })

    it('refuses verdicts on findings about one upload, and on findings the project never had', async () => {
      const { files } = await release([null])
      await scans.scanFile(files[0]!)
      expect(await verdictOf(files[0]!)).toBe('unreadable')
      expect((await decide('mod', 'missing:the stored object could not be read back', 'safe')).status).toBe(400)
      expect((await decide('mod', 'known_marker:anything', 'safe')).status).toBe(404)
      expect((await decide('mod', (await keys())[0]!, 'maybe')).status).toBe(400)
    })
  })

  describe('one file, one project', () => {
    it('refuses the same bytes in another project, and keeps them welcome in their own', async () => {
      await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
        VALUES ('p2', 'p2', 'addon', 'maker', 'p2', 's', 'd', 'draft', '{}', 1, 1)`)
      const { files } = await release(['clean'], null)
      const sha512 = (await pool.query('SELECT sha512 FROM version_file WHERE id = $1', [files[0]])).rows[0].sha512

      await expect(catalog.refuseFileOfAnotherProject('p2', sha512)).rejects.toMatchObject({
        statusCode: 409, statusMessage: 'this exact file is already published in another project',
      })
      await expect(catalog.refuseFileOfAnotherProject('p1', sha512)).resolves.toBeUndefined()
      await expect(catalog.refuseFileOfAnotherProject('p2', 'f'.repeat(128))).resolves.toBeUndefined()
    })

    it('a rejected project lets its file go, unless the scan holds it, and a removed one keeps it', async () => {
      await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
        VALUES ('gone', 'gone', 'addon', 'maker', 'gone', 's', 'd', 'rejected', '{}', 1, 1)`)
      const version = await catalog.createVersion('gone', { number: '1' })
      await pool.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, object_key, is_primary, scan_verdict, created)
        VALUES ('gone-f', $1, 'x.jar', 1, 'g', 'gone-sha', 'gone-f', TRUE, 'clean', 1)`, [version.id])

      await expect(catalog.refuseFileOfAnotherProject('p2', 'gone-sha')).resolves.toBeUndefined()

      await pool.query(`UPDATE version_file SET scan_verdict = 'flagged' WHERE id = 'gone-f'`)
      await expect(catalog.refuseFileOfAnotherProject('p2', 'gone-sha')).rejects.toMatchObject({ statusCode: 409 })

      await pool.query(`UPDATE version_file SET scan_verdict = 'clean' WHERE id = 'gone-f'`)
      await pool.query(`UPDATE project SET status = 'removed' WHERE id = 'gone'`)
      await expect(catalog.refuseFileOfAnotherProject('p2', 'gone-sha')).rejects.toMatchObject({ statusCode: 409 })
    })
  })

  describe('versions per day', () => {
    it('counts a rolling day of one project, and lets an owner be raised', async () => {
      await pool.query('ALTER TABLE "user" ADD COLUMN IF NOT EXISTS limits JSONB')
      await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
        VALUES ('p3', 'p3', 'addon', 'maker', 'p3', 's', 'd', 'draft', '{}', 1, 1)`)
      const limits = await import('../../server/utils/account-limits')
      await catalog.createVersion('p3', { number: 'old' })
      await pool.query(`UPDATE version SET created = $1 WHERE project_id = 'p3'`, [Date.now() - 25 * 3_600_000])
      for (let i = 0; i < 20; i++) await catalog.createVersion('p3', { number: `d${i}` })

      expect(await limits.limitState('p3', 'versionsPerDay', 'maker')).toEqual({ current: 20, max: 20 })
      await expect(limits.requireHeadroom('p3', 'versionsPerDay', 'maker')).rejects.toMatchObject({
        statusCode: 429, statusMessage: 'this project has published 20 versions in the last 24 hours, try again later',
      })

      await pool.query(`UPDATE "user" SET limits = '{"versionsPerDay": 40}' WHERE id = 'maker'`)
      await expect(limits.requireHeadroom('p3', 'versionsPerDay', 'maker')).resolves.toBeUndefined()
      await pool.query(`UPDATE "user" SET limits = NULL WHERE id = 'maker'`)
    })
  })

  it('leaves decorations to the eye: no scan, no gate', async () => {
    await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
      VALUES ('deco', 'deco', 'cosmetic', 'maker', 'deco', 's', 'd', 'pending', '{}', 1, 1)`)
    const version = await catalog.createVersion('deco', { number: '1' })
    await pool.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, object_key, is_primary, created)
      VALUES ('deco-f', $1, 'hat.png', 1, 'deco', 'deco', 'deco-f', TRUE, 1)`, [version.id])

    await scans.scanFile('deco-f')
    expect((await pool.query(`SELECT scan_verdict FROM version_file WHERE id = 'deco-f'`)).rows[0].scan_verdict).toBeNull()
    expect(await scans.blockingScanIssues('deco')).toBe(0)
  })

  describe('where a file is kept', () => {
    async function upload(project: string, verdict: string | null, hold: 'scan' | 'review' | null) {
      const version = await catalog.createVersion(project, { number: `q${++n}` }, hold)
      const sha = `sha-${version.id}`
      await pool.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, object_key, is_primary, scan_verdict, created)
        VALUES ($1, $2, 'm.jar', 1, $1, $3, $4, TRUE, $5, 1)`, [`${version.id}-q`, version.id, sha, `quarantine/secret-${sha}/m.jar`, verdict])
      return { version: version.id, file: `${version.id}-q`, sha }
    }
    const keyOf = async (file: string) => (await pool.query('SELECT object_key FROM version_file WHERE id = $1', [file])).rows[0].object_key

    it('stays out of the public bucket until it scans clean', async () => {
      const { version, file, sha } = await upload('p1', null, 'scan')
      await scans.placeVersion(version)
      expect(await keyOf(file)).toBe(`quarantine/secret-${sha}/m.jar`)

      await pool.query(`UPDATE version_file SET scan_verdict = 'clean' WHERE id = $1`, [file])
      await scans.settleVersion(file)
      expect(await keyOf(file)).toBe(`content/${sha}/m.jar`)
      expect(moved).toContainEqual([`quarantine/secret-${sha}/m.jar`, `content/${sha}/m.jar`])
    })

    it('stays out while flagged, and goes out when a moderator approves the project anyway', async () => {
      await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
        VALUES ('fresh', 'fresh', 'addon', 'maker', 'fresh', 's', 'd', 'pending', '{}', 1, 1)`)
      const { version, file, sha } = await upload('fresh', 'flagged', null)
      await scans.placeVersion(version)
      expect(await keyOf(file)).toBe(`quarantine/secret-${sha}/m.jar`)

      await pool.query(`UPDATE project SET approved = 1, status = 'published' WHERE id = 'fresh'`)
      await scans.placeProject('fresh')
      expect(await keyOf(file)).toBe(`content/${sha}/m.jar`)
    })

    it('keeps clean files private while the project or version awaits moderation', async () => {
      await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
        VALUES ('in-review', 'in-review', 'addon', 'maker', 'pending', 's', 'd', 'pending', '{}', 1, 1)`)
      const draft = await upload('in-review', 'clean', null)
      const held = await upload('p1', 'clean', 'review')
      await scans.placeVersion(draft.version)
      await scans.placeVersion(held.version)
      expect(await keyOf(draft.file)).toBe(`quarantine/secret-${draft.sha}/m.jar`)
      expect(await keyOf(held.file)).toBe(`quarantine/secret-${held.sha}/m.jar`)
    })

    it('goes back in when a moderator calls it malicious', async () => {
      const { version, file, sha } = await upload('p1', 'clean', null)
      await scans.placeVersion(version)
      expect(await keyOf(file)).toBe(`content/${sha}/m.jar`)

      await pool.query('UPDATE version_file SET malicious = TRUE WHERE id = $1', [file])
      await scans.placeVersion(version)
      expect(await keyOf(file)).toBe(`quarantine/secret-${sha}/m.jar`)
    })
  })
})
