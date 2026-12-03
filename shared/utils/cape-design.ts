export interface CapePreset { id: string, label: string, width: number, height: number }
export interface CapeDesign { custom: boolean, presets: CapePreset[] }
export const CAPE_UPLOAD_BYTES = 4 * 1024 * 1024
export const CAPE_SOURCE_BYTES = 10 * 1024 * 1024
export const CAPE_MAX_SCALE = 64
export const CAPE_UPLOAD_HASH = /^upload:([a-f0-9]{128})$/

export function capeLayout(width: number, height: number) {
  for (const [w, h] of [[22, 17], [64, 32], [46, 22]]) {
    const scale = width / w!
    if (Number.isInteger(scale) && scale >= 1 && scale <= CAPE_MAX_SCALE && height === h! * scale) return { scale, width: w!, height: h! }
  }
  return null
}

export function capeCrop(width: number, height: number, zoom = 1, x = 0, y = 0) {
  if (![width, height, zoom, x, y].every(Number.isFinite) || width <= 0 || height <= 0) throw new Error('Invalid image dimensions')
  const ratio = 10 / 16, z = Math.max(1, Math.min(4, zoom))
  const w = Math.min(width, height * ratio) / z, h = w / ratio
  return { x: (width - w) * (1 + Math.max(-1, Math.min(1, x))) / 2, y: (height - h) * (1 + Math.max(-1, Math.min(1, y))) / 2, width: w, height: h }
}

export function capeFaceSize(crop: { width: number, height: number }) {
  const scale = Math.max(1, Math.min(CAPE_MAX_SCALE, Math.floor(Math.min(crop.width / 10, crop.height / 16))))
  return { width: 10 * scale, height: 16 * scale, scale }
}

export function capeAtlas(face: { data: Uint8ClampedArray, width: number, height: number }) {
  const scale = face.width / 10
  if (!Number.isInteger(scale) || scale < 1 || scale > CAPE_MAX_SCALE || face.height !== 16 * scale || face.data.length !== face.width * face.height * 4) throw new Error('Invalid cape face')
  const width = 22 * scale, height = 17 * scale, data = new Uint8ClampedArray(width * height * 4)
  const pixel = (x: number, y: number, sx: number, sy: number) => data.set(face.data.subarray((sy * face.width + sx) * 4, (sy * face.width + sx) * 4 + 4), (y * width + x) * 4)
  for (let y = 0; y < face.height; y++) {
    for (let x = 0; x < face.width; x++) {
      pixel(scale + x, scale + y, x, y)
      pixel(12 * scale + x, scale + y, x, y)
    }
    for (let x = 0; x < scale; x++) { pixel(x, y + scale, 0, y); pixel(11 * scale + x, y + scale, face.width - 1, y) }
  }
  for (let y = 0; y < scale; y++) for (let x = 0; x < face.width; x++) { pixel(scale + x, y, x, 0); pixel(11 * scale + x, y, x, face.height - 1) }
  return { width, height, data }
}

export function decorationCapeUrl(item: { assetUrl?: string, cape?: CapeDesign }, choice?: string) {
  if (!item.cape || !item.assetUrl || !/^\/api\/catalog\/decorations\/files\/[a-f0-9]{128}\/bundle\.spectra-cosmetic$/.test(item.assetUrl)) return null
  const upload = item.cape.custom && choice?.match(CAPE_UPLOAD_HASH)
  if (upload) return `/api/catalog/decorations/capes/${upload[1]}/texture.png`
  const preset = item.cape.presets.find(preset => preset.id === choice) ?? item.cape.presets[0]
  return preset ? item.assetUrl.replace('bundle.spectra-cosmetic', `cape-${preset.id}.png`) : null
}
