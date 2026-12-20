
import { AwsClient } from 'aws4fetch'
import { createHash } from 'node:crypto'

export interface R2Config {
  accountId: string
  bucket: string
  publicUrl: string
  client: AwsClient
}

export function useR2(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID
  const accessKeyId = process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
  const bucket = process.env.R2_BUCKET
  const publicUrl = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '')
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) return null

  return {
    accountId,
    bucket,
    publicUrl,
    client: new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' }),
  }
}

export function r2ObjectUrl(cfg: R2Config, key: string) {
  return `https://${cfg.accountId}.r2.cloudflarestorage.com/${cfg.bucket}/${key}`
}

export function useQuarantineR2(): R2Config | null {
  const publicStorage = useR2()
  const bucket = process.env.R2_QUARANTINE_BUCKET?.trim()
  if (!publicStorage || !bucket || bucket === publicStorage.bucket) return null

  const accessKeyId = process.env.R2_QUARANTINE_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_QUARANTINE_SECRET_ACCESS_KEY
  if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) return null
  const client = accessKeyId && secretAccessKey
    ? new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' })
    : publicStorage.client
  return { ...publicStorage, bucket, publicUrl: '', client }
}

export function archiveStorage(key: string) {
  return key.startsWith('pending/') || key.startsWith('private/') ? useQuarantineR2() : useR2()
}

export async function deleteArchive(key: string) {
  const storage = archiveStorage(key)
  return storage ? r2Delete(storage, key) : false
}

export async function r2Put(cfg: R2Config, key: string, body: BodyInit, contentType: string, cacheControl = 'public, max-age=31536000, immutable') {
  const res = await cfg.client.fetch(r2ObjectUrl(cfg, key), {
    method: 'PUT',
    body,
    headers: { 'content-type': contentType, 'cache-control': cacheControl },
  })
  if (!res.ok) throw new Error(`R2 rejected the upload (${res.status}): ${await res.text()}`)
}

export async function r2SignedPut(cfg: R2Config, key: string, expiresIn: number, size: number) {
  const signed = await cfg.client.sign(
    `${r2ObjectUrl(cfg, key)}?X-Amz-Expires=${expiresIn}`,
    { method: 'PUT', headers: { 'content-length': String(size) }, aws: { signQuery: true, allHeaders: true } },
  )
  return signed.url
}

export async function r2SignedGet(cfg: R2Config, key: string, expiresIn = 900) {
  const signed = await cfg.client.sign(
    `${r2ObjectUrl(cfg, key)}?X-Amz-Expires=${expiresIn}`,
    { method: 'GET', aws: { signQuery: true } },
  )
  return signed.url
}

export async function r2Size(cfg: R2Config, key: string): Promise<number | null> {
  return (await r2Head(cfg, key))?.size ?? null
}

export async function r2Head(cfg: R2Config, key: string) {
  const res = await cfg.client.fetch(r2ObjectUrl(cfg, key), { method: 'HEAD' })
  if (!res.ok) return null
  const length = res.headers.get('content-length')
  if (length === null || !/^\d+$/.test(length)) return null
  const size = Number(length)
  return Number.isSafeInteger(size) ? { size, etag: res.headers.get('etag') } : null
}

// Pin the source selected by R2 to the version whose size was checked.
export async function r2CopyArchive(cfg: R2Config, from: string, to: string, etag: string) {
  const res = await cfg.client.fetch(r2ObjectUrl(cfg, to), {
    method: 'PUT',
    headers: {
      'x-amz-copy-source': `/${cfg.bucket}/${from}`,
      'x-amz-copy-source-if-match': etag,
      'x-amz-metadata-directive': 'REPLACE',
      'content-type': 'application/zip',
      'cache-control': 'private, no-store',
    },
  })
  const body = await res.text()
  if (res.status === 404 || res.status === 412) return false
  if (!res.ok || !/<CopyObjectResult[\s>]/.test(body)) {
    throw new Error(`R2 could not copy the archive (${res.status})`)
  }
  return true
}

export async function r2Sha256(cfg: R2Config, key: string, size: number) {
  const res = await cfg.client.fetch(r2ObjectUrl(cfg, key), { method: 'GET' })
  if (!res.ok || !res.body) return null

  const hash = createHash('sha256')
  const reader = res.body.getReader()
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > size) {
        await reader.cancel()
        return null
      }
      hash.update(value)
    }
  } finally {
    reader.releaseLock()
  }
  return bytes === size ? hash.digest('hex') : null
}

export async function r2Delete(cfg: R2Config, key: string) {
  try {
    const res = await cfg.client.fetch(r2ObjectUrl(cfg, key), { method: 'DELETE' })
    if (!res.ok && res.status !== 404) {
      console.error('[r2] delete failed', key, res.status)
      return false
    }
    return true
  } catch (e) {
    console.error('[r2] delete failed', key, e)
    return false
  }
}

export const UPLOAD_URL_TTL = 2 * 60 * 60
