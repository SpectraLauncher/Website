import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { testPostgres } from '../helpers/postgres'

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('who sees that somebody is playing', () => {
  let pool: pg.Pool
  let close = async () => {}
  let body: unknown
  let post: (event: unknown) => Promise<any>
  let friendsOf: (id: string) => Promise<{ id: string, status: string }[]>

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const social = await import('../../server/utils/social')
    for (const module of [social, await import('../../server/utils/db')]) {
      for (const [name, value] of Object.entries(module)) vi.stubGlobal(name, value)
    }
    vi.stubGlobal('defineEventHandler', (fn: unknown) => fn)
    vi.stubGlobal('requireUser', async () => ({ id: 'player' }))
    vi.stubGlobal('readBody', async () => body)
    vi.stubGlobal('createError', (e: object) => Object.assign(new Error(), e))
    friendsOf = social.friendsOf as never
    post = (await import('../../server/api/presence.post')).default as never
    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT, username TEXT, image TEXT, "mcUsername" TEXT,
      presence TEXT, "lastSeen" BIGINT, playing BOOLEAN, "playingFor" TEXT[])`)
    await pool.query('CREATE TABLE friendship (id SERIAL, requester_id TEXT, addressee_id TEXT, status TEXT, created BIGINT)')
    await pool.query(`INSERT INTO "user" (id) VALUES ('player'), ('close'), ('other')`)
    await pool.query(`INSERT INTO friendship (requester_id, addressee_id, status) VALUES ('player', 'close', 'accepted'), ('other', 'player', 'accepted')`)
  }, 60_000)

  afterAll(async () => { vi.unstubAllGlobals(); await close() })

  const set = (value: unknown) => { body = value; return post({}) }
  const seen = async () => Promise.all(['close', 'other'].map(async id => (await friendsOf(id))[0]!.status))

  it('shows it to every friend, the chosen ones, or nobody', async () => {
    await set({ playing: true })
    expect(await seen()).toEqual(['in_game', 'in_game'])
    expect((await set({ playingFor: ['close'] })).playingFor).toEqual(['close'])
    expect(await seen()).toEqual(['in_game', 'online'])
    await set({ playingFor: [] })
    expect(await seen()).toEqual(['online', 'online'])
    await set({ mode: 'dnd' })
    expect(await seen()).toEqual(['dnd', 'dnd'])
    expect((await set({ playingFor: null })).playingFor).toBeNull()
    expect(await seen()).toEqual(['in_game', 'in_game'])
  })

  it('refuses anything that is not a list of ids', async () => {
    await expect(set({ playingFor: 'close' })).rejects.toMatchObject({ statusCode: 400 })
    await expect(set({ playingFor: [1] })).rejects.toMatchObject({ statusCode: 400 })
  })
})
