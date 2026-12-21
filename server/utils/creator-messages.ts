import type { H3Event } from 'h3'
import { CREATOR_MESSAGE_LIMIT, type CreatorConversation } from '../../shared/utils/creator-messages'
import { one, q } from './db'

const PAGE_SIZE = 30

export async function readCreatorConversation(event: H3Event, userId: string, staff: boolean): Promise<CreatorConversation> {
  const raw = getQuery(event).before
  const before = raw === undefined ? null : typeof raw === 'string' ? Number(raw) : NaN
  if (before !== null && (!Number.isSafeInteger(before) || before <= 0)) {
    throw createError({ statusCode: 400, statusMessage: 'invalid messages cursor' })
  }

  const recipient = await one<{ name: string, writable: boolean }>(
    `SELECT u.name, CASE WHEN $2::boolean THEN EXISTS (SELECT 1 FROM creator_application WHERE user_id = u.id)
      OR EXISTS (SELECT 1 FROM creator_message WHERE user_id = u.id)
      ELSE EXISTS (SELECT 1 FROM creator_message WHERE user_id = u.id AND from_staff) END AS writable
     FROM "user" u WHERE u.id = $1`, [userId, staff],
  )
  if (staff && !recipient?.writable) throw createError({ statusCode: 404, statusMessage: 'conversation not found' })
  if (!recipient?.writable) return { name: null, writable: false, messages: [], before: null }

  const rows = await q<{ id: string, from_staff: boolean, body: string, created: string }>(
    `SELECT id, from_staff, body, created FROM creator_message WHERE user_id = $1 AND ($2::bigint IS NULL OR id < $2)
     ORDER BY id DESC LIMIT $3`, [userId, before, PAGE_SIZE + 1],
  )
  const messages = rows.slice(0, PAGE_SIZE).reverse()
    .map(row => ({ id: Number(row.id), fromStaff: row.from_staff, body: row.body, created: Number(row.created) }))
  return { name: staff ? recipient.name : null, writable: true, messages, before: rows.length > PAGE_SIZE ? messages[0]!.id : null }
}

export async function sendCreatorMessage(event: H3Event, userId: string, authorId: string, staff: boolean) {
  if (getHeader(event, 'content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    throw createError({ statusCode: 415, statusMessage: 'expected a JSON message' })
  }
  const input = await readBody<{ body?: unknown, nonce?: unknown }>(event)
  const body = typeof input?.body === 'string' && input.body.length <= CREATOR_MESSAGE_LIMIT
    ? cleanChatText(input.body) : null
  const nonce = input?.nonce
  if (!body || typeof nonce !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(nonce)) {
    throw createError({ statusCode: 400, statusMessage: 'invalid message' })
  }

  // The message and its bell notification commit together. Retrying the same draft writes neither twice.
  const result = await one<{ allowed: boolean }>(
    `WITH allowed AS (
       SELECT u.id FROM "user" u WHERE u.id = $1 AND CASE WHEN $3::boolean THEN
         u.id <> $2 AND (EXISTS (SELECT 1 FROM creator_application WHERE user_id = u.id)
           OR EXISTS (SELECT 1 FROM creator_message WHERE user_id = u.id))
         ELSE u.id = $2 AND EXISTS (SELECT 1 FROM creator_message WHERE user_id = u.id AND from_staff) END
     ), written AS (
       INSERT INTO creator_message (user_id, author_id, from_staff, body, nonce, created)
       SELECT id, $2, $3, $4, $5, $6 FROM allowed ON CONFLICT (user_id, from_staff, nonce) DO NOTHING
       RETURNING id, user_id, author_id, from_staff, created
     ), notified AS (
       INSERT INTO notification (user_id, kind, actor_id, data, created)
       SELECT recipient.id, CASE WHEN w.from_staff THEN 'creator_message' ELSE 'creator_reply' END,
         CASE WHEN w.from_staff THEN NULL ELSE w.author_id END, jsonb_build_object('creatorId', w.user_id), w.created
       FROM written w CROSS JOIN LATERAL (
         SELECT w.user_id AS id WHERE w.from_staff
         UNION ALL
         (SELECT m.author_id FROM creator_message m JOIN "user" u ON u.id = m.author_id
          WHERE NOT w.from_staff AND m.user_id = w.user_id AND m.from_staff
            AND u.role IN ('owner', 'admin') AND u.banned IS NOT TRUE
          ORDER BY m.id DESC LIMIT 1)
       ) recipient ON CONFLICT DO NOTHING
     ) SELECT EXISTS (SELECT 1 FROM allowed) AS allowed`,
    [userId, authorId, staff, body, nonce, Date.now()],
  )
  if (!result?.allowed) throw createError({ statusCode: 404, statusMessage: 'conversation not found' })
  return { ok: true }
}
