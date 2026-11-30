import { openChat, requireChatKey, sealChat } from './chat-crypto'
import { publishChat } from './chat-hub'
import { exec, one, q } from './db'
import { newId } from './ids'
import { expiryFor, normalizeCode, shareRole } from './share'
import { areFriends } from './social'

export const MAX_CHAT_TEXT = 2000
export const MAX_CHAT_NAME = 60
export const MAX_CHAT_MEMBERS = 20
export const CHAT_PAGE = 50
export const MAX_CHAT_REACTIONS = 10

export type ChatMessageKind = 'text' | 'instance' | 'created' | 'added' | 'left' | 'removed' | 'renamed'

export interface ChatPerson {
  id: string
  name: string | null
  username: string | null
  image: string | null
}

/** A pack sent as a message: what it was then, and whether it can be had now. */
export interface ChatShare {
  code: string
  name: string
  mcVersion: string | null
  loader: string | null
  mods: number
  /** Null once the pack has expired or was taken back. */
  revision: number | null
}

export interface ChatMessageView {
  id: number
  chat: string
  author: ChatPerson
  kind: ChatMessageKind
  /** Null once deleted. For the kinds that are not text: who or what it is about. */
  body: string | null
  share: ChatShare | null
  /** `body` is null when the message answered is gone or was never theirs to see. */
  reply: { id: number, author: ChatPerson | null, body: string | null } | null
  reactions: { emoji: string, users: string[] }[]
  created: number
}

export interface ChatView {
  id: string
  kind: 'dm' | 'group'
  name: string | null
  ownerId: string | null
  members: ChatPerson[]
  last: ChatMessageView | null
  unread: number
  updated: number
  /** Whether there is still somebody on the other side who accepts messages. */
  writable: boolean
}

export function dmKey(a: string, b: string): string {
  return [a, b].sort().join(':')
}

/** What may be stored as a message, or null when there is nothing left of it. */
export function cleanChatText(input: unknown): string | null {
  if (typeof input !== 'string') return null
  // Control characters have no business in a message; new lines and tabs do.
  const text = input.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim()
  return text && text.length <= MAX_CHAT_TEXT ? text : null
}

export function cleanChatName(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const name = input.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return name ? name.slice(0, MAX_CHAT_NAME).trim() : null
}

const ONE_EMOJI = new RegExp('^\\p{RGI_Emoji}$', 'v')

/** Exactly one emoji, as everybody's keyboard would type it. */
export function cleanChatEmoji(input: unknown): string | null {
  return typeof input === 'string' && input.length <= 40 && ONE_EMOJI.test(input) ? input : null
}

/** A message id from a request: a positive whole number, or null. */
export function chatMessageId(input: unknown): number | null {
  const id = Number(input)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

/** A bounded list of distinct ids that are not the caller. */
export function cleanChatIds(input: unknown, meId: string): string[] {
  if (!Array.isArray(input)) return []
  return [...new Set(input.filter((id): id is string => typeof id === 'string' && !!id && id !== meId))]
    .slice(0, MAX_CHAT_MEMBERS)
}

const boundMessage = (chatId: string, authorId: string) => `message:${chatId}:${authorId}`
const boundName = (chatId: string) => `name:${chatId}`
const boundReaction = (messageId: number, userId: string) => `reaction:${messageId}:${userId}`

const REPLY_PREVIEW = 200

// $1 is always the person looking. What they may see is decided here and
// nowhere else: nothing from before they joined, nothing by somebody they
// blocked, and the same for the message being answered.
const VIEW_COLUMNS = `x.id, x.chat_id, x.author_id, x.kind, x.body, x.created, x.reply_to, x.share_code,
  u.name AS author_name, u.username AS author_username, u.image AS author_image,
  r.author_id AS r_author, r.kind AS r_kind, r.body AS r_body,
  ru.name AS r_name, ru.username AS r_username, ru.image AS r_image,
  s.revision AS s_revision`

// A code can be handed out again long after a pack is gone, so a pack made
// later than the message is a different one.
const VIEW_FROM = `chat_message x
  JOIN chat_member m ON m.chat_id = x.chat_id AND m.user_id = $1
  JOIN "user" u ON u.id = x.author_id
  LEFT JOIN chat_message r ON r.id = x.reply_to AND r.chat_id = x.chat_id AND r.id > m.from_id
    AND NOT EXISTS (SELECT 1 FROM user_block b WHERE b.user_id = $1 AND b.blocked_id = r.author_id)
  LEFT JOIN "user" ru ON ru.id = r.author_id
  LEFT JOIN shares s ON s.code = x.share_code AND s.created <= x.created AND s.uploaded
    AND s.expires > extract(epoch FROM now()) * 1000`

const VIEW_WHERE = `x.id > m.from_id
  AND NOT EXISTS (SELECT 1 FROM user_block b WHERE b.user_id = $1 AND b.blocked_id = x.author_id)`

const noChat = () => createError({ statusCode: 404, statusMessage: 'no such chat' })

interface Snapshot { name: string, mcVersion: string | null, loader: string | null, mods: number }

/** The text of a stored message, with a pack reduced to its name. */
function openBody(r: { id: unknown, chat_id: string, author_id: string, kind: string, body: Buffer | null }) {
  const text = r.body ? openChat(r.body, boundMessage(r.chat_id, r.author_id)) : null
  if (r.kind !== 'instance' || text === null) return { text, snapshot: null }
  const snapshot = JSON.parse(text) as Snapshot
  return { text: snapshot.name, snapshot }
}

function toMessage(r: any, reactions: ChatMessageView['reactions'] = []): ChatMessageView {
  const { text, snapshot } = openBody(r)
  return {
    id: Number(r.id),
    chat: r.chat_id,
    author: { id: r.author_id, name: r.author_name, username: r.author_username, image: r.author_image },
    kind: r.kind,
    body: text,
    share: snapshot && r.share_code
      ? { code: r.share_code, ...snapshot, revision: r.s_revision ?? null }
      : null,
    reply: r.reply_to
      ? {
          id: Number(r.reply_to),
          author: r.r_author ? { id: r.r_author, name: r.r_name, username: r.r_username, image: r.r_image } : null,
          body: r.r_author
            ? openBody({ id: r.reply_to, chat_id: r.chat_id, author_id: r.r_author, kind: r.r_kind, body: r.r_body })
                .text?.slice(0, REPLY_PREVIEW) ?? null
            : null,
        }
      : null,
    reactions,
    created: Number(r.created),
  }
}

async function withReactions(userId: string, rows: any[]): Promise<ChatMessageView[]> {
  if (!rows.length) return []
  const given = await q<{ message_id: string, user_id: string, emoji: Buffer }>(
    `SELECT c.message_id, c.user_id, c.emoji FROM chat_reaction c
     WHERE c.message_id = ANY($2::bigint[])
       AND NOT EXISTS (SELECT 1 FROM user_block b WHERE b.user_id = $1 AND b.blocked_id = c.user_id)
     ORDER BY c.message_id, c.user_id`,
    [userId, rows.map(r => r.id)],
  )
  const byMessage = new Map<number, Map<string, string[]>>()
  for (const g of given) {
    const id = Number(g.message_id)
    const list = openChat(g.emoji, boundReaction(id, g.user_id))
    const emojis = byMessage.get(id) ?? new Map<string, string[]>()
    byMessage.set(id, emojis)
    for (const emoji of list ? JSON.parse(list) as string[] : []) {
      emojis.set(emoji, [...(emojis.get(emoji) ?? []), g.user_id])
    }
  }
  return rows.map(r => toMessage(r,
    // By the emoji itself, so nothing jumps when people come and go.
    [...(byMessage.get(Number(r.id)) ?? [])]
      .map(([emoji, users]) => ({ emoji, users }))
      .sort((a, b) => (a.emoji < b.emoji ? -1 : 1))))
}

// Every route goes through this: a chat you are not in does not exist.
export async function chatMembership(chatId: string, userId: string) {
  const row = await one<any>(
    `SELECT c.kind, c.owner_id, m.from_id FROM chat_member m JOIN chat c ON c.id = m.chat_id
     WHERE m.chat_id = $1 AND m.user_id = $2`,
    [chatId, userId],
  )
  if (!row) throw noChat()
  return { kind: row.kind as 'dm' | 'group', ownerId: row.owner_id as string | null, fromId: Number(row.from_id) }
}

export async function chatMemberIds(chatId: string): Promise<string[]> {
  const rows = await q<{ user_id: string }>('SELECT user_id FROM chat_member WHERE chat_id = $1', [chatId])
  return rows.map(r => r.user_id)
}

export async function chatsFor(userId: string, chatId: string | null = null): Promise<ChatView[]> {
  requireChatKey()
  const rows = await q<any>(
    `SELECT c.id, c.kind, c.name, c.owner_id, c.updated,
            l.id AS l_id, l.author_id, l.kind AS l_kind, l.body, l.created AS l_created,
            l.author_name, l.author_username, l.author_image,
            (SELECT count(*)::int FROM (
               SELECT 1 FROM chat_message x
               WHERE x.chat_id = c.id AND x.id > greatest(m.last_read, m.from_id)
                 AND x.kind IN ('text', 'instance') AND x.body IS NOT NULL AND x.author_id <> $1
                 AND NOT EXISTS (SELECT 1 FROM user_block b WHERE b.user_id = $1 AND b.blocked_id = x.author_id)
               LIMIT 100
             ) waiting) AS unread,
            (c.kind = 'group' OR EXISTS (
               SELECT 1 FROM chat_member o
               JOIN friendship f ON f.status = 'accepted'
                AND ((f.requester_id = $1 AND f.addressee_id = o.user_id)
                  OR (f.addressee_id = $1 AND f.requester_id = o.user_id))
               WHERE o.chat_id = c.id AND o.user_id <> $1
             )) AS writable
     FROM chat_member m
     JOIN chat c ON c.id = m.chat_id
     LEFT JOIN LATERAL (
       SELECT x.id, x.author_id, x.kind, x.body, x.created,
              u.name AS author_name, u.username AS author_username, u.image AS author_image
       FROM chat_message x JOIN "user" u ON u.id = x.author_id
       WHERE x.chat_id = c.id AND x.id > m.from_id
         AND NOT EXISTS (SELECT 1 FROM user_block b WHERE b.user_id = $1 AND b.blocked_id = x.author_id)
       ORDER BY x.id DESC LIMIT 1
     ) l ON TRUE
     WHERE m.user_id = $1
       AND ($2::text IS NULL OR c.id = $2)
       -- A direct chat nobody has written in yet is not worth a row.
       AND (c.kind = 'group' OR l.id IS NOT NULL OR $2::text IS NOT NULL)
     ORDER BY c.updated DESC LIMIT 200`,
    [userId, chatId],
  )
  if (!rows.length) return []

  const people = await q<any>(
    `SELECT m.chat_id, u.id, u.name, u.username, u.image
     FROM chat_member m JOIN "user" u ON u.id = m.user_id
     WHERE m.chat_id = ANY($1::text[]) ORDER BY m.joined, u.id`,
    [rows.map(r => r.id)],
  )
  const members = new Map<string, ChatPerson[]>()
  for (const { chat_id, ...person } of people) {
    members.set(chat_id, [...(members.get(chat_id) ?? []), person])
  }

  return rows.map(r => ({
    id: r.id,
    kind: r.kind,
    name: r.name ? openChat(r.name, boundName(r.id)) : null,
    ownerId: r.owner_id,
    members: members.get(r.id) ?? [],
    last: r.l_id
      ? toMessage({ ...r, id: r.l_id, chat_id: r.id, kind: r.l_kind, created: r.l_created })
      : null,
    unread: r.unread,
    updated: Number(r.updated),
    writable: r.writable,
  }))
}

export async function chatFor(userId: string, chatId: string): Promise<ChatView> {
  const [chat] = await chatsFor(userId, chatId)
  if (!chat) throw noChat()
  return chat
}

export async function chatMessages(userId: string, chatId: string, before = 0) {
  requireChatKey()
  await chatMembership(chatId, userId)
  // sql-safe: the VIEW_ fragments are constants above
  const rows = await q<any>(
    `SELECT ${VIEW_COLUMNS} FROM ${VIEW_FROM}
     WHERE x.chat_id = $2 AND ($3::bigint = 0 OR x.id < $3::bigint) AND ${VIEW_WHERE}
     ORDER BY x.id DESC LIMIT $4`,
    [userId, chatId, before, CHAT_PAGE + 1],
  )
  const page = rows.slice(0, CHAT_PAGE).reverse()
  return { messages: await withReactions(userId, page), more: rows.length > CHAT_PAGE }
}

/** One message as this person may see it, or null when they may not. */
export async function chatMessageFor(userId: string, chatId: string, id: number): Promise<ChatMessageView | null> {
  // sql-safe: the VIEW_ fragments are constants above
  const rows = await q<any>(
    `SELECT ${VIEW_COLUMNS} FROM ${VIEW_FROM} WHERE x.chat_id = $2 AND x.id = $3 AND ${VIEW_WHERE}`,
    [userId, chatId, id],
  )
  const [message] = await withReactions(userId, rows)
  return message ?? null
}

export async function openDm(meId: string, peerId: string): Promise<ChatView> {
  requireChatKey()
  if (!await areFriends(meId, peerId)) {
    throw createError({ statusCode: 404, statusMessage: 'no such friend' })
  }
  const now = Date.now()
  await exec(
    `INSERT INTO chat (id, kind, dm_key, created, updated) VALUES ($1, 'dm', $2, $3, $3)
     ON CONFLICT (dm_key) DO NOTHING`,
    [newId(), dmKey(meId, peerId), now],
  )
  const chat = await one<{ id: string }>('SELECT id FROM chat WHERE dm_key = $1', [dmKey(meId, peerId)])
  if (!chat) throw noChat()
  await exec(
    `INSERT INTO chat_member (chat_id, user_id, joined) SELECT $1, unnest($2::text[]), $3
     ON CONFLICT DO NOTHING`,
    [chat.id, [meId, peerId], now],
  )
  return await chatFor(meId, chat.id)
}

async function friendsAmong(meId: string, ids: string[]): Promise<ChatPerson[]> {
  return await q<ChatPerson>(
    `SELECT u.id, u.name, u.username, u.image FROM "user" u
     JOIN friendship f ON f.status = 'accepted'
      AND ((f.requester_id = $1 AND f.addressee_id = u.id) OR (f.addressee_id = $1 AND f.requester_id = u.id))
     WHERE u.id = ANY($2::text[])`,
    [meId, ids],
  )
}

const labels = (people: ChatPerson[]) => people.map(p => p.username || p.name || '—').join(', ')

/** A line about the group itself, written in the name of whoever did it. */
async function note(chatId: string, authorId: string, kind: ChatMessageKind, about: string): Promise<number> {
  const row = await one<{ id: string }>(
    `WITH written AS (
       INSERT INTO chat_message (chat_id, author_id, kind, body, created)
       VALUES ($1, $2, $3, $4, $5::bigint) RETURNING id
     ), touched AS (UPDATE chat SET updated = $5::bigint WHERE id = $1)
     SELECT id FROM written`,
    [chatId, authorId, kind, sealChat(about, boundMessage(chatId, authorId)), Date.now()],
  )
  return Number(row!.id)
}

/** Tells everyone in the group that it changed, and shows them the line about it. */
async function announce(chatId: string, id: number, alsoTo: string[] = []) {
  const inside = await chatMemberIds(chatId)
  await publishChat([...inside, ...alsoTo], { type: 'chat', chat: chatId })
  await publishChat(inside, { type: 'message', chat: chatId, id })
}

async function groupOwnedBy(chatId: string, meId: string) {
  const { kind, ownerId } = await chatMembership(chatId, meId)
  if (kind !== 'group') throw noChat()
  return ownerId === meId
}

const ownersOnly = () => createError({ statusCode: 403, statusMessage: 'only the owner can do that' })

export async function createGroup(meId: string, name: string, userIds: string[]): Promise<ChatView> {
  requireChatKey()
  const friends = await friendsAmong(meId, userIds.slice(0, MAX_CHAT_MEMBERS - 1))
  if (!friends.length) throw createError({ statusCode: 400, statusMessage: 'pick at least one friend' })

  const id = newId()
  await exec(
    `WITH made AS (
       INSERT INTO chat (id, kind, name, owner_id, created, updated)
       VALUES ($1, 'group', $2, $3, $4::bigint, $4::bigint) RETURNING id
     )
     INSERT INTO chat_member (chat_id, user_id, joined) SELECT made.id, unnest($5::text[]), $4::bigint FROM made`,
    [id, sealChat(name, boundName(id)), meId, Date.now(), [meId, ...friends.map(f => f.id)]],
  )
  await announce(id, await note(id, meId, 'created', name))
  return await chatFor(meId, id)
}

export async function addToGroup(meId: string, chatId: string, userIds: string[]): Promise<ChatView> {
  requireChatKey()
  await groupOwnedBy(chatId, meId)

  const present = await chatMemberIds(chatId)
  const friends = (await friendsAmong(meId, userIds)).filter(f => !present.includes(f.id))
  if (!friends.length) throw createError({ statusCode: 400, statusMessage: 'pick at least one friend' })
  if (present.length + friends.length > MAX_CHAT_MEMBERS) {
    throw createError({ statusCode: 409, statusMessage: `a group holds at most ${MAX_CHAT_MEMBERS} people` })
  }

  await exec(
    `INSERT INTO chat_member (chat_id, user_id, joined, from_id)
     SELECT $1, unnest($2::text[]), $3, coalesce((SELECT max(id) FROM chat_message WHERE chat_id = $1), 0)
     ON CONFLICT DO NOTHING`,
    [chatId, friends.map(f => f.id), Date.now()],
  )
  await announce(chatId, await note(chatId, meId, 'added', labels(friends)))
  return await chatFor(meId, chatId)
}

export async function renameGroup(meId: string, chatId: string, name: string): Promise<ChatView> {
  requireChatKey()
  if (!await groupOwnedBy(chatId, meId)) throw ownersOnly()

  await exec('UPDATE chat SET name = $1 WHERE id = $2', [sealChat(name, boundName(chatId)), chatId])
  await announce(chatId, await note(chatId, meId, 'renamed', name))
  return await chatFor(meId, chatId)
}

/** Leaving when it is yourself, removing when the owner picks somebody else. */
export async function removeFromGroup(meId: string, chatId: string, userId: string): Promise<void> {
  requireChatKey()
  const mine = await groupOwnedBy(chatId, meId)
  if (userId !== meId && !mine) throw ownersOnly()

  const gone = await one<ChatPerson>(
    `WITH out AS (DELETE FROM chat_member WHERE chat_id = $1 AND user_id = $2 RETURNING user_id)
     SELECT u.id, u.name, u.username, u.image FROM out JOIN "user" u ON u.id = out.user_id`,
    [chatId, userId],
  )
  if (!gone) throw createError({ statusCode: 404, statusMessage: 'not in this group' })

  // Nobody left: the group goes, and everything said in it.
  if (await exec(
    `DELETE FROM chat WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM chat_member WHERE chat_id = $1)`,
    [chatId],
  )) {
    await publishChat([userId], { type: 'chat', chat: chatId })
    return
  }
  await handOverGroups(userId, chatId)
  const id = await note(chatId, meId, userId === meId ? 'left' : 'removed', labels([gone]))
  await announce(chatId, id, [userId])
}

/** Gives groups this person owns to whoever has been in them the longest. */
function handOverGroups(userId: string, chatId: string | null = null) {
  return exec(
    `UPDATE chat SET owner_id = (
       SELECT m.user_id FROM chat_member m
       WHERE m.chat_id = chat.id AND m.user_id <> $1 ORDER BY m.joined, m.user_id LIMIT 1
     )
     WHERE kind = 'group' AND owner_id = $1 AND ($2::text IS NULL OR id = $2)`,
    [userId, chatId],
  )
}

/**
 * Before an account goes away. The cascades take the memberships and messages;
 * this is what they would leave behind — half of a direct chat, and groups with
 * nobody in charge or nobody in them.
 */
export async function leaveAllChats(userId: string): Promise<void> {
  await exec(
    `DELETE FROM chat WHERE kind = 'dm'
       AND id IN (SELECT chat_id FROM chat_member WHERE user_id = $1)`,
    [userId],
  )
  await handOverGroups(userId)
  await exec(
    `DELETE FROM chat WHERE kind = 'group'
       AND id IN (SELECT chat_id FROM chat_member WHERE user_id = $1)
       AND NOT EXISTS (SELECT 1 FROM chat_member m WHERE m.chat_id = chat.id AND m.user_id <> $1)`,
    [userId],
  )
}

/** The pack behind a code, as it is now. Sending one keeps it alive for a while longer. */
async function packForChat(meId: string, input: string) {
  const code = normalizeCode(input)
  const now = Date.now()
  const share = await one<any>(
    `SELECT s.name, s.mc_version, s.loader, s.mods, s.owner_id, r.can_push
     FROM shares s LEFT JOIN share_recipient r ON r.code = s.code AND r.user_id = $2
     WHERE s.code = $1 AND s.expires > $3 AND s.uploaded`,
    [code, meId, now],
  )
  if (!share) throw createError({ statusCode: 404, statusMessage: 'this code does not exist or has expired' })

  // Only for whoever could extend it anyway: passing a pack on is not a reason
  // to keep somebody else's files.
  if (shareRole(share.owner_id, meId, share.can_push)) {
    await exec('UPDATE shares SET expires = greatest(expires, $1) WHERE code = $2', [expiryFor(now), code])
  }
  const snapshot: Snapshot = {
    name: share.name ?? code, mcVersion: share.mc_version, loader: share.loader, mods: share.mods,
  }
  return { code, snapshot }
}

export interface ChatDraft {
  text?: string | null
  share?: string | null
  replyTo?: number | null
  nonce?: string
}

export async function sendChatMessage(meId: string, chatId: string, draft: ChatDraft) {
  requireChatKey()
  const { kind } = await chatMembership(chatId, meId)
  const everyone = await chatMemberIds(chatId)
  const peer = everyone.find(id => id !== meId)
  // Blocking ends the friendship, so this one question covers both.
  if (kind === 'dm' && (!peer || !await areFriends(meId, peer))) {
    throw createError({ statusCode: 403, statusMessage: 'you can only write to friends' })
  }
  if (draft.replyTo && !await chatMessageFor(meId, chatId, draft.replyTo)) {
    throw createError({ statusCode: 404, statusMessage: 'no such message' })
  }

  const pack = draft.share ? await packForChat(meId, draft.share) : null
  const body = pack ? JSON.stringify(pack.snapshot) : draft.text
  if (!body) throw createError({ statusCode: 400, statusMessage: 'the message is empty or too long' })

  const row = await one<{ id: string }>(
    `WITH written AS (
       INSERT INTO chat_message (chat_id, author_id, kind, body, created, reply_to, share_code)
       SELECT $1, $2, $5, $3::bytea, $4::bigint, $6::bigint, $7
       WHERE EXISTS (SELECT 1 FROM chat_member WHERE chat_id = $1 AND user_id = $2)
       RETURNING id
     ), touched AS (
       UPDATE chat SET updated = $4::bigint WHERE id = $1 AND EXISTS (SELECT 1 FROM written)
     ), seen AS (
       UPDATE chat_member SET last_read = (SELECT id FROM written)
       WHERE chat_id = $1 AND user_id = $2 AND EXISTS (SELECT 1 FROM written)
     )
     SELECT id FROM written`,
    [chatId, meId, sealChat(body, boundMessage(chatId, meId)), Date.now(),
      pack ? 'instance' : 'text', draft.replyTo ?? null, pack?.code ?? null],
  )
  if (!row) throw noChat()

  const id = Number(row.id)
  await publishChat(everyone, { type: 'message', chat: chatId, id, nonce: draft.nonce })
  return (await chatMessageFor(meId, chatId, id))!
}

export async function reactToChat(meId: string, chatId: string, id: number, emoji: string, on: boolean) {
  requireChatKey()
  const message = await chatMessageFor(meId, chatId, id)
  if (!message || message.body === null || !['text', 'instance'].includes(message.kind)) {
    throw createError({ statusCode: 404, statusMessage: 'no such message' })
  }

  const mine = message.reactions.filter(r => r.users.includes(meId)).map(r => r.emoji)
  const next = on ? [...new Set([...mine, emoji])] : mine.filter(e => e !== emoji)
  if (next.length > MAX_CHAT_REACTIONS) {
    throw createError({ statusCode: 409, statusMessage: 'too many reactions on this message' })
  }
  if (next.length === mine.length) return message

  if (next.length) {
    await exec(
      `INSERT INTO chat_reaction (message_id, user_id, emoji) VALUES ($1, $2, $3)
       ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji`,
      [id, meId, sealChat(JSON.stringify(next), boundReaction(id, meId))],
    )
  } else {
    await exec('DELETE FROM chat_reaction WHERE message_id = $1 AND user_id = $2', [id, meId])
  }
  await publishChat(await chatMemberIds(chatId), { type: 'changed', chat: chatId, id })
  return (await chatMessageFor(meId, chatId, id))!
}

export async function deleteChatMessage(meId: string, chatId: string, id: number): Promise<void> {
  await chatMembership(chatId, meId)
  const changed = await exec(
    `WITH gone AS (
       UPDATE chat_message SET body = NULL, share_code = NULL, reply_to = NULL
       WHERE id = $1 AND chat_id = $2 AND author_id = $3
         AND kind IN ('text', 'instance') AND body IS NOT NULL
       RETURNING id
     ), bare AS (DELETE FROM chat_reaction WHERE message_id IN (SELECT id FROM gone))
     SELECT id FROM gone`,
    [id, chatId, meId],
  )
  if (!changed) throw createError({ statusCode: 404, statusMessage: 'no such message' })
  await publishChat(await chatMemberIds(chatId), { type: 'deleted', chat: chatId, id })
}

export async function readChat(meId: string, chatId: string, upTo: number): Promise<void> {
  await chatMembership(chatId, meId)
  // Never past what exists, or a made-up number would swallow future messages.
  const changed = await exec(
    `UPDATE chat_member m SET last_read = least($3::bigint, top.id)
     FROM (SELECT coalesce(max(id), 0) AS id FROM chat_message WHERE chat_id = $1) top
     WHERE m.chat_id = $1 AND m.user_id = $2 AND m.last_read < least($3::bigint, top.id)`,
    [chatId, meId, upTo],
  )
  if (changed) await publishChat([meId], { type: 'read', chat: chatId, id: upTo })
}
