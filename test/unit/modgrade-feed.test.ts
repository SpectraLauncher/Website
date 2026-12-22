import { afterEach, expect, it, vi } from 'vitest'

const url = 'https://modgrade.com/minecraft/mods/example'
const sha1 = 'a'.repeat(40)
const unknown = 'b'.repeat(40)

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.resetModules()
})

it('blocks confirmed hashes locally, and coalesces requests into one public feed fetch', async () => {
  const fetchFeed = vi.fn(async () => Response.json({
    version: 1,
    count: 2,
    projects: [
      { url, confirmed: true, affected_files: [{ sha1: sha1.toUpperCase() }] },
      { url, confirmed: false, affected_files: [{ sha1: unknown }] },
    ],
  }))
  vi.stubGlobal('fetch', fetchFeed)
  const { refuseModgradeMalware } = await import('../../server/utils/modgrade-feed')

  await Promise.all([
    expect(refuseModgradeMalware([{ sha1 }])).rejects.toMatchObject({ statusCode: 422 }),
    expect(refuseModgradeMalware([{ sha1: unknown }], [{ hashes: { sha1 } }])).rejects.toMatchObject({ statusCode: 422 }),
    expect(refuseModgradeMalware([{ sha1: unknown }])).resolves.toBeUndefined(),
  ])
  expect(fetchFeed).toHaveBeenCalledExactlyOnceWith('https://modgrade.com/api/v1/malware.json', {
    headers: expect.any(Headers), redirect: 'error', signal: expect.any(AbortSignal),
  })
})

it('keeps the last good feed after a malformed update and checks its ETag on retry', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const fetchFeed = vi.fn()
    .mockResolvedValueOnce(Response.json({ version: 1, count: 1, projects: [
      { url, confirmed: true, affected_files: [{ sha1 }] },
    ] }, { headers: { etag: '"first"' } }))
    .mockResolvedValueOnce(Response.json({ version: 1, count: 1, projects: [] }))
    .mockResolvedValueOnce(new Response(null, { status: 304 }))
  vi.stubGlobal('fetch', fetchFeed)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { modgradeIndex } = await import('../../server/utils/modgrade-feed')

  expect((await modgradeIndex())?.get(sha1)).toBe(url)
  vi.setSystemTime(Date.now() + 2 * 60 * 60_000)
  expect((await modgradeIndex())?.get(sha1)).toBe(url)
  await modgradeIndex()
  expect(fetchFeed).toHaveBeenCalledTimes(2)
  vi.setSystemTime(Date.now() + 5 * 60_000)
  expect((await modgradeIndex())?.get(sha1)).toBe(url)
  expect(fetchFeed.mock.calls[2]![1].headers.get('if-none-match')).toBe('"first"')
})
