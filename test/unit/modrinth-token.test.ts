import { getAccessToken } from 'better-auth/api'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const account = vi.fn()
vi.mock('../../server/utils/db', () => ({ one: async () => account() }))
const { modrinthToken } = await import('../../server/utils/modrinth-api')

const asked = vi.fn()
const g = globalThis as Record<string, unknown>

beforeEach(() => {
  account.mockReset()
  asked.mockReset().mockResolvedValue({ accessToken: 'mro_token' })
  g.useAuth = () => ({ api: { getAccessToken: asked } })
})

describe('token Modrinth', () => {
  it('pyta better-auth o konto po jego id, w ksztalcie, ktory better-auth przyjmuje', async () => {
    account.mockReturnValue({ id: 'acc-1' })
    await expect(modrinthToken({ headers: new Headers() } as never, 'u1')).resolves.toBe('mro_token')
    const [{ body }] = asked.mock.calls[0]!
    expect(body).toEqual({ accountId: 'acc-1' })
    expect((getAccessToken.options.body as { safeParse: (v: unknown) => { success: boolean } }).safeParse(body).success).toBe(true)
  })

  it('bez polaczonego konta prosi o polaczenie, nie pytajac better-auth', async () => {
    account.mockReturnValue(undefined)
    await expect(modrinthToken({ headers: new Headers() } as never, 'u1')).rejects.toMatchObject({ statusCode: 409, statusMessage: 'connect your Modrinth account first' })
    expect(asked).not.toHaveBeenCalled()
  })

  it('gdy better-auth odmowi, prosi o ponowne polaczenie', async () => {
    account.mockReturnValue({ id: 'acc-1' })
    asked.mockRejectedValue(new Error('expired'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(modrinthToken({ headers: new Headers() } as never, 'u1')).rejects.toMatchObject({ statusCode: 409, statusMessage: 'connect your Modrinth account again' })
  })
})
