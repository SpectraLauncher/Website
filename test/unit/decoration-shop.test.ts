import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runtimeConfig } from '../setup/globals'
import { decorationPriceMinor, decorationWearable, wearableIds } from '../../shared/utils/decorations'

const db = vi.hoisted(() => ({ exec: vi.fn(), one: vi.fn(), q: vi.fn() }))
vi.mock('../../server/utils/db', () => db)
vi.mock('../../server/utils/decoration-catalog', () => ({
  decorationSalesOpen: () => [true, 'true'].includes(useRuntimeConfig().public.decorationSales as any),
  listDecorations: async () => [
    { id: 'wisp', projectId: 'p-wisp', title: 'Wisp', slot: 'companion', priceMinor: 0 },
    { id: 'lantern', projectId: 'p-lantern', title: 'Lantern hat', slot: 'head', priceMinor: 299 },
    { id: 'wings', projectId: 'p-wings', title: 'Wings', slot: 'back', priceMinor: 499 },
  ],
  listDecorationBundles: async () => [
    { id: 'night', slug: 'night', title: 'Night', summary: '', items: ['p-lantern', 'p-wings', 'p-gone'], priceMinor: 599 },
    { id: 'free', slug: 'free', title: 'Free', summary: '', items: ['p-wisp'], priceMinor: 0 },
  ],
}))

const shop = await import('../../server/utils/decoration-shop')
const sign = (raw: string, secret: string, ts: number) => `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${raw}`).digest('hex')}`

describe('prices and ownership', () => {
  it('reads a stored price, treating anything malformed as free', () => {
    expect([299, 0, -1, 1.5, '299', null, 100_01].map(decorationPriceMinor)).toEqual([299, 0, 0, 0, 0, 0, 0])
  })
  it('lets anyone wear free decorations and only owners wear paid ones', () => {
    const items = [{ id: 'wisp', priceMinor: 0 }, { id: 'lantern', priceMinor: 299 }]
    expect(decorationWearable(items[1]!, [])).toBe(false)
    expect(wearableIds(['lantern', 'wisp', 'gone'], items, [])).toEqual(['wisp'])
    expect(wearableIds(['lantern', 'wisp'], items, ['lantern'])).toEqual(['lantern', 'wisp'])
  })
})

describe('Paddle signatures', () => {
  const raw = '{"event_type":"transaction.completed"}'
  const now = 1_800_000_000_000
  it('accepts a fresh signature over the exact body', () => {
    expect(shop.verifyPaddleSignature(raw, sign(raw, 'secret', now / 1000), 'secret', now)).toBe(true)
  })
  it('rejects another body, another secret, a stale timestamp and missing parts', () => {
    expect(shop.verifyPaddleSignature(raw + ' ', sign(raw, 'secret', now / 1000), 'secret', now)).toBe(false)
    expect(shop.verifyPaddleSignature(raw, sign(raw, 'other', now / 1000), 'secret', now)).toBe(false)
    expect(shop.verifyPaddleSignature(raw, sign(raw, 'secret', now / 1000 - 301), 'secret', now)).toBe(false)
    expect(shop.verifyPaddleSignature(raw, '', 'secret', now)).toBe(false)
    expect(shop.verifyPaddleSignature(raw, sign(raw, '', now / 1000), '', now)).toBe(false)
    expect(shop.verifyPaddleSignature(raw, `ts=${now / 1000};h1=zz`, 'secret', now)).toBe(false)
  })
})

describe('Paddle events', () => {
  beforeEach(() => { db.exec.mockReset().mockResolvedValue(1); db.one.mockReset() })
  it('completes only the pending purchase of the account named in the transaction', async () => {
    await shop.applyPaddleEvent({ event_type: 'transaction.completed', data: { id: 'txn_1', custom_data: { shop: 'spectra-decorations', userId: 'u1' } } })
    expect(db.exec.mock.calls[0]![0]).toMatch(/SET status = 'completed'[\s\S]*status = 'pending'/)
    expect(db.exec.mock.calls[0]![1].slice(0, 2)).toEqual(['txn_1', 'u1'])
  })
  it('leaves sales of other products on the same Paddle account alone', async () => {
    await shop.applyPaddleEvent({ event_type: 'transaction.completed', data: { id: 'txn_other', custom_data: { userId: 'u1' } } })
    await shop.applyPaddleEvent({ event_type: 'transaction.completed', data: { id: 'txn_other', custom_data: null } })
    expect(db.exec).not.toHaveBeenCalled()
    expect(db.one).not.toHaveBeenCalled()
  })
  it('takes decorations back only for an approved full refund or a chargeback, and returns them on reversal', async () => {
    for (const data of [{ action: 'refund', type: 'partial', status: 'approved' }, { action: 'refund', type: 'full', status: 'pending_approval' }, { action: 'credit', type: 'full', status: 'approved' }]) {
      await shop.applyPaddleEvent({ event_type: 'adjustment.created', data: { transaction_id: 'txn_1', ...data } })
    }
    expect(db.exec).not.toHaveBeenCalled()
    await shop.applyPaddleEvent({ event_type: 'adjustment.updated', data: { transaction_id: 'txn_1', action: 'refund', type: 'full', status: 'approved' } })
    await shop.applyPaddleEvent({ event_type: 'adjustment.created', data: { transaction_id: 'txn_2', action: 'chargeback', type: 'partial', status: 'approved' } })
    await shop.applyPaddleEvent({ event_type: 'adjustment.created', data: { transaction_id: 'txn_2', action: 'chargeback_reverse', type: 'full', status: 'approved' } })
    expect(db.exec.mock.calls.map(call => [call[0].match(/SET status = '(\w+)'/)![1], call[1][0]])).toEqual([['refunded', 'txn_1'], ['refunded', 'txn_2'], ['completed', 'txn_2']])
  })
  it('ignores events it does not handle', async () => {
    await shop.applyPaddleEvent({ event_type: 'customer.created', data: { id: 'ctm_1' } })
    await shop.applyPaddleEvent({})
    expect(db.exec).not.toHaveBeenCalled()
  })
})

describe('checkout', () => {
  const fetch = vi.fn()
  beforeEach(() => {
    Object.assign(runtimeConfig, { paddleApiKey: 'pdl_sdbx_apikey_test', paddleWebhookSecret: 'secret' })
    ;(runtimeConfig.public as any).paddleClientToken = 'test_token'
    ;(runtimeConfig.public as any).paddleEnv = 'sandbox'
    ;(runtimeConfig.public as any).decorationSales = true
    vi.stubGlobal('fetch', fetch)
    fetch.mockReset().mockResolvedValue({ ok: true, status: 201, json: async () => ({ data: { id: 'txn_new' } }) })
    db.exec.mockReset().mockResolvedValue(1)
    db.q.mockReset().mockResolvedValue([])
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    Object.assign(runtimeConfig, { paddleApiKey: '', paddleWebhookSecret: '' })
    ;(runtimeConfig.public as any).paddleClientToken = ''
    ;(runtimeConfig.public as any).decorationSales = undefined
  })

  it('stays closed while sales are switched off, even with Paddle configured', async () => {
    ;(runtimeConfig.public as any).decorationSales = false
    await expect(shop.createCheckout({ id: 'u1' }, 'item', 'lantern')).rejects.toMatchObject({ statusCode: 503 })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('prices a bundle on the server and grants only its published decorations', async () => {
    expect(await shop.createCheckout({ id: 'u1', email: 'player@example.test' }, 'bundle', 'night')).toEqual({ transactionId: 'txn_new', email: 'player@example.test' })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('https://sandbox-api.paddle.com/transactions')
    expect(init.headers.authorization).toBe('Bearer pdl_sdbx_apikey_test')
    const body = JSON.parse(init.body)
    expect(body.items[0].price.unit_price).toEqual({ amount: '599', currency_code: 'EUR' })
    expect(body.items[0].price.tax_mode).toBe('internal')
    expect(body.custom_data).toEqual({ shop: 'spectra-decorations', userId: 'u1', kind: 'bundle', ref: 'night' })
    expect(db.exec.mock.calls[0]![1]).toEqual(['txn_new', 'u1', 'bundle', 'night', ['lantern', 'wings'], 599, expect.any(Number)])
  })

  it('refuses free things, unknown ids, owned decorations and an unconfigured shop', async () => {
    await expect(shop.createCheckout({ id: 'u1' }, 'item', 'wisp')).rejects.toMatchObject({ statusCode: 404 })
    await expect(shop.createCheckout({ id: 'u1' }, 'bundle', 'free')).rejects.toMatchObject({ statusCode: 404 })
    await expect(shop.createCheckout({ id: 'u1' }, 'item', 'nope')).rejects.toMatchObject({ statusCode: 404 })
    await expect(shop.createCheckout({ id: 'u1' }, 'skin', 'lantern')).rejects.toMatchObject({ statusCode: 400 })
    db.q.mockResolvedValue([{ id: 'lantern' }, { id: 'wings' }])
    await expect(shop.createCheckout({ id: 'u1' }, 'bundle', 'night')).rejects.toMatchObject({ statusCode: 409 })
    runtimeConfig.paddleApiKey = ''
    await expect(shop.createCheckout({ id: 'u1' }, 'item', 'lantern')).rejects.toMatchObject({ statusCode: 503 })
    expect(fetch).not.toHaveBeenCalled()
    expect(db.exec).not.toHaveBeenCalled()
  })

  it('records nothing when Paddle refuses the transaction', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fetch.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: { code: 'bad_request' } }) })
    await expect(shop.createCheckout({ id: 'u1' }, 'item', 'lantern')).rejects.toMatchObject({ statusCode: 502 })
    expect(db.exec).not.toHaveBeenCalled()
  })

  it('talks to the live API only in production', async () => {
    ;(runtimeConfig.public as any).paddleEnv = 'production'
    await shop.createCheckout({ id: 'u1' }, 'item', 'lantern')
    expect(fetch.mock.calls[0]![0]).toBe('https://api.paddle.com/transactions')
  })
})
