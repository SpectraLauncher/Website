import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, symlinkSync, createWriteStream, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'
import { runtimeConfig } from '../setup/globals'
import { cosmeticsPostgres } from '../helpers/cosmetics-postgres'

const database = vi.hoisted(() => ({
  pool: null as import('pg').Pool | null,
  published: [] as Record<string, unknown>[],
}))
vi.mock('../../server/utils/auth', () => ({ optionalUser: async () => null }))
vi.mock('../../server/utils/decoration-catalog', async () => {
  const { BUILTIN_DECORATIONS } = await import('../../shared/utils/decorations')
  return { listDecorations: async () => [...BUILTIN_DECORATIONS.map(item => ({ ...item, builtinId: item.id })), ...database.published] }
})

/** Publishes a decoration the mod does not bundle, as the catalog stores it, and returns its id. */
async function publish(pool: import('pg').Pool, id: string, slot: string, files: Record<string, unknown>, meta: Record<string, unknown> = {}) {
  const content = Buffer.from(JSON.stringify({ format: 1, slot, files }))
  const sha512 = createHash('sha512').update(content).digest('hex')
  await pool.query(`INSERT INTO project(id, type, status) VALUES ($1, 'cosmetic', 'published')`, [id])
  await pool.query('INSERT INTO version(id, project_id) VALUES ($1, $1)', [id])
  await pool.query('INSERT INTO version_file(id, version_id, sha512) VALUES ($1, $1, $2)', [id, sha512])
  await pool.query('INSERT INTO cosmetic_blob(sha512, content) VALUES ($1, $2)', [sha512, content])
  database.published.push({ id, slug: id.toLowerCase(), title: id, summary: '', slot, priceMinor: 0, currency: 'EUR', assetUrl: `/api/catalog/decorations/files/${sha512}/bundle.spectra-cosmetic`, ...meta })
  return id
}
vi.mock('../../server/utils/db', () => ({
  one: async (sql: string, params: any[]) => {
    return (await database.pool!.query(sql, params)).rows[0]
  },
  exec: async (sql: string, params: any[]) => {
    return (await database.pool!.query(sql, params)).rowCount
  },
  q: async (sql: string, params: any[]) => {
    return (await database.pool!.query(sql, params)).rows
  },
}))

describe.runIf(process.env.SPECTRA_GAME_TESTS === 'true')('dwa prawdziwe klienty i produkcyjny endpoint garderoby', () => {
  it('wymienia rozne stroje, zmiany na zywo, brak wlasnych kosmetykow i odznaki', async () => {
    const parent = process.env.SPECTRA_GAME_TEST_ROOT
    const cache = process.env.SPECTRA_GAME_CACHE_ROOT
    if (!parent || !cache) throw new Error('set SPECTRA_GAME_TEST_ROOT and SPECTRA_GAME_CACHE_ROOT to isolated directories')
    mkdirSync(parent, { recursive: true })
    const root = mkdtempSync(join(resolve(parent), 'cosmetics-sync-'))
    const mc = process.env.SPECTRA_WARDROBE_MC || '1.21.1'
    for (const role of ['host', 'guest']) {
      const directory = join(root, role)
      mkdirSync(directory)
      symlinkSync(join(resolve(cache), mc, 'libraries'), join(directory, 'libraries'), 'junction')
      symlinkSync(join(resolve(cache), mc, 'assets'), join(directory, 'assets'), 'junction')
    }
    symlinkSync(join(resolve(cache), 'runtimes'), join(root, 'runtimes'), 'junction')
    const postgres = await cosmeticsPostgres()
    database.pool = postgres.pool
    // Protocol 2: each profile is linked to its own account and wears that account's website
    // wardrobe. The host starts in wings the mod does not bundle; the guest ends in a cape.
    const launcherRoot = process.env.SPECTRA_LAUNCHER_ROOT || resolve('../Mako Launcher')
    const sample = (name: string) => readFileSync(join(launcherRoot, 'public/cosmetics/ender_dragon_wings', name))
    const wings = await publish(postgres.pool, 'DrgW1ngs', 'back', {
      'geometry.json': JSON.parse(sample('geometry.json').toString()), 'animations.json': JSON.parse(sample('animations.json').toString()),
      'channels.json': JSON.parse(sample('channels.json').toString()),
      'texture.png': sample('texture.png').toString('base64'), 'emissive.png': sample('emissive.png').toString('base64'),
    })
    const capePng = async (width: number, height: number, background: string) => (await sharp({ create: { width, height, channels: 4, background } }).png().toBuffer()).toString('base64')
    const presets = [{ id: 'default', label: 'Default', texture: await capePng(64, 32, '#2050d0') }, { id: 'night', label: 'Night', texture: await capePng(128, 64, '#d02060') }]
    const cape = await publish(postgres.pool, 'St0rmCap', 'cloak', { 'cape.json': { custom: false, presets }, 'texture.png': presets[0]!.texture },
      { cape: { custom: false, presets: [{ id: 'default', label: 'Default', width: 64, height: 32 }, { id: 'night', label: 'Night', width: 128, height: 64 }] } })
    await postgres.pool.query(`INSERT INTO "user"(id, role) VALUES ('game-test-guest', 'admin')`)
    await postgres.pool.query('UPDATE cosmetic_session SET owner_id = $1 WHERE uuid = $2', ['game-test-guest', 'c157afbf-d3ae-3ee2-a8ed-c832d4745939'])
    const wardrobe = (owner: string, wear: string[], settings = {}) => postgres.pool.query(`INSERT INTO cosmetic_wardrobe(user_id, wear, settings) VALUES ($1, $2, $3)
      ON CONFLICT (user_id) DO UPDATE SET wear = EXCLUDED.wear, settings = EXCLUDED.settings, revision = cosmetic_wardrobe.revision + 1`, [owner, wear, settings])
    await wardrobe('game-test-admin', [wings], { [wings]: { height: 1 } })
    await wardrobe('game-test-guest', ['moth_wings'])
    const server = createServer()
    const log = createWriteStream(join(root, 'game-test.log'))
    try {
      runtimeConfig.cosmeticsPublic = false
      const require = createRequire(import.meta.url)
      const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
      vi.stubGlobal('defineEventHandler', h3.defineEventHandler)
      vi.stubGlobal('readBody', h3.readBody)
      vi.stubGlobal('getHeader', h3.getHeader)
      vi.stubGlobal('setResponseHeader', h3.setResponseHeader)
      vi.stubGlobal('getRouterParam', h3.getRouterParam)
      const state = (await import('../../server/api/cosmetics/state.post')).default
      const session = (await import('../../server/api/cosmetics/session.post')).default
      const models = (await import('../../server/api/cosmetics/models/[hash].get')).default
      const app = h3.createApp()
      app.use(h3.createRouter().post('/api/cosmetics/state', state).post('/api/cosmetics/session', session).get('/api/cosmetics/models/:hash', models))
      server.on('request', h3.toNodeListener(app))
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
      const port = (server.address() as { port: number }).port
      const child = spawn('cargo', ['test', '--lib', 'two_clients_synchronize_distinct_outfits_and_name_badges', '--', '--ignored', '--nocapture'], {
        cwd: join(launcherRoot, 'src-tauri'), windowsHide: true,
        env: { ...process.env, SPECTRA_SMOKE_ROOT: root, SPECTRA_WARDROBE_ENDPOINT: `http://127.0.0.1:${port}/api/cosmetics`, SPECTRA_WARDROBE_EXPECT: `${wings}|moth_wings|wisp|fox_tail|wisp|${cape}` },
      })
      child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false })
      // The website wardrobe changes once both clients have seen a phase; the games are not told.
      let changed = 0
      const stage = setInterval(() => {
        const seen = (suffix: string) => ['host', 'guest'].every(role => existsSync(join(root, role, `multiplayer-${suffix}.json`)))
        if (changed === 0 && seen('initial')) { changed = 1; void wardrobe('game-test-admin', ['wisp']); void wardrobe('game-test-guest', ['fox_tail']) }
        if (changed === 1 && seen('live')) { changed = 2; void wardrobe('game-test-guest', [cape], { [cape]: { cape: 'night' } }) }
      }, 500)
      const code = await new Promise<number | null>((resolve, reject) => { child.once('error', reject); child.once('close', resolve) }).finally(() => clearInterval(stage))
      expect(code, `inspect ${root}/game-test.log`).toBe(0)
      const players = (await postgres.pool.query('SELECT uuid, wear, last_seen FROM cosmetic_profile')).rows
      expect(players.find(player => player.uuid === '3c5ae9e3-4797-4f36-a037-b32f7977cf02')?.wear).toEqual(['wisp'])
      expect(players.find(player => player.uuid === 'c157afbf-d3ae-3ee2-a8ed-c832d4745939')?.wear).toEqual([])
      vi.stubGlobal('$fetch', vi.fn(async () => ({ id: '00000000000040008000000000000001' })))
      runtimeConfig.cosmeticsPublic = true
      const created = await fetch(`http://127.0.0.1:${port}/api/cosmetics/session`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ minecraftToken: 'test-minecraft-proof', uuid: 'forged-player', wear: ['fox_tail'] }),
      })
      expect(created.status).toBe(200)
      const credentials = await created.json() as { uuid: string, token: string }
      expect(credentials.uuid).toBe('00000000-0000-4000-8000-000000000001')
      const post = (token: string, wear: string[], ids: string[]) => fetch(`http://127.0.0.1:${port}/api/cosmetics/state`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ wear, players: ids }),
      })
      expect((await post(credentials.token, [], [])).status).toBe(200)
      runtimeConfig.cosmeticsPublic = false
      expect((await post(credentials.token, [], [])).status).toBe(404)
      await postgres.pool.query('UPDATE "user" SET role = $1 WHERE id = $2', ['user', 'game-test-admin'])
      expect((await post('h'.repeat(43), ['wisp'], [])).status).toBe(404)
      await postgres.pool.query('UPDATE "user" SET role = $1 WHERE id = $2', ['admin', 'game-test-admin'])
      await postgres.pool.query('UPDATE cosmetic_profile SET last_seen = 0 WHERE uuid = $1', ['c157afbf-d3ae-3ee2-a8ed-c832d4745939'])
      const stale = await post('h'.repeat(43), ['wisp'], ['c157afbf-d3ae-3ee2-a8ed-c832d4745939'])
      expect(stale.status).toBe(200); expect((await stale.json() as { players: unknown[] }).players).toEqual([])
      await postgres.pool.query('UPDATE cosmetic_session SET expires = 0')
      expect((await post('h'.repeat(43), ['wisp'], [])).status).toBe(404)
      writeFileSync(join(root, 'api-proof.json'), JSON.stringify({
        productionHandler: 'server/api/cosmetics/state.post.ts',
        identity: 'test-only scoped sessions; Minecraft token verification has separate endpoint tests',
        storage: 'isolated PostgreSQL 17 container with production schema and queries; no production database accessed',
        checks: ['protocol 2: website wardrobe drives both outfits', 'unbundled model and cape fetched by hash', 'live outfit changes', 'Minecraft-profile UUID overrides input', 'admin revocation', 'expired sessions', 'stale presence hidden'],
        players,
      }, null, 2))
      console.log(`SPECTRA_TWO_CLIENT_PROOF ${root}`)
    } finally {
      log.end()
      try { if (server.listening) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())) }
      finally { await postgres.close() }
    }
  }, 600_000)
})
