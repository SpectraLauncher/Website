import { afterEach, describe, expect, it, vi } from 'vitest'
import { modrinthProfile, modrinthProvider } from '../../server/utils/modrinth-oauth'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const configured = () => {
  vi.stubEnv('MODRINTH_CLIENT_ID', 'client')
  vi.stubEnv('MODRINTH_CLIENT_SECRET', 'secret')
  return modrinthProvider()!
}

describe('logowanie przez Modrinth', () => {
  it('nie istnieje, dopoki nie ma obu kluczy', () => {
    vi.stubEnv('MODRINTH_CLIENT_ID', 'client')
    vi.stubEnv('MODRINTH_CLIENT_SECRET', '')
    expect(modrinthProvider()).toBeNull()
  })

  it('prosi o odczyt i publikacje wersji, nic wiecej, bez PKCE', () => {
    const provider = configured()
    expect(provider).toMatchObject({ providerId: 'modrinth', pkce: false })
    expect(provider.scopes!.filter(scope => !scope.endsWith('_READ') && scope !== 'USER_READ_EMAIL')).toEqual(['VERSION_CREATE'])
  })

  it('wymienia kod z golym sekretem w naglowku', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ access_token: 'mro_x', token_type: 'Bearer', expires_in: 60 })))
    vi.stubGlobal('fetch', fetch)
    const tokens = await configured().getToken!({ code: 'abc', redirectURI: 'http://localhost:3000/api/auth/callback/modrinth' })
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.modrinth.com/_internal/oauth/token')
    expect((init.headers as Record<string, string>).authorization).toBe('secret')
    expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({
      grant_type: 'authorization_code', code: 'abc', client_id: 'client', redirect_uri: 'http://localhost:3000/api/auth/callback/modrinth',
    })
    expect(tokens.accessToken).toBe('mro_x')
    expect(tokens.accessTokenExpiresAt!.getTime()).toBeGreaterThan(Date.now())
  })

  it('odrzuca nieudana wymiane', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 400 })))
    await expect(configured().getToken!({ code: 'abc', redirectURI: 'x' })).rejects.toThrow('400')
  })

  it('czyta konto tokenem i przedstawia sie Modrinthowi', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ id: 'AbCd1234', username: 'maker', email: 'm@x.pl', email_verified: true, avatar_url: 'https://cdn/a.png' })))
    vi.stubGlobal('fetch', fetch)
    const profile = await configured().getUserInfo!({ accessToken: 'mro_x' } as never)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.modrinth.com/v2/user')
    expect(init.headers).toMatchObject({ authorization: 'mro_x', 'user-agent': expect.stringContaining('spectra') })
    expect(profile).toEqual({ id: 'AbCd1234', name: 'maker', email: 'm@x.pl', emailVerified: true, image: 'https://cdn/a.png' })
  })

  it('nie zaklada konta bez adresu i nie ufa niepotwierdzonemu', () => {
    expect(modrinthProfile({ id: 'a', username: 'u', email: null })).toBeNull()
    expect(modrinthProfile({ id: 'a', username: 'u', name: 'Real', email: 'e@x.pl' })).toMatchObject({ name: 'Real', emailVerified: false })
  })
})
