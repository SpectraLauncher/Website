import sharp from 'sharp'
import { DEFAULT_DECORATION_PLAYER, isDecorationPlayerName, type DecorationPlayer } from '../../shared/utils/decoration-player'
import { resolveProfile } from './mojang'
import { normaliseTexture } from './skinTexture'
import { encodePng } from './png'

export async function decorationPlayerSnapshot(input: unknown): Promise<DecorationPlayer> {
  const name = input === undefined || input === '' ? DEFAULT_DECORATION_PLAYER.name : input
  if (typeof name !== 'string' || !isDecorationPlayerName(name.trim())) throw createError({ statusCode: 400, statusMessage: 'Enter a Minecraft username with 1–16 letters, numbers or underscores' })
  if (name.trim().toLowerCase() === DEFAULT_DECORATION_PLAYER.name.toLowerCase()) {
    const bytes = await useStorage('assets:skins').getItemRaw<Buffer>(DEFAULT_DECORATION_PLAYER.skin.split('/').at(-1)!)
    if (!bytes) throw createError({ statusCode: 503, statusMessage: 'The default catalog skin is unavailable. Please try again.' })
    return { ...DEFAULT_DECORATION_PLAYER, skin: Buffer.from(bytes).toString('base64') }
  }
  const profile = await resolveProfile(name.trim())
  if (!profile) throw createError({ statusCode: 404, statusMessage: 'Minecraft player not found. Check the username.' })
  if (!profile.skin || !/^https:\/\/textures\.minecraft\.net\/texture\/[a-f0-9]{32,64}$/i.test(profile.skin)) throw createError({ statusCode: 422, statusMessage: 'This Minecraft profile has no skin available for the catalog.' })
  let bytes: Buffer
  try {
    const response = await fetch(profile.skin, { signal: AbortSignal.timeout(8000), redirect: 'error' })
    if (!response.ok || Number(response.headers.get('content-length') || 0) > 512 * 1024 || !response.body) throw new Error('Skin unavailable')
    const reader = response.body.getReader(), chunks: Uint8Array[] = []
    let length = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        length += value.length
        if (length > 512 * 1024) throw new Error('Skin too large')
        chunks.push(value)
      }
    } finally { await reader.cancel() }
    bytes = Buffer.concat(chunks)
  } catch { throw createError({ statusCode: 502, statusMessage: 'The Minecraft skin could not be downloaded. Please try again.' }) }
  let skin: Buffer
  try {
    const image = sharp(bytes, { limitInputPixels: 64 * 64 })
    const meta = await image.metadata()
    if (meta.format !== 'png' || meta.width !== 64 || ![32, 64].includes(meta.height!) || (meta.pages || 1) !== 1) throw new Error('Unsupported skin')
    const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const normalized = normaliseTexture({ data: new Uint8ClampedArray(data), width: info.width, height: info.height })
    skin = encodePng(normalized.data, normalized.width, normalized.height)
  } catch { throw createError({ statusCode: 422, statusMessage: 'The Minecraft skin could not be read. Choose another player.' }) }
  return { name: profile.name, uuid: profile.uuid.replaceAll('-', '').toLowerCase(), model: profile.model, skin: skin.toString('base64') }
}
