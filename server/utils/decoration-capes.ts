import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { CAPE_UPLOAD_BYTES, CAPE_UPLOAD_HASH, capeLayout, type CapeDesign } from '../../shared/utils/cape-design'
import { q, one } from './db'
import { r2Delete, r2ObjectUrl, r2Put, useR2 } from './r2'
import { forgetImage, recordImage } from './images'
import { enqueue } from './queue'

export async function validateCapePng(encoded: unknown) {
  if (typeof encoded !== 'string' || encoded.length > Math.ceil(CAPE_UPLOAD_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw createError({ statusCode: 400, statusMessage: 'Upload a PNG cape smaller than 4 MB' })
  const content = Buffer.from(encoded, 'base64')
  try {
    const image = sharp(content, { limitInputPixels: 2048 * 2048 })
    const meta = await image.metadata()
    if (meta.format !== 'png' || (meta.pages ?? 1) !== 1 || !meta.width || !meta.height || meta.width > 2048 || meta.height > 2048 || !capeLayout(meta.width, meta.height)) throw new Error('layout')
    await image.raw().toBuffer()
    return { content, width: meta.width, height: meta.height, sha512: createHash('sha512').update(content).digest('hex') }
  } catch { throw createError({ statusCode: 400, statusMessage: 'Choose a valid single-frame Minecraft cape PNG, up to 2048 pixels per side' }) }
}

export async function validateCapeFiles(files: Record<string, any>): Promise<CapeDesign> {
  if (Object.keys(files).some(key => !['cape.json', 'texture.png'].includes(key))) throw createError({ statusCode: 400, statusMessage: 'A cape needs only cape.json and texture.png' })
  const definition = files['cape.json'] ?? { custom: false, presets: [{ id: 'default', label: 'Default', texture: files['texture.png'] }] }
  if (!definition || typeof definition !== 'object' || Object.keys(definition).some(key => !['custom', 'presets'].includes(key)) || typeof definition.custom !== 'boolean' || !Array.isArray(definition.presets) || definition.presets.length < 1 || definition.presets.length > 8) throw createError({ statusCode: 400, statusMessage: 'A cape needs 1–8 named designs' })
  const presets = [], seen = new Set<string>()
  for (const preset of definition.presets) {
    if (!preset || typeof preset !== 'object' || Object.keys(preset).some(key => !['id', 'label', 'texture', 'width', 'height'].includes(key)) || typeof preset.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(preset.id) || seen.has(preset.id) || typeof preset.label !== 'string' || !preset.label.trim() || preset.label.length > 32) throw createError({ statusCode: 400, statusMessage: 'Cape designs need unique IDs and labels' })
    const image = await validateCapePng(preset.texture)
    seen.add(preset.id)
    presets.push({ id: preset.id, label: preset.label.trim(), width: image.width, height: image.height, texture: image.content.toString('base64') })
  }
  files['cape.json'] = { custom: definition.custom, presets }
  files['texture.png'] = presets[0]!.texture
  return { custom: definition.custom, presets: presets.map(({ texture: _texture, ...preset }) => preset) }
}

export function capeMetadata(files: Record<string, any>): CapeDesign | undefined {
  const definition = files['cape.json']
  return definition ? { custom: definition.custom, presets: definition.presets.map(({ texture: _texture, ...preset }: any) => preset) } : undefined
}

export async function storeCapeUpload(userId: string, encoded: unknown) {
  const image = await validateCapePng(encoded)
  const r2 = useR2()
  if (!r2) throw createError({ statusCode: 501, statusMessage: 'Cape image storage is not configured' })
  const key = capeUploadKey(userId, image.sha512)
  await recordImage({ key, context: 'user', ownerId: userId, subjectId: userId, size: image.content.length })
  try { await r2Put(r2, key, image.content, 'image/png', 'private, no-store') }
  catch { throw createError({ statusCode: 502, statusMessage: 'The cape image could not be stored. Please try again.' }) }
  await q('INSERT INTO cosmetic_cape_upload (user_id, sha512, object_key, width, height, created) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_id,sha512) DO NOTHING', [userId, image.sha512, key, image.width, image.height, Date.now()])
  return { hash: image.sha512, width: image.width, height: image.height }
}

export function capeUploadKey(userId: string, hash: string) {
  return `users/${encodeURIComponent(userId)}/capes/${hash}.png`
}

export async function readCapeUpload(userId: string, hash: string) {
  const row = await one<{ object_key: string }>('SELECT object_key FROM cosmetic_cape_upload WHERE user_id = $1 AND sha512 = $2', [userId, hash])
  if (!row || row.object_key !== capeUploadKey(userId, hash)) return null
  const r2 = useR2()
  if (!r2) throw createError({ statusCode: 503, statusMessage: 'Cape image storage is unavailable' })
  const response = await r2.client.fetch(r2ObjectUrl(r2, row.object_key), { method: 'GET' })
  if (response.status === 404) return null
  if (!response.ok) throw createError({ statusCode: 502, statusMessage: 'The cape image could not be loaded' })
  return Buffer.from(await response.arrayBuffer())
}

export async function deleteCapeUploadObjects(userId: string) {
  const rows = await q<{ object_key: string }>("SELECT object_key FROM stored_image WHERE context = 'user' AND subject_id = $1 AND object_key LIKE $2", [userId, `users/${encodeURIComponent(userId)}/capes/%`])
  const r2 = useR2()
  if (!r2) return
  // Keep the registry until the account is gone: its orphan sweep retries a
  // failed deletion and catches an upload that finishes during account closure.
  for (const row of rows) await r2Delete(r2, row.object_key)
}

export function queueCapeCleanup() { return enqueue('cape-cleanup') }

export async function cleanupDeletedCapes(limit = 200) {
  const r2 = useR2()
  if (!r2) return 0
  const rows = await q<{ object_key: string, subject_id: string }>(`SELECT i.object_key, i.subject_id FROM stored_image i
    WHERE i.context = 'user' AND i.subject_id IS NOT NULL AND i.object_key LIKE 'users/%/capes/%.png'
      AND NOT EXISTS (SELECT 1 FROM "user" u WHERE u.id = i.subject_id)
    ORDER BY i.created LIMIT $1`, [limit])
  let removed = 0, failed = 0
  for (const row of rows) {
    const hash = /\/([a-f0-9]{128})\.png$/.exec(row.object_key)?.[1]
    if (!hash || row.object_key !== capeUploadKey(row.subject_id, hash)) continue
    if (!await r2Delete(r2, row.object_key)) { failed++; continue }
    await forgetImage(row.object_key); removed++
  }
  if (failed) throw new Error('Cape cleanup will retry failed R2 deletions')
  return removed
}

export async function validateCapeUploads(userId: string, settings: Record<string, any> | null) {
  const hashes = [...new Set(Object.values(settings ?? {}).flatMap(value => typeof value?.cape === 'string' ? value.cape.match(CAPE_UPLOAD_HASH)?.[1] ?? [] : []))]
  if (!hashes.length) return
  const row = await one<{ n: number }>('SELECT COUNT(*)::int AS n FROM cosmetic_cape_upload WHERE user_id = $1 AND sha512 = ANY($2)', [userId, hashes])
  if (row?.n !== hashes.length) throw createError({ statusCode: 400, statusMessage: 'Upload your cape image before saving this outfit' })
}
