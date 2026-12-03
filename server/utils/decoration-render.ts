import sharp from 'sharp'
import { renderCatalogDecoration, trimCatalogRender } from '../../app/lib/decorations/catalogRender'
import type { Texture } from '../../app/utils/mc/skinRender'
import { encodePng } from './png'
import { DEFAULT_DECORATION_PLAYER } from '../../shared/utils/decoration-player'
import { normaliseTexture } from './skinTexture'

async function decodeTexture(bytes: Buffer): Promise<Texture> {
  const { data, info } = await sharp(bytes, { limitInputPixels: 2048 * 2048 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height }
}

export const cachedDecorationRender = defineCachedFunction(async (_hash: string, content: Buffer, size: number, alternate: boolean) => {
  const bundle = JSON.parse(content.toString('utf8'))
  const skinBytes = bundle.previewPlayer?.skin ? Buffer.from(bundle.previewPlayer.skin, 'base64') : await useStorage('assets:skins').getItemRaw<Buffer>(DEFAULT_DECORATION_PLAYER.skin.split('/').at(-1)!)
  if (!skinBytes) throw new Error('Missing catalog skin')
  const skin = normaliseTexture(await decodeTexture(Buffer.from(skinBytes)))
  const textures = Object.fromEntries(await Promise.all(Object.entries(bundle.files).filter(([name]) => name.endsWith('.png')).map(async ([name, value]) => [name, await decodeTexture(Buffer.from(value as string, 'base64'))])))
  const result = trimCatalogRender(renderCatalogDecoration(skin, { ...bundle, textures, model: bundle.previewPlayer?.model ?? DEFAULT_DECORATION_PLAYER.model }, size, alternate))
  return encodePng(result.data, result.width, result.height).toString('base64')
}, {
  name: 'decoration-render-v7',
  maxAge: 60 * 60 * 24 * 30,
  getKey: (hash: string, _content: Buffer, size: number, alternate: boolean) => `${hash}:${size}:${alternate}`,
})
