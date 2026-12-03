import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { runtimeConfig } from '../setup/globals'
import { cosmeticsPostgres } from '../helpers/cosmetics-postgres'

const database = vi.hoisted(() => ({ pool: null as import('pg').Pool | null }))
vi.mock('../../server/utils/auth', () => ({ optionalUser: async () => null }))
vi.mock('../../server/utils/rateLimit', () => ({ rateLimit: () => {}, clientIp: () => '127.0.0.1' }))
vi.mock('../../server/utils/decoration-catalog', async () => {
  const { BUILTIN_DECORATIONS } = await import('../../shared/utils/decorations')
  return { listDecorations: async () => BUILTIN_DECORATIONS.map(item => ({ ...item, builtinId: item.id })) }
})
vi.mock('../../server/utils/db', () => ({
  one: async (sql: string, params: unknown[]) => (await database.pool!.query(sql, params)).rows[0],
  q: async (sql: string, params: unknown[]) => (await database.pool!.query(sql, params)).rows,
  exec: async (sql: string, params: unknown[]) => (await database.pool!.query(sql, params)).rowCount,
}))

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('cosmetic options after switching accounts', () => {
  const uuid = '3c5ae9e3-4797-4f36-a037-b32f7977cf02'
  const server = createServer()
  let postgres: Awaited<ReturnType<typeof cosmeticsPostgres>>
  let base = ''
  let now = 0

  beforeAll(async () => {
    postgres = await cosmeticsPostgres()
    database.pool = postgres.pool
    await postgres.pool.query('INSERT INTO "user"(id, role) VALUES ($1, $2)', ['new-account', 'user'])
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    for (const name of ['defineEventHandler', 'readBody', 'getHeader', 'setResponseHeader']) vi.stubGlobal(name, h3[name])
    const app = h3.createApp()
    app.use(h3.createRouter().post('/state', (await import('../../server/api/cosmetics/state.post')).default))
    server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  })

  beforeEach(async () => {
    runtimeConfig.cosmeticsPublic = true
    now = Date.now()
    await postgres.pool.query('DELETE FROM cosmetic_session')
    await postgres.pool.query('DELETE FROM cosmetic_wardrobe')
    await postgres.pool.query('INSERT INTO cosmetic_wardrobe(user_id, settings) VALUES ($1, $2)', ['game-test-admin', { wisp: { side: 'right' } }])
    await session('h', 'game-test-admin', now + 60_000)
  })

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()))
    await postgres?.close()
    runtimeConfig.cosmeticsPublic = false
    vi.unstubAllGlobals()
  })

  async function session(letter: string, owner: string | null, expires: number) {
    const { cosmeticTokenHash } = await import('../../server/utils/cosmetics')
    await postgres.pool.query('INSERT INTO cosmetic_session(token_hash, uuid, owner_id, expires) VALUES ($1, $2, $3, $4)', [cosmeticTokenHash(letter.repeat(43)), uuid, owner, expires])
  }

  async function state() {
    const response = await fetch(base + '/state', {
      method: 'POST', headers: { authorization: `Bearer ${'h'.repeat(43)}`, 'content-type': 'application/json' },
      body: JSON.stringify({ wear: ['wisp'], players: [uuid] }),
    })
    expect(response.status).toBe(200)
    return response.json()
  }

  it.each([null, 'new-account'])('does not inherit older options when the newest owner is %s', async owner => {
    await session('n', owner, now + 120_000)
    const result = await state()
    expect(result.looks).toEqual({})
    expect(result.players[0].looks).toEqual({})
  })

  it('uses the newest account wardrobe for the wearer and other players', async () => {
    await postgres.pool.query('INSERT INTO cosmetic_wardrobe(user_id, wear, settings) VALUES ($1, $2, $3)', ['new-account', ['wisp'], { wisp: { colors: { glow: '#ff8800' } } }])
    await session('n', 'new-account', now + 120_000)
    const result = await state()
    const expected = { wisp: { colors: [{ layer: 'glow', from: '#89dfe6', to: '#ff8800' }] } }
    expect(result.looks).toEqual(expected)
    expect(result.players[0].looks).toEqual(expected)
  })

  it('ignores expired sessions', async () => {
    await session('n', 'new-account', now - 1)
    expect((await state()).looks).toEqual({ wisp: { mirror: true } })
  })
})
