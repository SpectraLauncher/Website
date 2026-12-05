import { afterEach, describe, expect, it, vi } from 'vitest'
import { runtimeConfig } from '../setup/globals'
import { BUILTIN_DECORATIONS } from '../../shared/utils/decorations'

const db = vi.hoisted(() => ({ q: vi.fn(), one: vi.fn(), exec: vi.fn(), usePool: vi.fn() }))
vi.mock('../../server/utils/db', () => db)

const catalog = await import('../../server/utils/decoration-catalog')
const setSales = (value: unknown) => { (runtimeConfig.public as any).decorationSales = value }

function stock() {
  db.one.mockResolvedValue({ n: BUILTIN_DECORATIONS.length })
  db.q.mockImplementation(async (sql: string) => sql.includes('FROM cosmetic_bundle')
    ? [{ id: 'night', slug: 'night', title: 'Night', summary: '', items: ['p1'], priceMinor: 599 }]
    : [{ id: 'p1', slug: 'lantern', title: 'Lantern', summary: '', meta: { slot: 'head', priceMinor: 299 }, status: 'published', sha512: null, number: null }])
}

describe('decoration sales switch', () => {
  afterEach(() => setSales(undefined))

  it('shows everything as free while sales are off, except to the admin catalog', async () => {
    stock()
    setSales(false)
    expect((await catalog.listDecorations())[0]!.priceMinor).toBe(0)
    expect((await catalog.listDecorationBundles())[0]!.priceMinor).toBe(0)
    expect((await catalog.listDecorations(undefined, true))[0]!.priceMinor).toBe(299)
    expect((await catalog.listDecorationBundles(true))[0]!.priceMinor).toBe(599)
  })

  it('charges the stored prices once sales are on', async () => {
    stock()
    setSales('true')
    expect((await catalog.listDecorations())[0]!.priceMinor).toBe(299)
    expect((await catalog.listDecorationBundles())[0]!.priceMinor).toBe(599)
  })
})
