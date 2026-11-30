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
    (await chat.chatMessages(who, id)).messages.filter(m => m.kind === 'text' && m.body !== null).map(m => m.body)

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

    const sent = await chat.sendChatMessage('ala', first.id, { text: 'cześć' })
    expect(sent).toMatchObject({ body: 'cześć', author: { id: 'ala' }, kind: 'text' })

    const [seen] = await chat.chatsFor('bob')
    expect(seen).toMatchObject({ id: first.id, unread: 1, writable: true, last: { body: 'cześć' } })
    expect((await chat.chatsFor('ala'))[0]!.unread).toBe(0)

    await chat.readChat('bob', first.id, sent.id + 1_000_000)
    expect((await chat.chatsFor('bob'))[0]!.unread).toBe(0)
    await chat.sendChatMessage('ala', first.id, { text: 'jesteś?' })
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
      () => chat.sendChatMessage('dan', dm!.id, { text: 'x' }),
      () => chat.readChat('dan', dm!.id, 1),
      () => chat.deleteChatMessage('dan', dm!.id, dm!.last!.id),
      () => chat.addToGroup('ala', dm!.id, ['cyd']),
      () => chat.removeFromGroup('ala', dm!.id, 'bob'),
    ]) await expect(attempt()).rejects.toMatchObject({ statusCode: 404 })
    expect(await chat.chatMessageFor('dan', dm!.id, dm!.last!.id)).toBeNull()
  })

  it('usunac mozna tylko swoje, i tresc naprawde znika', async () => {
    const [dm] = await chat.chatsFor('ala')
    const { id } = await chat.sendChatMessage('ala', dm!.id, { text: 'pomylka' })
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

    await chat.sendChatMessage('bob', group.id, { text: 'przed cyd' })
    await chat.addToGroup('ala', group.id, ['cyd'])
    await chat.sendChatMessage('bob', group.id, { text: 'po cyd' })

    expect(await texts('cyd', group.id)).toEqual(['po cyd'])
    expect(await texts('ala', group.id)).toEqual(['przed cyd', 'po cyd'])
    expect((await chat.chatMessages('cyd', group.id)).messages[0]).toMatchObject({ kind: 'added', body: 'cyd' })

    await expect(chat.renameGroup('bob', group.id, 'Moja')).rejects.toMatchObject({ statusCode: 403 })
    await expect(chat.removeFromGroup('bob', group.id, 'cyd')).rejects.toMatchObject({ statusCode: 403 })
    expect((await chat.renameGroup('ala', group.id, 'Nowa')).name).toBe('Nowa')
  })

  it('odpowiedz pokazuje cytat, ale nie komus, kto go nie mial prawa widziec', async () => {
    const [group] = (await chat.chatsFor('ala')).filter(c => c.kind === 'group')
    const old = (await chat.chatMessages('ala', group!.id)).messages.find(m => m.body === 'przed cyd')!
    const { id, reply } = await chat.sendChatMessage('ala', group!.id, { text: 'odpowiadam', replyTo: old.id })
    expect(reply).toMatchObject({ id: old.id, author: { id: 'bob' }, body: 'przed cyd' })
    expect((await chat.chatMessageFor('cyd', group!.id, id))!.reply).toEqual({ id: old.id, author: null, body: null })

    // Neither a message from before they joined nor one from another chat.
    const [dm] = (await chat.chatsFor('ala')).filter(c => c.kind === 'dm')
    await expect(chat.sendChatMessage('cyd', group!.id, { text: 'x', replyTo: old.id })).rejects.toMatchObject({ statusCode: 404 })
    await expect(chat.sendChatMessage('ala', group!.id, { text: 'x', replyTo: dm!.last!.id })).rejects.toMatchObject({ statusCode: 404 })

    const fresh = await chat.sendChatMessage('bob', group!.id, { text: 'zaraz znikne' })
    const answer = await chat.sendChatMessage('cyd', group!.id, { text: 'na co?', replyTo: fresh.id })
    await chat.deleteChatMessage('bob', group!.id, fresh.id)
    expect((await chat.chatMessageFor('cyd', group!.id, answer.id))!.reply).toMatchObject({ author: { id: 'bob' }, body: null })
    await chat.deleteChatMessage('cyd', group!.id, answer.id)
    await chat.deleteChatMessage('ala', group!.id, id)
  })

  it('reakcje: kazdy swoje, zaszyfrowane, znikaja z wiadomoscia', async () => {
    const [group] = (await chat.chatsFor('ala')).filter(c => c.kind === 'group')
    const { id } = await chat.sendChatMessage('ala', group!.id, { text: 'dobre?' })
    await chat.reactToChat('cyd', group!.id, id, '👍', true)
    await chat.reactToChat('cyd', group!.id, id, '👍', true)
    await chat.reactToChat('bob', group!.id, id, '👍', true)
    const seen = await chat.reactToChat('bob', group!.id, id, '🔥', true)
    expect(seen.reactions).toEqual([{ emoji: '👍', users: ['bob', 'cyd'] }, { emoji: '🔥', users: ['bob'] }])
    expect((await chat.chatMessages('ala', group!.id)).messages.at(-1)!.reactions).toHaveLength(2)

    for (const row of await db.q<{ emoji: Buffer }>('SELECT emoji FROM chat_reaction')) {
      expect(row.emoji.toString('utf8')).not.toContain('👍')
    }

    const fewer = await chat.reactToChat('bob', group!.id, id, '👍', false)
    expect(fewer.reactions[0]!.users).toEqual(['cyd'])
    await expect(chat.reactToChat('dan', group!.id, id, '👍', true)).rejects.toMatchObject({ statusCode: 404 })

    await chat.deleteChatMessage('ala', group!.id, id)
    expect(await db.q('SELECT 1 FROM chat_reaction WHERE message_id = $1', [id])).toEqual([])
    await expect(chat.reactToChat('bob', group!.id, id, '👍', true)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('paczka w czacie: migawka, zywa wersja, wygasniecie, cudzy kod', async () => {
    const [group] = (await chat.chatsFor('ala')).filter(c => c.kind === 'group')
    const soon = Date.now() + 60_000
    await db.exec(`DELETE FROM shares WHERE code IN ('CHATAA', 'CHATBB')`)
    await db.exec(
      `INSERT INTO shares (code, created, expires, name, mc_version, loader, mods, owner_id, revision, uploaded)
       VALUES ('CHATAA', $1, $2, 'Paczka', '1.21.1', 'fabric', 12, 'ala', 3, TRUE)`, [Date.now() - 1000, soon])

    const sent = await chat.sendChatMessage('ala', group!.id, { share: 'chataa' })
    expect(sent).toMatchObject({
      kind: 'instance', body: 'Paczka',
      share: { code: 'CHATAA', name: 'Paczka', mcVersion: '1.21.1', loader: 'fabric', mods: 12, revision: 3 },
    })
    const expires = async () => Number((await db.one<any>(`SELECT expires FROM shares WHERE code = 'CHATAA'`)).expires)
    expect(await expires(), 'wyslanie przez wlasciciela odnawia').toBeGreaterThan(soon + 86_400_000)

    // Somebody passing it on does not keep another person's files alive.
    await db.exec(`UPDATE shares SET expires = $1, revision = 4 WHERE code = 'CHATAA'`, [soon])
    const passed = await chat.sendChatMessage('cyd', group!.id, { share: 'CHATAA' })
    expect(await expires()).toBe(soon)
    expect((await chat.chatMessageFor('bob', group!.id, sent.id))!.share!.revision, 'karta zna najnowsza rewizje').toBe(4)
    expect((await chat.chatFor('bob', group!.id)).last).toMatchObject({ kind: 'instance', body: 'Paczka' })

    await db.exec(`UPDATE shares SET expires = 1 WHERE code = 'CHATAA'`)
    expect((await chat.chatMessageFor('bob', group!.id, sent.id))!.share).toMatchObject({ name: 'Paczka', revision: null })
    await expect(chat.sendChatMessage('ala', group!.id, { share: 'CHATAA' })).rejects.toMatchObject({ statusCode: 404 })

    // The same letters given to somebody else's pack later on.
    await db.exec(`UPDATE shares SET created = $1, expires = $1 WHERE code = 'CHATAA'`, [Date.now() + 60_000])
    expect((await chat.chatMessageFor('bob', group!.id, sent.id))!.share!.revision).toBeNull()

    await chat.deleteChatMessage('cyd', group!.id, passed.id)
    expect((await chat.chatMessageFor('bob', group!.id, passed.id))).toMatchObject({ body: null, share: null })
    await chat.deleteChatMessage('ala', group!.id, sent.id)
    await expect(chat.sendChatMessage('ala', group!.id, {})).rejects.toMatchObject({ statusCode: 400 })
  })

  it('zablokowany w grupie jest niewidoczny, a rozmowa z nim zamknieta', async () => {
    const [group] = (await chat.chatsFor('ala')).filter(c => c.kind === 'group')
    const [dm] = (await chat.chatsFor('ala')).filter(c => c.kind === 'dm')
    await db.exec(`INSERT INTO user_block (user_id, blocked_id, created) VALUES ('ala', 'bob', 1)`)
    await db.exec(`DELETE FROM friendship WHERE requester_id = 'ala' AND addressee_id = 'bob'`)

    const { id } = await chat.sendChatMessage('bob', group!.id, { text: 'halo' })
    expect(await texts('ala', group!.id)).toEqual([])
    expect(await chat.chatMessageFor('ala', group!.id, id)).toBeNull()
    expect(await chat.chatMessageFor('cyd', group!.id, id)).toMatchObject({ body: 'halo' })
    expect((await chat.chatFor('ala', group!.id)).unread).toBe(0)

    await expect(chat.sendChatMessage('bob', dm!.id, { text: 'x' })).rejects.toMatchObject({ statusCode: 403 })
    expect((await chat.chatFor('bob', dm!.id)).writable).toBe(false)
  })

  it('stronicowanie wstecz', async () => {
    const [group] = (await chat.chatsFor('cyd')).filter(c => c.kind === 'group')
    for (let i = 0; i < 60; i++) await chat.sendChatMessage('cyd', group!.id, { text: `n${i}` })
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

    await chat.sendChatMessage('bob', group!.id, { text: 'na zywo' })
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
