import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, symlinkSync, createWriteStream, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawn } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'
import { runtimeConfig } from '../setup/globals'
import { cosmeticsPostgres } from '../helpers/cosmetics-postgres'

const database = vi.hoisted(() => ({
  pool: null as import('pg').Pool | null,
}))
vi.mock('../../server/utils/auth', () => ({ optionalUser: async () => null }))
vi.mock('../../server/utils/decoration-catalog', async () => {
  const { BUILTIN_DECORATIONS } = await import('../../shared/utils/decorations')
  return { listDecorations: async () => BUILTIN_DECORATIONS.map(item => ({ ...item, builtinId: item.id })) }
})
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
      const state = (await import('../../server/api/cosmetics/state.post')).default
      const session = (await import('../../server/api/cosmetics/session.post')).default
      const app = h3.createApp()
      app.use(h3.createRouter().post('/api/cosmetics/state', state).post('/api/cosmetics/session', session))
      server.on('request', h3.toNodeListener(app))
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
      const port = (server.address() as { port: number }).port
      const launcher = process.env.SPECTRA_LAUNCHER_ROOT || resolve('../Mako Launcher')
      const child = spawn('cargo', ['test', '--lib', 'two_clients_synchronize_distinct_outfits_and_name_badges', '--', '--ignored', '--nocapture'], {
        cwd: join(launcher, 'src-tauri'), env: { ...process.env, SPECTRA_SMOKE_ROOT: root, SPECTRA_WARDROBE_ENDPOINT: `http://127.0.0.1:${port}/api/cosmetics` },
        windowsHide: true,
      })
      child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false })
      const code = await new Promise<number | null>((resolve, reject) => { child.once('error', reject); child.once('close', resolve) })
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
        checks: ['live outfit changes', 'empty local outfit', 'Minecraft-profile UUID overrides input', 'admin revocation', 'expired sessions', 'stale presence hidden'],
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
