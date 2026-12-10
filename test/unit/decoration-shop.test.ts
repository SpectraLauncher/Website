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
    db.one.mockReset().mockImplementation(async (sql: string) => sql.includes('"mcUuid"') ? { mc: 'mc1' } : undefined)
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

  it('sells only to accounts with a linked premium Minecraft profile', async () => {
    db.one.mockResolvedValue({ mc: null })
    await expect(shop.createCheckout({ id: 'u1' }, 'item', 'lantern')).rejects.toMatchObject({ statusCode: 403 })
    expect(fetch).not.toHaveBeenCalled()
  })

  describe('promo codes', () => {
    const promo = { free_purchases: 2, expires: null, active: true }
    const usePromo = (row: object | undefined) => db.one.mockImplementation(async (sql: string) => sql.includes('"mcUuid"') ? { mc: 'mc1' } : row)
    const inserts = () => db.exec.mock.calls.filter(([sql]) => String(sql).startsWith('INSERT INTO decoration_promo_use'))

    it('makes the transaction free and takes the first open slot for the account and its profile', async () => {
      usePromo(promo)
      db.exec.mockResolvedValueOnce(0).mockResolvedValue(1)
      await shop.createCheckout({ id: 'u1' }, 'item', 'lantern', ' welcome2 ')
      expect(inserts().map(([, args]) => args.slice(0, 4))).toEqual([['WELCOME2', 1, 'u1', 'mc1'], ['WELCOME2', 2, 'u1', 'mc1']])
      const body = JSON.parse(fetch.mock.calls[0]![1].body)
      expect(body.discount).toEqual({ description: 'Spectra promo WELCOME2', type: 'percentage', amount: '100' })
      expect(body.custom_data.promo).toBe('WELCOME2')
      const purchase = db.exec.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO cosmetic_purchase'))!
      expect(purchase[1][5]).toBe(0)
      expect(db.exec.mock.calls.at(-1)![1]).toEqual(['WELCOME2', 'u1', 2, 'txn_new'])
    })

    it('refuses unknown, inactive, expired and malformed codes before Paddle', async () => {
      for (const row of [undefined, { ...promo, active: false }, { ...promo, expires: String(Date.now() - 1) }]) {
        usePromo(row)
        await expect(shop.createCheckout({ id: 'u1' }, 'item', 'lantern', 'WELCOME2')).rejects.toMatchObject({ statusCode: 404 })
      }
      await expect(shop.createCheckout({ id: 'u1' }, 'item', 'lantern', 'no spaces!')).rejects.toMatchObject({ statusCode: 404 })
      expect(fetch).not.toHaveBeenCalled()
    })

    it('refuses a code whose free purchases are used, keeping a paid one and an unpaid one Paddle would not cancel', async () => {
      usePromo(promo)
      db.exec.mockResolvedValue(0)
      db.q.mockImplementation(async (sql: string) => sql.includes('decoration_promo_use') ? [{ user_id: 'u1', slot: 1, transaction_id: 'txn_open' }] : [])
      fetch.mockResolvedValue({ ok: false, status: 400, json: async () => ({}) })
      await expect(shop.createCheckout({ id: 'u1' }, 'item', 'lantern', 'WELCOME2')).rejects.toMatchObject({ statusCode: 409 })
      expect(fetch.mock.calls.map(([url, init]) => [url, init.method])).toEqual([['https://sandbox-api.paddle.com/transactions/txn_open', 'PATCH']])
      expect(db.exec.mock.calls.some(([sql]) => String(sql).startsWith('DELETE'))).toBe(false)
    })

    it('frees the slot of an abandoned free checkout once Paddle cancels it', async () => {
      usePromo(promo)
      db.exec.mockResolvedValueOnce(0).mockResolvedValueOnce(0).mockResolvedValue(1)
      db.q.mockImplementation(async (sql: string) => sql.includes('decoration_promo_use') ? [{ user_id: 'u1', slot: 1, transaction_id: 'txn_open' }] : [])
      fetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      await shop.createCheckout({ id: 'u1' }, 'item', 'lantern', 'WELCOME2')
      expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ status: 'canceled' })
      expect(db.exec.mock.calls.find(([sql]) => String(sql).startsWith('DELETE'))![1]).toEqual(['WELCOME2', 'u1', 1])
      expect(fetch.mock.calls[1]![0]).toBe('https://sandbox-api.paddle.com/transactions')
    })

    it('gives the slot back when Paddle does not open the transaction', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      usePromo(promo)
      fetch.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
      await expect(shop.createCheckout({ id: 'u1' }, 'item', 'lantern', 'WELCOME2')).rejects.toMatchObject({ statusCode: 502 })
      expect(db.exec.mock.calls.at(-1)![0]).toMatch(/^DELETE FROM decoration_promo_use/)
      expect(db.exec.mock.calls.some(([sql]) => String(sql).includes('cosmetic_purchase'))).toBe(false)
    })
  })
})
