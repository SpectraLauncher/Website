import { afterEach, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { usePaddleCheckout } from '../../app/composables/usePaddleCheckout'

afterEach(() => vi.unstubAllGlobals())

it('takes Paddle discount codes and keeps Spectra ones on launcher payment links and storefront checkouts', async () => {
  const paddle = { Initialize: vi.fn(), Environment: { set: vi.fn() }, Checkout: { open: vi.fn() } }
  const request = vi.fn().mockResolvedValue({ transactionId: 'txn_store' })
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { decorationSales: true, paddleEnv: 'sandbox', paddleClientToken: 'test_token' } }))
  vi.stubGlobal('useAuthSession', () => ref({ data: { user: { mcUuid: 'uuid' } } }))
  vi.stubGlobal('useRoute', () => ({ query: { _ptxn: 'txn_launcher' } }))
  vi.stubGlobal('useLocalePath', () => (path: string) => path)
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('$fetch', request)
  vi.stubGlobal('window', { Paddle: paddle })
  vi.stubGlobal('document', { createElement: () => ({}), head: { appendChild: (script: HTMLScriptElement) => script.onload?.(new Event('load')) } })

  const checkout = usePaddleCheckout()
  await checkout.load()
  expect(paddle.Initialize).toHaveBeenCalledWith(expect.objectContaining({
    checkout: { settings: { showAddDiscounts: true, allowDiscountRemoval: false } },
  }))
  expect(request).not.toHaveBeenCalled()
  expect(paddle.Checkout.open).not.toHaveBeenCalled()

  await checkout.buy('item', 'wings')
  expect(request).toHaveBeenCalledWith('/api/catalog/decorations/checkout', { method: 'POST', body: { kind: 'item', id: 'wings' } })
  expect(paddle.Initialize).toHaveBeenCalledTimes(1)
  expect(paddle.Checkout.open).toHaveBeenCalledWith({
    transactionId: 'txn_store',
    settings: { showAddDiscounts: true, allowDiscountRemoval: false },
  })
})
