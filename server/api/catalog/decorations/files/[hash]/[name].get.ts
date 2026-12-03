import { DECORATION_FILES } from '../../../../../utils/decoration-bundle'

export default defineEventHandler(async (event) => {
  const user = await requireDecorationsRead(event)
  const hash = getRouterParam(event, 'hash') || ''
  const name = getRouterParam(event, 'name') || ''
  if (!/^[a-f0-9]{128}$/.test(hash) || (name !== 'bundle.spectra-cosmetic' && name !== 'preview-skin.png' && !/^cape-[a-z0-9-]{1,32}\.png$/.test(name) && !(DECORATION_FILES as readonly string[]).includes(name))) throw createError({ statusCode: 404 })
  const row = await one<{ content: Buffer }>(`SELECT b.content FROM cosmetic_blob b WHERE b.sha512 = $1 AND EXISTS (
    SELECT 1 FROM version_file f JOIN version v ON v.id = f.version_id JOIN project p ON p.id = v.project_id
    WHERE f.sha512 = b.sha512 AND p.type = 'cosmetic' AND (p.status = 'published' OR p.owner_id = $2 OR $3))`, [hash, user?.id || '', isAdmin(user as { role?: string } | null)])
  if (!row) throw createError({ statusCode: 404 })
  setHeader(event, 'Cache-Control', 'private, no-store')
  if (name === 'bundle.spectra-cosmetic') { setHeader(event, 'Content-Type', 'application/json'); return row.content }
  const bundle = JSON.parse(row.content.toString('utf8'))
  const preset = /^cape-(.+)\.png$/.exec(name)
  const asset = name === 'preview-skin.png' ? bundle.previewPlayer?.skin : preset ? bundle.files['cape.json']?.presets.find((entry: any) => entry.id === preset[1])?.texture : bundle.files[name]
  if (!asset) throw createError({ statusCode: 404 })
  setHeader(event, 'Content-Type', name.endsWith('.png') ? 'image/png' : 'application/json')
  return name.endsWith('.png') ? Buffer.from(asset, 'base64') : asset
})
