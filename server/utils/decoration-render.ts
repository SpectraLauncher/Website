import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { renderCatalogDecoration, renderCatalogOutfit, trimCatalogRender, type CatalogRenderSource } from '../../app/lib/decorations/catalogRender'
import type { SkinRenderResult, Texture } from '../../app/utils/mc/skinRender'
import { encodePng } from './png'
import { DEFAULT_DECORATION_PLAYER } from '../../shared/utils/decoration-player'
import { normaliseTexture } from './skinTexture'

async function decodeTexture(bytes: Buffer): Promise<Texture> {
  const { data, info } = await sharp(bytes, { limitInputPixels: 2048 * 2048 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height }
}

async function catalogSkin(encoded?: string) {
  const skinBytes = encoded ? Buffer.from(encoded, 'base64') : await useStorage('assets:skins').getItemRaw<Buffer>(DEFAULT_DECORATION_PLAYER.skin.split('/').at(-1)!)
  if (!skinBytes) throw new Error('Missing catalog skin')
  return normaliseTexture(await decodeTexture(Buffer.from(skinBytes)))
}

async function catalogSource(content: Buffer): Promise<CatalogRenderSource & { previewPlayer?: { skin?: string, model?: CatalogRenderSource['model'] } }> {
  const bundle = JSON.parse(content.toString('utf8'))
  const textures = Object.fromEntries(await Promise.all(Object.entries(bundle.files).filter(([name]) => name.endsWith('.png')).map(async ([name, value]) => [name, await decodeTexture(Buffer.from(value as string, 'base64'))])))
  return { ...bundle, textures, model: bundle.previewPlayer?.model ?? DEFAULT_DECORATION_PLAYER.model }
}

function png(result: SkinRenderResult) {
  const trimmed = trimCatalogRender(result)
  return encodePng(trimmed.data, trimmed.width, trimmed.height).toString('base64')
}

export const cachedDecorationRender = defineCachedFunction(async (_hash: string, content: Buffer, size: number, alternate: boolean) => {
  const source = await catalogSource(content)
  return png(renderCatalogDecoration(await catalogSkin(source.previewPlayer?.skin), source, size, alternate))
}, {
  name: 'decoration-render-v7',
  maxAge: 60 * 60 * 24 * 30,
  getKey: (hash: string, _content: Buffer, size: number, alternate: boolean) => `${hash}:${size}:${alternate}`,
})

/** A set's decorations worn together on the default catalog player. Keyed by the files, so editing the set renders it anew. */
export const cachedOutfitRender = defineCachedFunction(async (_hashes: string[], contents: () => Promise<Buffer[]>, size: number, alternate: boolean) => {
  const sources = await Promise.all((await contents()).map(catalogSource))
  return png(renderCatalogOutfit(await catalogSkin(), sources.map(source => ({ ...source, model: DEFAULT_DECORATION_PLAYER.model })), size, alternate))
}, {
  name: 'decoration-outfit-render-v1',
  maxAge: 60 * 60 * 24 * 30,
  getKey: (hashes: string[], _contents: () => Promise<Buffer[]>, size: number, alternate: boolean) => `${createHash('sha256').update(hashes.join()).digest('hex')}:${size}:${alternate}`,
})
