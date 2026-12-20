import { newId } from './ids'
import type { H3Event } from 'h3'
import { BUILTIN_DECORATIONS, DECORATION_SLOTS, decorationPriceMinor, decorationTags, type Decoration, type CatalogBundle } from '../../shared/utils/decorations'
import { AUTHORSHIP_TERMS } from './catalog-licensing'
import { isAdmin } from '../../shared/utils/staff-roles'
import { q, one, usePool } from './db'
import { validateDecorationBundle } from './decoration-bundle'
import { parseDecorationChannels, parseDecorationVariants, SIDED_SLOTS } from '../../shared/utils/decoration-options'
import { authoredSide } from '../../app/lib/decorations/bedrock'
import { requireDecorationsRead } from './decorations-gate'
import { DEFAULT_DECORATION_PLAYER } from '../../shared/utils/decoration-player'
import { decorationPlayerSnapshot } from './decoration-player'
import { capeMetadata } from './decoration-capes'
import { updateBuiltinWisp, WISP_ASSET_REVISION } from './decoration-builtin-update'

/**
 * Whether decorations are on sale (NUXT_PUBLIC_DECORATION_SALES). While they are
 * not, every price reads as 0: everything is free to wear and nothing can be
 * bought. Only the admin catalog asks for the stored prices.
 */
export function decorationSalesOpen() {
  const flag = useRuntimeConfig().public.decorationSales
  return flag === true || flag === 'true'
}

export async function decorationCreator(user: { id: string, role?: string | null } | null) {
  return Boolean(user && (isAdmin(user) || await one('SELECT user_id FROM cosmetic_creator WHERE user_id = $1', [user.id])))
}

export async function requireDecorationCreator(event: H3Event) {
  const viewer = await requireDecorationsRead(event)
  if (!viewer || !await decorationCreator(viewer as { id: string, role?: string | null })) throw createError({ statusCode: 404, statusMessage: 'not found' })
  return viewer
}

export async function requireDecorationAdmin(event: H3Event) {
  const user = await requireDecorationsRead(event)
  if (!isAdmin(user as { role?: string } | null)) throw createError({ statusCode: 404 })
  return user!
}

export async function listDecorations(ownerId?: string, storedPrices = false, everyStatus = false): Promise<Decoration[]> {
  await ensureBuiltinDecorations()
  const priced = storedPrices || decorationSalesOpen()
  const rows = await q<{ id: string, slug: string, title: string, summary: string, meta: Record<string, any>, status: string, sha512: string | null, number: string | null }>(`
    SELECT p.id, p.slug, p.title, p.summary, p.meta, p.status, latest.sha512, latest.number
    FROM project p LEFT JOIN LATERAL (
      SELECT f.sha512, v.number FROM version v JOIN version_file f ON f.version_id = v.id
      WHERE v.project_id = p.id AND f.is_primary ORDER BY v.created DESC LIMIT 1
    ) latest ON TRUE
    WHERE p.type = 'cosmetic' AND ${ownerId ? 'p.owner_id = $1' : everyStatus ? 'TRUE' : "p.status = 'published'"}
    ORDER BY CASE WHEN p.meta ? 'builtinId' THEN 0 ELSE 1 END, p.meta->>'builtinOrder', p.created DESC`, ownerId ? [ownerId] : [])
  for (const row of rows) if (SIDED_SLOTS.includes(row.meta.slot) && !row.meta.builtinId && !('side' in row.meta) && row.sha512) row.meta.side = await recordAuthoredSide(row.id, row.sha512)
  const custom = rows.filter(row => DECORATION_SLOTS.includes(row.meta.slot)).map(row => ({
    id: row.meta.builtinId || row.id, projectId: row.id, builtinId: row.meta.builtinId,
    slug: row.slug, title: row.title, summary: row.summary, slot: row.meta.slot,
    priceMinor: priced ? decorationPriceMinor(row.meta.priceMinor) : 0, currency: 'EUR', version: row.number || undefined, status: row.status,
    assetUrl: row.sha512 ? `/api/catalog/decorations/files/${row.sha512}/bundle.spectra-cosmetic` : undefined,
    tags: decorationTags(row.meta.tags),
    assetFiles: Array.isArray(row.meta.assetFiles) ? row.meta.assetFiles : [],
    ...(Array.isArray(row.meta.channels) ? { channels: row.meta.channels } : {}),
    ...(Array.isArray(row.meta.variants) ? { variants: row.meta.variants } : {}),
    ...(row.meta.cape ? { cape: row.meta.cape } : {}),
    ...(typeof row.meta.allowOutline === 'boolean' ? { allowOutline: row.meta.allowOutline } : {}),
    ...(row.meta.side === 'left' || row.meta.side === 'right' ? { side: row.meta.side } : {}),
    previewPlayer: row.meta.previewPlayer && row.sha512 ? { ...row.meta.previewPlayer, skin: `/api/catalog/decorations/files/${row.sha512}/preview-skin.png` } : { ...DEFAULT_DECORATION_PLAYER },
  } satisfies Decoration))
  return custom
}

/** Reads which side a decoration published before sides were recorded was made for, once; null when it has none. */
async function recordAuthoredSide(projectId: string, sha512: string) {
  const blob = await one<{ content: Buffer }>('SELECT content FROM cosmetic_blob WHERE sha512 = $1', [sha512])
  let side: string | null = null
  try { side = blob ? authoredSide(JSON.parse(blob.content.toString('utf8')).files?.['geometry.json']) ?? null : null }
  catch {}
  await q(`UPDATE project SET meta = meta || jsonb_build_object('side', $2::text) WHERE id = $1`, [projectId, side])
  return side
}

export async function listDecorationBundles(storedPrices = false): Promise<CatalogBundle[]> {
  const bundles = await q<CatalogBundle>('SELECT id, slug, title, summary, items, price_minor AS "priceMinor" FROM cosmetic_bundle ORDER BY position, created')
  return storedPrices || decorationSalesOpen() ? bundles : bundles.map(bundle => ({ ...bundle, priceMinor: 0 }))
}

export async function publishDecoration(userId: string, input: Record<string, unknown>, admin = false, builtinId?: string) {
  if (!await decorationCreator({ id: userId, role: admin ? 'admin' : null })) throw createError({ statusCode: 404 })
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  const summary = typeof input.summary === 'string' ? input.summary.trim() : ''
  const slug = typeof input.slug === 'string' ? input.slug.trim().toLowerCase() : ''
  if (!title || title.length > 80 || !summary || summary.length > 400 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 64 || (!builtinId && BUILTIN_DECORATIONS.some(item => item.slug === slug))) throw createError({ statusCode: 400, statusMessage: 'Enter a title, summary and a unique lowercase slug' })
  if (input.authorship !== true) throw createError({ statusCode: 400, statusMessage: 'Confirm that you have permission to publish these files' })
  let parsed = await validateDecorationBundle(input.bundle)
  if (!builtinId) parsed = await validateDecorationBundle({ ...parsed.bundle, previewPlayer: await decorationPlayerSnapshot(input.previewPlayerName) })
  const previewPlayer = parsed.bundle.previewPlayer
  const playerMeta = previewPlayer ? { name: previewPlayer.name, uuid: previewPlayer.uuid, model: previewPlayer.model } : undefined
  const outlineMeta = { ...(parsed.bundle.allowOutline === undefined ? {} : { allowOutline: parsed.bundle.allowOutline }), ...(parsed.bundle.files['variants.json'] ? { variants: parseDecorationVariants(parsed.bundle.files['variants.json']) } : {}), ...(parsed.bundle.slot === 'cloak' ? { cape: capeMetadata(parsed.bundle.files) } : {}) }
  const id = newId(), version = newId(), fileId = newId(), now = Date.now()
  const status = input.publish === true ? 'published' : 'draft'
  const client = await usePool().connect()
  try {
    await client.query('BEGIN')
    if (!admin && !(await client.query('SELECT user_id FROM cosmetic_creator WHERE user_id = $1 FOR SHARE', [userId])).rowCount) throw createError({ statusCode: 404 })
    await client.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, requested_status, license,
      categories, meta, authorship_by, authorship_at, authorship_terms, created, updated, published)
      VALUES ($1,$2,'cosmetic',$3,$4,$5,$6,$7,'published','LicenseRef-All-Rights-Reserved',$8,$9,$3,$10,$11,$10,$10,$12)`,
    [id, slug, userId, title, summary, typeof input.description === 'string' ? input.description.slice(0, 20_000) : summary, status, [parsed.bundle.slot], JSON.stringify({ ...outlineMeta, slot: parsed.bundle.slot, priceMinor: 0, currency: 'EUR', format: 1, assetFiles: Object.keys(parsed.bundle.files), ...(parsed.bundle.files['channels.json'] ? { channels: parseDecorationChannels(parsed.bundle.files['channels.json']) } : {}), ...(playerMeta ? { previewPlayer: playerMeta } : {}), ...(SIDED_SLOTS.includes(parsed.bundle.slot) ? { side: authoredSide(parsed.bundle.files['geometry.json']) ?? null } : {}), ...(builtinId ? { builtinId, builtinOrder: BUILTIN_DECORATIONS.findIndex(item => item.id === builtinId) } : {}) }), now, AUTHORSHIP_TERMS, status === 'published' ? now : null])
    await client.query(`INSERT INTO version (id, project_id, number, name, channel, meta, created) VALUES ($1,$2,'1.0.0','1.0.0','release',$3,$4)`, [version, id, JSON.stringify({ format: 'spectra-cosmetic', slot: parsed.bundle.slot }), now])
    await client.query('INSERT INTO cosmetic_blob (sha512, content, created) VALUES ($1,$2,$3) ON CONFLICT (sha512) DO NOTHING', [parsed.sha512, parsed.content, now])
    await client.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, is_primary, object_key, created) VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8)`, [fileId, version, `${slug}-1.0.0.spectra-cosmetic`, parsed.content.length, parsed.sha1, parsed.sha512, `cosmetics:${parsed.sha512}`, now])
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    if ((error as { code?: string }).code === '23505') throw createError({ statusCode: 409, statusMessage: 'This slug is already in use' })
    throw error
  } finally { client.release() }
  return { id, slug, status, sha1: parsed.sha1, sha512: parsed.sha512, ...outlineMeta, previewPlayer: playerMeta ? { ...playerMeta, skin: `/api/catalog/decorations/files/${parsed.sha512}/preview-skin.png` } : { ...DEFAULT_DECORATION_PLAYER } }
}

let seeding: Promise<void> | undefined
export async function ensureBuiltinDecorations() {
  if (seeding) return seeding
  seeding = (async () => {
    const count = await one<{ n: number }>(`SELECT COUNT(*)::int AS n FROM project WHERE type = 'cosmetic' AND meta->>'builtinId' = ANY($1)
      AND (meta->>'builtinId' <> 'wisp' OR meta->>'builtinAssetRevision' = $2 OR meta->>'builtinAssetsCustom' = 'true')`, [BUILTIN_DECORATIONS.map(item => item.id), WISP_ASSET_REVISION])
    if (count?.n === BUILTIN_DECORATIONS.length) return
    const owner = await one<{ id: string }>(`SELECT id FROM "user" WHERE role IN ('owner','admin') AND banned IS NOT TRUE ORDER BY CASE WHEN role = 'owner' THEN 0 ELSE 1 END, id LIMIT 1`)
    if (!owner) return
    const storage = useStorage('assets:cosmetics')
    for (const item of BUILTIN_DECORATIONS) {
      const previous = await one<{ id: string, meta: Record<string, unknown> }>(`SELECT id, meta FROM project WHERE type = 'cosmetic' AND meta->>'builtinId' = $1`, [item.id])
      if (previous && (item.id !== 'wisp' || previous.meta.builtinAssetsCustom === true || String(previous.meta.builtinAssetRevision) === WISP_ASSET_REVISION)) continue
      const files: Record<string, unknown> = {}
      const names = item.slot === 'particles' ? ['particle.json', 'particle.png'] : ['geometry.json', 'animations.json', 'texture.png', ...(item.id === 'fox_tail' ? [] : ['emissive.png']), ...(item.id === 'wisp' ? ['channels.json'] : [])]
      for (const name of names) {
        const bytes = await storage.getItemRaw<Buffer>(`${item.id}/${name}`)
        if (!bytes) throw new Error(`Missing bundled decoration asset: ${item.id}/${name}`)
        files[name] = name.endsWith('.png') ? Buffer.from(bytes).toString('base64') : JSON.parse(Buffer.from(bytes).toString('utf8'))
      }
      if (previous) { await updateBuiltinWisp(previous.id, files); continue }
      const taken = await one('SELECT id FROM project WHERE slug = $1', [item.slug])
      try {
        const created = await publishDecoration(owner.id, { ...item, slug: taken ? `spectra-${item.slug}` : item.slug, authorship: true, publish: true, bundle: { format: 1, slot: item.slot, files } }, true, item.id)
        if (item.id === 'wisp') await usePool().query("UPDATE project SET meta = meta || jsonb_build_object('builtinAssetRevision', $2::text) WHERE id = $1", [created.id, WISP_ASSET_REVISION])
      }
      catch (error) { if ((error as { statusCode?: number }).statusCode !== 409) throw error }
    }
  })().finally(() => { seeding = undefined })
  return seeding
}
