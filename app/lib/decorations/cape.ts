import type { Texture } from '../../utils/mc/skinRender'

export const isMinecraftCapeUrl = (url: unknown): url is string => typeof url === 'string' && /^https:\/\/textures\.minecraft\.net\/texture\/[a-f0-9]{32,64}$/i.test(url)

export function previewCapeTexture(): Texture {
  const width = 64, height = 32, data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const fold = x % 10, shade = 43 + Math.round(9 * Math.sin(fold / 10 * Math.PI)) + (y % 4 === 0 ? 2 : 0)
    data.set([shade, shade + 12, shade + 20, 255], (y * width + x) * 4)
  }
  return { data, width, height }
}

export function capeAngles(seconds: number, walking: boolean, torsoPitch = 0): [number, number, number] {
  return [9 * Math.PI / 180 - torsoPitch * .7 + (walking ? .22 + Math.sin(seconds * 5.2) * .045 : 0), 0, walking ? Math.sin(seconds * 2.6) * .025 : 0]
}
