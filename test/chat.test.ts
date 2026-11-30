import { beforeAll, describe, expect, it } from 'vitest'

// The chat queries against a real database. Without MIG_URL it skips — see
// test/migration.test.ts for the container to start.
const url = process.env.MIG_URL

describe.skipIf(!url)('czat na prawdziwej bazie', () => {
  let chat: typeof import('../server/utils/chat')
  let hub: typeof import('../server/utils/chat-hub')
  let db: typeof import('../server/utils/db')

  const befriend = (a: string, b: string) => db.exec(
    `INSERT INTO friendship (requester_id, addressee_id, status, created) VALUES ($1, $2, 'accepted', 1)`, [a, b])
  const person = (id: string) => db.exec(
    `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt", username)
     VALUES ($1, $1, $1 || '@example.com', TRUE, now(), now(), $1)`, [id])
  const texts = async (who: string, id: string) =>
    (await chat.chatMessages(who, id)).messages.filter(m => m.kind === 'text').map(m => m.body)

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    process.env.CHAT_KEY = Buffer.alloc(32, 3).toString('base64')
    process.env.BETTER_AUTH_SECRET ||= 'chat-check-secret'
    process.env.NUXT_PUBLIC_SITE_URL ||= 'https://usespectra.app'

    const { getMigrations } = await import('better-auth/db/migration')
    const { useAuth } = await import('../server/utils/auth')
    const { ensureSchema } = await import('../server/utils/schema')
    const { ensureChatSchema } = await import('../server/utils/schema-chat')
    db = await import('../server/utils/db')
    chat = await import('../server/utils/chat')
    hub = await import('../server/utils/chat-hub')

    await (await getMigrations(useAuth().options)).runMigrations()
    await ensureSchema()
    await ensureChatSchema()
    await ensureChatSchema()

    await db.exec(`DELETE FROM chat`)
    await db.exec(`DELETE FROM "user" WHERE id = ANY($1::text[])`, [['ala', 'bob', 'cyd', 'dan']])
    for (const id of ['ala', 'bob', 'cyd', 'dan']) await person(id)
    await befriend('ala', 'bob')
    await befriend('ala', 'cyd')
  }, 120_000)

  it('rozmowa dwoch osob: jedna na pare, tylko miedzy znajomymi', async () => {
    const first = await chat.openDm('ala', 'bob')
    expect((await chat.openDm('bob', 'ala')).id).toBe(first.id)
    await expect(chat.openDm('ala', 'dan')).rejects.toMatchObject({ statusCode: 404 })

    // Opened but empty: nobody has anything to see yet.
    expect(await chat.chatsFor('bob')).toEqual([])

    const sent = await chat.sendChatMessage('ala', first.id, 'cześć')
    expect(sent).toMatchObject({ body: 'cześć', author: { id: 'ala' }, kind: 'text' })

    const [seen] = await chat.chatsFor('bob')
    expect(seen).toMatchObject({ id: first.id, unread: 1, writable: true, last: { body: 'cześć' } })
    expect((await chat.chatsFor('ala'))[0]!.unread).toBe(0)

    await chat.readChat('bob', first.id, sent.id + 1_000_000)
    expect((await chat.chatsFor('bob'))[0]!.unread).toBe(0)
    await chat.sendChatMessage('ala', first.id, 'jesteś?')
    expect((await chat.chatsFor('bob'))[0]!.unread, 'zmyslony numer nie polyka nastepnych').toBe(1)
  })

  it('w bazie leza tylko szyfrogramy', async () => {
    const rows = await db.q<{ body: Buffer }>('SELECT body FROM chat_message')
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(row.body.toString('utf8')).not.toContain('cze')
  })

  it('obcy nie widzi rozmowy i nic w niej nie zrobi', async () => {
    const [dm] = await chat.chatsFor('ala')
    for (const attempt of [
      () => chat.chatMessages('dan', dm!.id),
      () => chat.sendChatMessage('dan', dm!.id, 'x'),
      () => chat.readChat('dan', dm!.id, 1),
      () => chat.deleteChatMessage('dan', dm!.id, dm!.last!.id),
      () => chat.addToGroup('ala', dm!.id, ['cyd']),
      () => chat.removeFromGroup('ala', dm!.id, 'bob'),
    ]) await expect(attempt()).rejects.toMatchObject({ statusCode: 404 })
    expect(await chat.chatMessageFor('dan', dm!.id, dm!.last!.id)).toBeNull()
  })

  it('usunac mozna tylko swoje, i tresc naprawde znika', async () => {
    const [dm] = await chat.chatsFor('ala')
    const { id } = await chat.sendChatMessage('ala', dm!.id, 'pomylka')
    await expect(chat.deleteChatMessage('bob', dm!.id, id)).rejects.toMatchObject({ statusCode: 404 })
    await chat.deleteChatMessage('ala', dm!.id, id)
    expect((await db.one<any>('SELECT body FROM chat_message WHERE id = $1', [id])).body).toBeNull()
    expect((await chat.chatMessages('bob', dm!.id)).messages.at(-1)).toMatchObject({ id, body: null })
  })

  it('grupa: tylko wlasni znajomi, nowy nie widzi tego, co bylo wczesniej', async () => {
    await expect(chat.createGroup('ala', 'Ekipa', ['dan'])).rejects.toMatchObject({ statusCode: 400 })
    const group = await chat.createGroup('ala', 'Ekipa', ['bob', 'dan'])
    expect(group).toMatchObject({ kind: 'group', name: 'Ekipa', ownerId: 'ala' })
    expect(group.members.map(m => m.id).sort()).toEqual(['ala', 'bob'])

    await chat.sendChatMessage('bob', group.id, 'przed cyd')
    await chat.addToGroup('ala', group.id, ['cyd'])
    await chat.sendChatMessage('bob', group.id, 'po cyd')

    expect(await texts('cyd', group.id)).toEqual(['po cyd'])
    expect(await texts('ala', group.id)).toEqual(['przed cyd', 'po cyd'])
    expect((await chat.chatMessages('cyd', group.id)).messages[0]).toMatchObject({ kind: 'added', body: 'cyd' })

    await expect(chat.renameGroup('bob', group.id, 'Moja')).rejects.toMatchObject({ statusCode: 403 })
    await expect(chat.removeFromGroup('bob', group.id, 'cyd')).rejects.toMatchObject({ statusCode: 403 })
    expect((await chat.renameGroup('ala', group.id, 'Nowa')).name).toBe('Nowa')
  })

  it('zablokowany w grupie jest niewidoczny, a rozmowa z nim zamknieta', async () => {
    const [group] = (await chat.chatsFor('ala')).filter(c => c.kind === 'group')
    const [dm] = (await chat.chatsFor('ala')).filter(c => c.kind === 'dm')
    await db.exec(`INSERT INTO user_block (user_id, blocked_id, created) VALUES ('ala', 'bob', 1)`)
    await db.exec(`DELETE FROM friendship WHERE requester_id = 'ala' AND addressee_id = 'bob'`)

    const { id } = await chat.sendChatMessage('bob', group!.id, 'halo')
    expect(await texts('ala', group!.id)).toEqual([])
    expect(await chat.chatMessageFor('ala', group!.id, id)).toBeNull()
    expect(await chat.chatMessageFor('cyd', group!.id, id)).toMatchObject({ body: 'halo' })
    expect((await chat.chatFor('ala', group!.id)).unread).toBe(0)

    await expect(chat.sendChatMessage('bob', dm!.id, 'x')).rejects.toMatchObject({ statusCode: 403 })
    expect((await chat.chatFor('bob', dm!.id)).writable).toBe(false)
  })

  it('stronicowanie wstecz', async () => {
    const [group] = (await chat.chatsFor('cyd')).filter(c => c.kind === 'group')
    for (let i = 0; i < 60; i++) await chat.sendChatMessage('cyd', group!.id, `n${i}`)
    const page = await chat.chatMessages('cyd', group!.id)
    expect(page.messages).toHaveLength(50)
    expect(page.more).toBe(true)
    expect(page.messages.at(-1)!.body).toBe('n59')

    const older = await chat.chatMessages('cyd', group!.id, page.messages[0]!.id)
    expect(older.messages.at(-1)!.body).toBe('n9')
    expect(older.more).toBe(false)
  })

  it('zdarzenie trafia do adresatow, takze z innej repliki', async () => {
    const got: string[] = []
    const stop = hub.subscribeChat('cyd', e => got.push(`cyd:${e.type}`), () => {})
    const stopDan = hub.subscribeChat('dan', e => got.push(`dan:${e.type}`), () => {})
    const [group] = (await chat.chatsFor('cyd')).filter(c => c.kind === 'group')

    await chat.sendChatMessage('bob', group!.id, 'na zywo')
    expect(got).toEqual(['cyd:message'])

    await new Promise(r => setTimeout(r, 500))
    expect(got, 'wlasny NOTIFY nie dostarcza drugi raz').toEqual(['cyd:message'])

    await db.exec(`SELECT pg_notify('spectra_chat', $1)`,
      [JSON.stringify({ from: 'inna-replika', to: ['cyd'], event: { type: 'chat', chat: group!.id } })])
    await new Promise(r => setTimeout(r, 500))
    expect(got).toEqual(['cyd:message', 'cyd:chat'])
    stop()
    stopDan()
  })

  it('najstarszy strumien ustepuje, gdy konto otworzy ich za duzo', () => {
    let closed = 0
    const stops = Array.from({ length: 10 }, () => hub.subscribeChat('ala', () => {}, () => { closed++ }))
    expect(closed).toBe(2)
    for (const stop of stops) stop()
  })

  it('wlasciciel odchodzi: grupa przechodzi dalej, a pusta znika', async () => {
    const [group] = (await chat.chatsFor('ala')).filter(c => c.kind === 'group')
    await chat.removeFromGroup('ala', group!.id, 'ala')
    const after = await chat.chatFor('cyd', group!.id)
    expect(after.ownerId).toBe('bob')
    expect(after.last).toMatchObject({ kind: 'left', body: 'ala' })

    await chat.removeFromGroup('bob', group!.id, 'cyd')
    await chat.removeFromGroup('bob', group!.id, 'bob')
    expect(await db.one('SELECT 1 FROM chat WHERE id = $1', [group!.id])).toBeUndefined()
  })

  it('usuniecie konta nie zostawia polowy rozmowy ani bezpanskiej grupy', async () => {
    const dm = await chat.openDm('ala', 'cyd')
    const group = await chat.createGroup('ala', 'Druga', ['cyd'])
    await chat.leaveAllChats('ala')
    await db.exec(`DELETE FROM "user" WHERE id = 'ala'`)

    expect(await db.one('SELECT 1 FROM chat WHERE id = $1', [dm.id])).toBeUndefined()
    expect((await chat.chatFor('cyd', group.id)).ownerId).toBe('cyd')
  })
})
