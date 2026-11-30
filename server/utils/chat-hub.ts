import pg from 'pg'
import { exec } from './db'
import { newId } from './ids'

// Ids only. The text is read from the database by whichever replica holds the
// stream, so it never travels through NOTIFY (8 kB limit, visible in pg logs).
export interface ChatEvent {
  type: 'message' | 'changed' | 'deleted' | 'read' | 'chat'
  chat: string
  id?: number
  /** Echoed back so the window that sent a message can match its own copy. */
  nonce?: string
}

type Deliver = (event: ChatEvent) => void

const CHANNEL = 'spectra_chat'
const MAX_STREAMS_PER_USER = 8
const RECONNECT_MS = 5_000

const self = newId()
const streams = new Map<string, Set<{ deliver: Deliver, close: () => void }>>()

export function subscribeChat(userId: string, deliver: Deliver, close: () => void): () => void {
  listen()
  const mine = streams.get(userId) ?? new Set()
  streams.set(userId, mine)

  const oldest = mine.size >= MAX_STREAMS_PER_USER ? mine.values().next().value : undefined
  if (oldest) {
    mine.delete(oldest)
    oldest.close()
  }

  const entry = { deliver, close }
  mine.add(entry)
  return () => {
    mine.delete(entry)
    if (!mine.size && streams.get(userId) === mine) streams.delete(userId)
  }
}

function deliverLocal(to: string[], event: ChatEvent) {
  for (const userId of to) {
    for (const stream of streams.get(userId) ?? []) stream.deliver(event)
  }
}

/** Streams on this replica directly, every other replica through Postgres. */
export async function publishChat(to: string[], event: ChatEvent): Promise<void> {
  deliverLocal(to, event)
  await exec('SELECT pg_notify($1, $2)', [CHANNEL, JSON.stringify({ from: self, to, event })])
    .catch(e => console.error('[chat] notify', e))
}

let client: pg.Client | null = null

function listen() {
  if (client || !process.env.DATABASE_URL) return

  // Its own connection: LISTEN belongs to a session, and the pool hands
  // sessions around.
  const mine = new pg.Client({ connectionString: process.env.DATABASE_URL })
  client = mine

  const again = (e?: unknown) => {
    if (client !== mine) return
    if (e) console.error('[chat] listener', e)
    mine.end().catch(() => {})
    setTimeout(() => {
      client = null
      if (streams.size) listen()
    }, RECONNECT_MS).unref()
  }

  mine.on('error', again)
  mine.on('end', () => again())
  mine.on('notification', ({ payload }) => {
    try {
      const { from, to, event } = JSON.parse(payload ?? '')
      if (from !== self) deliverLocal(to, event)
    } catch (e) {
      console.error('[chat] bad notification', e)
    }
  })
  // CHANNEL is a constant; LISTEN takes no parameters.
  mine.connect().then(() => mine.query('LISTEN spectra_chat')).catch(again)
}
