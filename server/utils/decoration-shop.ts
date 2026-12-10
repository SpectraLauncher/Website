import { createHmac, timingSafeEqual } from 'node:crypto'
import { one, q, exec } from './db'
import { decorationSalesOpen, listDecorationBundles, listDecorations } from './decoration-catalog'

// Spectra sells decorations and bundles through Paddle, which is the merchant of
// record. The server prices every transaction itself; a purchase is granted only
// by a signed transaction.completed webhook, never by the browser coming back.

/** Decoration ids an account has paid for and not been refunded. */
export async function ownedDecorations(userId: string): Promise<string[]> {
  const rows = await q<{ id: string }>(`SELECT DISTINCT unnest(items) AS id FROM cosmetic_purchase
    WHERE user_id = $1 AND status = 'completed'`, [userId])
  return rows.map(row => row.id)
}

export function paddleConfigured() {
  const config = useRuntimeConfig()
  return Boolean(decorationSalesOpen() && config.paddleApiKey && config.paddleWebhookSecret && config.public.paddleClientToken)
}

// Marks our transactions: a Paddle account can sell other products too, and every
// destination on it receives their events.
const PADDLE_SHOP = 'spectra-decorations'

function paddleApi() {
  return useRuntimeConfig().public.paddleEnv === 'production' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com'
}

/** What a checkout sells: the decorations it grants and the price the server set. */
export async function checkoutOffer(kind: unknown, ref: unknown) {
  if ((kind !== 'item' && kind !== 'bundle') || typeof ref !== 'string' || !ref) throw createError({ statusCode: 400, statusMessage: 'Choose a decoration or a bundle' })
  const items = await listDecorations()
  if (kind === 'item') {
    const item = items.find(entry => entry.id === ref)
    if (!item || !item.priceMinor) throw createError({ statusCode: 404, statusMessage: 'This decoration is not for sale' })
    return { kind, ref: item.id, title: item.title, items: [item.id], priceMinor: item.priceMinor }
  }
  const bundle = (await listDecorationBundles()).find(entry => entry.id === ref)
  const covered = bundle ? items.filter(item => item.projectId && bundle.items.includes(item.projectId)).map(item => item.id) : []
  if (!bundle || !bundle.priceMinor || !covered.length) throw createError({ statusCode: 404, statusMessage: 'This bundle is not for sale' })
  return { kind, ref: bundle.id, title: bundle.title, items: covered, priceMinor: bundle.priceMinor }
}

const paddleHeaders = () => ({ 'authorization': `Bearer ${useRuntimeConfig().paddleApiKey}`, 'content-type': 'application/json' })

/** A promotional code as typed: case and surrounding spaces do not matter. */
export function promoCode(input: unknown) {
  const code = typeof input === 'string' ? input.trim().toUpperCase() : ''
  return /^[A-Z0-9]{3,32}$/.test(code) ? code : ''
}

// An unpaid free checkout is cancelled only once it has been open this long, so a
// checkout still being filled in is not pulled away.
const PROMO_HOLD_MS = 2 * 60_000

/**
 * Takes one of a code's free purchases for an account and its Minecraft profile.
 * When all are taken, unpaid free checkouts of theirs are cancelled at Paddle first,
 * so an abandoned checkout does not use one up, and one paid meanwhile keeps it.
 */
async function claimPromoSlot(code: string, userId: string, mcUuid: string): Promise<number> {
  const promo = await one<{ free_purchases: number, expires: string | null, active: boolean }>('SELECT free_purchases, expires, active FROM decoration_promo WHERE code = $1', [code])
  if (!promo || !promo.active || (promo.expires && Number(promo.expires) <= Date.now())) throw createError({ statusCode: 404, statusMessage: 'This code is not valid' })
  const take = async () => {
    for (let slot = 1; slot <= promo.free_purchases; slot++) {
      if (await exec(`INSERT INTO decoration_promo_use (code, slot, user_id, mc_uuid, claimed) VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT DO NOTHING`, [code, slot, userId, mcUuid, Date.now()])) return slot
    }
    return 0
  }
  let slot = await take()
  if (!slot) {
    const unpaid = await q<{ user_id: string, slot: number, transaction_id: string | null }>(`SELECT u.user_id, u.slot, u.transaction_id
      FROM decoration_promo_use u LEFT JOIN cosmetic_purchase p ON p.transaction_id = u.transaction_id
      WHERE u.code = $1 AND (u.user_id = $2 OR u.mc_uuid = $3) AND u.claimed < $4 AND (u.transaction_id IS NULL OR p.status = 'pending')`,
    [code, userId, mcUuid, Date.now() - PROMO_HOLD_MS])
    for (const held of unpaid) {
      if (held.transaction_id) {
        const cancelled = await fetch(`${paddleApi()}/transactions/${held.transaction_id}`, {
          method: 'PATCH', headers: paddleHeaders(), body: JSON.stringify({ status: 'canceled' }), signal: AbortSignal.timeout(10_000),
        }).catch(() => null)
        if (!cancelled?.ok) continue
      }
      await exec('DELETE FROM decoration_promo_use WHERE code = $1 AND user_id = $2 AND slot = $3', [code, held.user_id, held.slot])
    }
    if (unpaid.length) slot = await take()
  }
  if (!slot) throw createError({ statusCode: 409, statusMessage: 'You have already used this code' })
  return slot
}

/** Opens a Paddle transaction for a signed-in account and records it as pending. */
export async function createCheckout(user: { id: string, email?: string | null }, kind: unknown, ref: unknown, promo?: unknown) {
  if (!paddleConfigured()) throw createError({ statusCode: 503, statusMessage: 'Purchases are not available yet' })
  // Decorations are drawn in game only on premium accounts, so only they can buy.
  // The profile is linked by the launcher with a session Minecraft accepted.
  const mcUuid = (await one<{ mc: string | null }>('SELECT "mcUuid" AS mc FROM "user" WHERE id = $1', [user.id]))?.mc
  if (!mcUuid) throw createError({ statusCode: 403, statusMessage: 'Buying decorations needs a premium Minecraft account. Sign in to Spectra Launcher with your Microsoft account to link it, then try again.' })
  const offer = await checkoutOffer(kind, ref)
  const owned = await ownedDecorations(user.id)
  if (offer.items.every(id => owned.includes(id))) throw createError({ statusCode: 409, statusMessage: 'You already own this' })
  const code = promo === undefined || promo === '' ? '' : promoCode(promo)
  if (promo !== undefined && promo !== '' && !code) throw createError({ statusCode: 404, statusMessage: 'This code is not valid' })
  const slot = code ? await claimPromoSlot(code, user.id, mcUuid) : 0
  const release = () => exec('DELETE FROM decoration_promo_use WHERE code = $1 AND user_id = $2 AND slot = $3', [code, user.id, slot])
  const response = await fetch(`${paddleApi()}/transactions`, {
    method: 'POST',
    headers: paddleHeaders(),
    body: JSON.stringify({
      items: [{ quantity: 1, price: {
        description: `Spectra ${offer.kind} ${offer.ref}`,
        name: offer.title,
        unit_price: { amount: String(offer.priceMinor), currency_code: 'EUR' },
        tax_mode: 'internal',
        quantity: { minimum: 1, maximum: 1 },
        product: { name: offer.title, tax_category: 'standard' },
      } }],
      currency_code: 'EUR',
      // A code makes this one transaction free; the discount has no code of its own to reuse.
      ...(code ? { discount: { description: `Spectra promo ${code}`, type: 'percentage', amount: '100' } } : {}),
      custom_data: { shop: PADDLE_SHOP, userId: user.id, kind: offer.kind, ref: offer.ref, ...(code ? { promo: code } : {}) },
    }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  const body = await response?.json().catch(() => null) as { data?: { id?: string } } | null
  const transactionId = body?.data?.id
  if (!response?.ok || typeof transactionId !== 'string') {
    if (slot) await release()
    console.error('[paddle] could not create a transaction', response?.status, JSON.stringify(body)?.slice(0, 500))
    throw createError({ statusCode: 502, statusMessage: 'The payment provider did not answer. Try again in a moment.' })
  }
  const now = Date.now()
  await exec(`INSERT INTO cosmetic_purchase (transaction_id, user_id, kind, ref_id, items, amount_minor, currency, status, created, updated)
    VALUES ($1, $2, $3, $4, $5, $6, 'EUR', 'pending', $7, $7)`, [transactionId, user.id, offer.kind, offer.ref, offer.items, code ? 0 : offer.priceMinor, now])
  if (slot) await exec('UPDATE decoration_promo_use SET transaction_id = $4 WHERE code = $1 AND user_id = $2 AND slot = $3', [code, user.id, slot, transactionId])
  return { transactionId, email: user.email || undefined }
}

/** Checks a paddle-signature header (`ts=…;h1=…`) against the raw body. */
export function verifyPaddleSignature(raw: string, header: string, secret: string, now = Date.now()) {
  const parts = Object.fromEntries(header.split(';').map(part => part.split('=') as [string, string]))
  const ts = Number(parts.ts)
  if (!secret || !parts.h1 || !Number.isInteger(ts) || Math.abs(now / 1000 - ts) > 300) return false
  const expected = createHmac('sha256', secret).update(`${parts.ts}:${raw}`).digest()
  const given = Buffer.from(parts.h1, 'hex')
  return given.length === expected.length && timingSafeEqual(given, expected)
}

interface PaddleEvent {
  event_type?: string
  data?: { id?: string, status?: string, action?: string, type?: string, transaction_id?: string, custom_data?: { shop?: unknown, userId?: unknown } | null }
}

/**
 * Applies a verified event. Every branch is a conditional UPDATE keyed on the
 * transaction, so a retried delivery changes nothing the second time.
 */
export async function applyPaddleEvent(event: PaddleEvent) {
  const data = event.data ?? {}
  const now = Date.now()
  if (event.event_type === 'transaction.completed' && data.id && data.custom_data?.shop === PADDLE_SHOP) {
    const granted = await exec(`UPDATE cosmetic_purchase SET status = 'completed', updated = $3
      WHERE transaction_id = $1 AND user_id = $2 AND status = 'pending'`, [data.id, data.custom_data?.userId, now])
    if (!granted && !await one('SELECT 1 FROM cosmetic_purchase WHERE transaction_id = $1', [data.id])) console.warn(`[paddle] completed transaction ${data.id} has no purchase record`)
    return
  }
  if ((event.event_type === 'adjustment.created' || event.event_type === 'adjustment.updated') && data.transaction_id && data.status === 'approved') {
    // A full refund or a chargeback takes the decorations back; a reversed chargeback returns them.
    if (data.action === 'chargeback' || (data.action === 'refund' && data.type === 'full')) {
      await exec(`UPDATE cosmetic_purchase SET status = 'refunded', updated = $2 WHERE transaction_id = $1 AND status = 'completed'`, [data.transaction_id, now])
    }
    else if (data.action === 'chargeback_reverse') {
      await exec(`UPDATE cosmetic_purchase SET status = 'completed', updated = $2 WHERE transaction_id = $1 AND status = 'refunded'`, [data.transaction_id, now])
    }
  }
}
