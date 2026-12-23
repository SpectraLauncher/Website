import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const upstream = vi.fn()
let body: unknown
let handler: (event: unknown) => Promise<unknown>

beforeEach(async () => {
  vi.stubGlobal('defineEventHandler', (fn: unknown) => fn)
  vi.stubGlobal('rateLimit', vi.fn())
  vi.stubGlobal('clientIp', () => '127.0.0.1')
  vi.stubGlobal('getHeader', () => undefined)
  vi.stubGlobal('readBody', async () => body)
  vi.stubGlobal('createError', (e: { statusCode: number }) => Object.assign(new Error(), e))
  vi.stubGlobal('$fetch', upstream)
  vi.stubEnv('LIBRETRANSLATE_URL', 'http://translate:5000')
  handler = (await import('../../server/api/translate.post')).default as never
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); upstream.mockReset() })

describe('translate', () => {
  it('returns the translated markup', async () => {
    body = { html: '<p>Hello</p>', to: 'pl' }
    upstream.mockResolvedValue({ translatedText: '<p>Cześć</p>' })
    expect(await handler({})).toEqual({ html: '<p>Cześć</p>' })
    expect(upstream.mock.calls[0]![1].body).toMatchObject({ q: '<p>Hello</p>', target: 'pl', format: 'html' })
  })

  it.each([
    [{ html: '', to: 'pl' }, 400],
    [{ html: 'x', to: '../x' }, 400],
    [{ html: 'x'.repeat(30_001), to: 'pl' }, 413],
  ])('refuses a bad request', async (bad, statusCode) => {
    body = bad
    await expect(handler({})).rejects.toMatchObject({ statusCode })
    expect(upstream).not.toHaveBeenCalled()
  })

  it('says when it is off or failing', async () => {
    body = { html: 'x', to: 'pl' }
    upstream.mockRejectedValue(new Error('down'))
    await expect(handler({})).rejects.toMatchObject({ statusCode: 502 })
    vi.stubEnv('LIBRETRANSLATE_URL', '')
    await expect(handler({})).rejects.toMatchObject({ statusCode: 501 })
  })
})
