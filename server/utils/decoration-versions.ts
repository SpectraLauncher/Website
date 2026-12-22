import { isAdmin } from '../../shared/utils/staff-roles'
import { authoredSide } from '../../app/lib/decorations/bedrock'
import { one, q, usePool } from './db'
import { newId } from './ids'
import { validateDecorationBundle, DECORATION_FILES } from './decoration-bundle'
import { capeMetadata } from './decoration-capes'
import { WISP_ASSET_REVISION } from './decoration-builtin-update'

interface Actor { id: string, role?: string | null }
interface Project { id: string, slug: string, meta: Record<string, any>, status: string }
const missing = () => createError({ statusCode: 404, statusMessage: 'Decoration not found' })
const invalid = (statusMessage: string) => createError({ statusCode: 400, statusMessage })
const conflict = () => createError({ statusCode: 409, statusMessage: 'A newer version was uploaded. Reload the current files before replacing them.' })

async function editableProject(actor: Actor, id: string) {
  const project = await one<Project>(`SELECT p.id,p.slug,p.meta,p.status FROM project p WHERE p.id=$1 AND p.type='cosmetic'
    AND (p.owner_id=$2 OR $3) AND ($3 OR EXISTS (SELECT 1 FROM cosmetic_creator WHERE user_id=$2))
    AND (NOT (p.meta ? 'builtinId') OR $3)`, [id, actor.id, isAdmin(actor)])
  if (!project) throw missing()
  return project
}

export async function decorationVersionFiles(actor: Actor, id: string) {
  const project = await editableProject(actor, id)
  const versions = await q<{ number: string, changelog: string, created: number, sha512: string }>(`SELECT v.number,v.changelog,v.created,f.sha512 FROM version v JOIN version_file f ON f.version_id=v.id AND f.is_primary WHERE v.project_id=$1 ORDER BY v.created DESC`, [id])
  const latest = versions[0]
  const blob = latest && await one<{ content: Buffer }>('SELECT content FROM cosmetic_blob WHERE sha512=$1', [latest.sha512])
  if (!blob) throw missing()
  let next = versions.length
  while (versions.some(version => version.number === `1.0.${next}`)) next++
  return { status: project.status, sha512: latest!.sha512, number: latest!.number, nextNumber: `1.0.${next}`, bundle: JSON.parse(blob.content.toString()), versions }
}

export async function prepareDecorationVersion(actor: Actor, id: string, input: Record<string, any>) {
  const current = await decorationVersionFiles(actor, id)
  if (input.baseSha512 !== current.sha512) throw conflict()
  if (input.authorship !== true) throw invalid('Confirm that you have permission to publish these files')
  if (typeof input.number !== 'string' || !/^[a-z0-9][a-z0-9._+-]{0,63}$/i.test(input.number)) throw invalid('Enter a version number using letters, numbers, dots, hyphens or underscores')
  if (typeof input.changelog !== 'string' || input.changelog.length > 10_000) throw invalid('Version notes must be shorter than 10,000 characters')
  if (current.versions.some(version => version.number === input.number)) throw createError({ statusCode: 409, statusMessage: 'That version number already exists' })
  const object = (value: unknown) => Boolean(value && typeof value === 'object' && !Array.isArray(value))
  if (input.bundle !== undefined && (!object(input.bundle) || input.bundle.format !== 1 || input.bundle.slot !== current.bundle.slot || input.files !== undefined)) throw invalid('Upload one bundle in the existing category, or individual exported files')
  if (input.files !== undefined && !object(input.files)) throw invalid('Upload exported JSON and PNG files')
  if (input.removeFiles !== undefined && (!Array.isArray(input.removeFiles) || input.removeFiles.length > DECORATION_FILES.length || input.removeFiles.some((name: unknown) => !(DECORATION_FILES as readonly unknown[]).includes(name)))) throw invalid('Invalid files to remove')
  const files = input.bundle ? { ...input.bundle.files } : { ...current.bundle.files, ...input.files }
  for (const name of input.removeFiles ?? []) delete files[name]
  const parsed = await validateDecorationBundle({ ...current.bundle, files, allowOutline: input.allowOutline ?? input.bundle?.allowOutline ?? current.bundle.allowOutline })
  if (parsed.sha512 === current.sha512) throw invalid('These files match the current version. Choose the corrected files first.')
  return parsed
}

export async function saveDecorationVersion(actor: Actor, id: string, input: Record<string, any>) {
  const parsed = await prepareDecorationVersion(actor, id, input)
  const client = await usePool().connect()
  try {
    await client.query('BEGIN')
    if (!isAdmin(actor) && !(await client.query('SELECT user_id FROM cosmetic_creator WHERE user_id=$1 FOR SHARE', [actor.id])).rowCount) throw missing()
    const project = (await client.query<Project>(`SELECT p.id,p.slug,p.meta,p.status FROM project p WHERE p.id=$1 AND p.type='cosmetic'
      AND (p.owner_id=$2 OR $3) AND ($3 OR EXISTS (SELECT 1 FROM cosmetic_creator WHERE user_id=$2))
      AND (NOT (p.meta ? 'builtinId') OR $3) FOR UPDATE`, [id, actor.id, isAdmin(actor)])).rows[0]
    if (!project) throw missing()
    const latest = (await client.query<{ sha512: string, created: string }>('SELECT f.sha512,v.created FROM version v JOIN version_file f ON f.version_id=v.id AND f.is_primary WHERE v.project_id=$1 ORDER BY v.created DESC LIMIT 1', [id])).rows[0]
    if (latest?.sha512 !== input.baseSha512) throw conflict()
    const version = newId(), now = Math.max(Date.now(), Number(latest.created) + 1), files = parsed.bundle.files
    await client.query('INSERT INTO version (id,project_id,number,name,changelog,channel,meta,created) VALUES ($1,$2,$3,$3,$4,\'release\',$5,$6)', [version,id,input.number,input.changelog,JSON.stringify({ format: 'spectra-cosmetic', slot: parsed.bundle.slot }),now])
    await client.query('INSERT INTO cosmetic_blob (sha512,content,created) VALUES ($1,$2,$3) ON CONFLICT (sha512) DO NOTHING', [parsed.sha512,parsed.content,now])
    await client.query('INSERT INTO version_file (id,version_id,filename,size,sha1,sha512,is_primary,object_key,created) VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8)', [newId(),version,`${project.slug}-${input.number}.spectra-cosmetic`,parsed.content.length,parsed.sha1,parsed.sha512,`cosmetics:${parsed.sha512}`,now])
    const meta = { assetFiles: Object.keys(files), channels: files['channels.json'] ?? [], variants: files['variants.json'] ?? [], allowOutline: parsed.bundle.allowOutline ?? true, side: files['geometry.json'] ? authoredSide(files['geometry.json']) ?? null : null, ...(parsed.bundle.slot === 'cloak' ? { cape: capeMetadata(files) } : {}), ...(project.meta.builtinId ? { builtinAssetsCustom: true, ...(project.meta.builtinId === 'wisp' ? { builtinAssetRevision: WISP_ASSET_REVISION } : {}) } : {}) }
    await client.query('UPDATE project SET meta=meta || $2::jsonb,updated=$3 WHERE id=$1', [id,JSON.stringify(meta),now])
    await client.query('COMMIT')
    return { id, versionId: version, number: input.number, sha512: parsed.sha512, status: project.status }
  } catch (error) {
    await client.query('ROLLBACK')
    if ((error as { code?: string }).code === '23505') throw createError({ statusCode: 409, statusMessage: 'That version number already exists' })
    throw error
  } finally { client.release() }
}
