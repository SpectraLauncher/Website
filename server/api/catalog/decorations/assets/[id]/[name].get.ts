import { BUILTIN_DECORATIONS } from '../../../../../../shared/utils/decorations'

const FILES = new Set(['geometry.json', 'animations.json', 'texture.png', 'emissive.png', 'channels.json', 'particle.json', 'particle.png'])

export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const id = getRouterParam(event, 'id') || ''
  const name = getRouterParam(event, 'name') || ''
  if (!BUILTIN_DECORATIONS.some(item => item.id === id) || !FILES.has(name)) throw createError({ statusCode: 404 })
  const asset = await useStorage('assets:cosmetics').getItemRaw<Buffer>(`${id}/${name}`)
  if (!asset) throw createError({ statusCode: 404 })
  setHeader(event, 'Content-Type', name.endsWith('.png') ? 'image/png' : 'application/json')
  setHeader(event, 'Cache-Control', 'private, max-age=3600')
  return asset
})
