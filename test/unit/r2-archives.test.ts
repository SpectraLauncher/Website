import { AwsClient } from 'aws4fetch'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { archiveStorage, r2CopyArchive, r2Sha256, r2SignedPut } from '../../server/utils/r2'
import { packKey } from '../../server/utils/share'

const client = new AwsClient({ accessKeyId: 'test', secretAccessKey: 'test', service: 's3', region: 'auto' })
const config = { accountId: 'r2-test', bucket: 'private-test', publicUrl: '', client }

afterEach(() => vi.unstubAllEnvs())

describe('storage for shared archives', () => {
  it('uses the private bucket key only for new archives', () => {
    vi.stubEnv('R2_ACCOUNT_ID', 'test-account')
    vi.stubEnv('R2_BUCKET', 'public-test')
    vi.stubEnv('R2_PUBLIC_URL', 'https://cdn.example')
    vi.stubEnv('R2_ACCESS_KEY_ID', 'public-key')
    vi.stubEnv('R2_SECRET_ACCESS_KEY', 'public-secret')
    vi.stubEnv('R2_QUARANTINE_BUCKET', 'private-test')
    vi.stubEnv('R2_QUARANTINE_ACCESS_KEY_ID', 'private-key')
    vi.stubEnv('R2_QUARANTINE_SECRET_ACCESS_KEY', 'private-secret')

    expect(archiveStorage('packs/ABC234/1.zip')?.client.accessKeyId).toBe('public-key')
    const pending = archiveStorage('pending/packs/ABC234/1/test.zip')
    expect(pending?.bucket).toBe('private-test')
    expect(pending?.client.accessKeyId).toBe('private-key')

    vi.stubEnv('R2_QUARANTINE_SECRET_ACCESS_KEY', '')
    expect(archiveStorage('private/packs/ABC234/1/test.zip')).toBeNull()
    vi.stubEnv('R2_QUARANTINE_ACCESS_KEY_ID', '')
    expect(archiveStorage('private/packs/ABC234/1/test.zip')?.client.accessKeyId).toBe('public-key')
  })

  it('signs the expected length on a unique staging key', async () => {
    const pending = packKey('ABC234', 2, true)
    const url = new URL(await r2SignedPut(config, pending, 60, 42))
    expect(url.pathname).toBe(`/private-test/${pending}`)
    expect(url.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toContain('content-length')
    expect(pending).not.toBe(packKey('ABC234', 2, true))
    expect(packKey('ABC234', 2)).toMatch(/^private\/packs\//)
  })

  it('conditionally copies into a different key and checks the archived bytes', async () => {
    const pending = packKey('ABC234', 2, true)
    const published = packKey('ABC234', 2)
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 412 }))
      .mockResolvedValueOnce(new Response('<CopyObjectResult></CopyObjectResult>'))
      .mockResolvedValueOnce(new Response('abc'))
      .mockResolvedValueOnce(new Response('abcd'))
    const storage = { ...config, client: { fetch } as unknown as AwsClient }

    await expect(r2CopyArchive(storage, pending, published, '"version"')).resolves.toBe(false)
    await expect(r2CopyArchive(storage, pending, published, '"version"')).resolves.toBe(true)
    expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining(published), expect.objectContaining({
      headers: expect.objectContaining({
        'x-amz-copy-source': `/private-test/${pending}`,
        'x-amz-copy-source-if-match': '"version"',
      }),
    }))
    await expect(r2Sha256(storage, published, 3)).resolves.toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    await expect(r2Sha256(storage, published, 3)).resolves.toBeNull()
  })
})
