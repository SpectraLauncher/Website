import { afterEach, describe, expect, it, vi } from 'vitest'

process.env.BETTER_AUTH_SECRET ||= 'claim-test'

const { checkProof, claimCode, proofSource } = await import('../../server/utils/ownership-claim')

afterEach(() => vi.unstubAllGlobals())

describe('kod zgloszenia', () => {
  it('jest staly dla osoby i projektu, a inny dla kazdej innej pary', () => {
    expect(claimCode('u1', 'p1')).toBe(claimCode('u1', 'p1'))
    expect(claimCode('u1', 'p1')).toMatch(/^spectra-claim-[0-9a-f]{16}$/)
    expect(claimCode('u2', 'p1')).not.toBe(claimCode('u1', 'p1'))
    expect(claimCode('u1', 'p2')).not.toBe(claimCode('u1', 'p1'))
  })
})

describe('skad wolno czytac dowod', () => {
  it('przepisuje znane strony na ich surowy tekst', () => {
    expect(proofSource('https://modrinth.com/mod/sodium')).toBe('https://api.modrinth.com/v2/project/sodium')
    expect(proofSource('https://github.com/CaffeineMC/sodium/')).toBe('https://raw.githubusercontent.com/CaffeineMC/sodium/HEAD/README.md')
    expect(proofSource('https://github.com/a/b.git')).toBe('https://raw.githubusercontent.com/a/b/HEAD/README.md')
    expect(proofSource('https://gitlab.com/a/b')).toBe('https://gitlab.com/a/b/-/raw/HEAD/README.md')
  })

  it('nie prowadzi serwera nigdzie indziej', () => {
    for (const url of [
      'https://evil.example/mod/x',
      'http://github.com/a/b',
      'https://github.com.evil.example/a/b',
      'https://github.com/a/b/blob/main/x',
      'https://github.com/a/b?x=1',
      'https://modrinth.com/mod/x/../../../admin',
      'https://user@github.com/a/b',
      'https://localhost/a/b',
    ]) expect(proofSource(url), url).toBeNull()
  })
})

describe('sprawdzanie dowodu', () => {
  const answer = (status: number, text: string) => vi.fn(async () => new Response(text, { status }))

  it('znajduje kod na stronie i pyta tylko o przepisany adres, bez przekierowan', async () => {
    const fetch = answer(200, '# Sodium\nspectra-claim-abc')
    vi.stubGlobal('fetch', fetch)
    expect(await checkProof('https://github.com/a/b', 'spectra-claim-abc')).toBe(true)
    expect(fetch).toHaveBeenCalledWith('https://raw.githubusercontent.com/a/b/HEAD/README.md', expect.objectContaining({ redirect: 'error' }))
  })

  it('odroznia brak kodu od strony, ktorej nie dalo sie przeczytac', async () => {
    vi.stubGlobal('fetch', answer(200, 'nothing here'))
    expect(await checkProof('https://github.com/a/b', 'spectra-claim-abc')).toBe(false)
    vi.stubGlobal('fetch', answer(404, ''))
    expect(await checkProof('https://github.com/a/b', 'spectra-claim-abc')).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('redirect') }))
    expect(await checkProof('https://github.com/a/b', 'spectra-claim-abc')).toBeNull()
    expect(await checkProof('https://evil.example/a', 'spectra-claim-abc')).toBeNull()
  })
})
