import { describe, expect, it } from 'vitest'
import { PARTS, boxFaces } from '../../app/utils/mc/skin'
import { poseById } from '../../app/utils/mc/skinPose'
import { emptySkinTexture, renderSkin, type RenderFace, type SkinRenderResult, type Texture } from '../../app/utils/mc/skinRender'

function pixel(frame: SkinRenderResult) {
  const offset = (Math.floor(frame.height / 2) * frame.width + Math.floor(frame.width / 2)) * 4
  return Array.from(frame.data.slice(offset, offset + 4))
}
function skin(overlayAlpha: number) {
  const image = emptySkinTexture()
  for (const part of PARTS) for (const outer of [false, true]) {
    const origin = outer ? part.overlayUv : part.uv
    if (!origin) continue
    for (const face of boxFaces(origin[0], origin[1], ...part.size)) {
      for (let y = face.y; y < face.y + face.h; y++) for (let x = face.x; x < face.x + face.w; x++) image.data.set(outer ? [0, 0, 255, overlayAlpha] : [255, 0, 0, 255], (y * 64 + x) * 4)
    }
  }
  return image
}
const render = (texture: Texture, faces: RenderFace[] = []) => renderSkin({ skin: texture, pose: poseById('front')!, crop: 'head', model: 'classic', size: 64, faces })
function face(z: number, rgba: [number, number, number, number]): RenderFace {
  return { corners: [[-4, 32, z], [4, 32, z], [-4, 24, z], [4, 24, z]], uvs: [[.5, .5], [.5, .5], [.5, .5], [.5, .5]], texture: { width: 1, height: 1, data: new Uint8ClampedArray(rgba) }, unlit: true }
}

describe('skin layer alpha compositing', () => {
  it('keeps the opaque base visible underneath a half-transparent overlay', () => {
    const [r, g, b, a] = pixel(render(skin(128)))
    expect(r).toBeGreaterThan(110)
    expect(r).toBeLessThan(118)
    expect(g).toBe(0)
    expect(b).toBeGreaterThan(110)
    expect(b).toBeLessThan(118)
    expect(a).toBe(255)
  })
  it('leaves transparent holes clear and opaque overlay texels solid', () => {
    expect(pixel(render(skin(0)))).toEqual([230, 0, 0, 255])
    expect(pixel(render(skin(255)))).toEqual([0, 0, 230, 255])
  })
  it('sorts translucent surfaces per pixel independently of submission order', () => {
    const red = face(1, [255, 0, 0, 128]), blue = face(2, [0, 0, 255, 128])
    const a = render(emptySkinTexture(), [blue, red]), b = render(emptySkinTexture(), [red, blue])
    expect(pixel(a)).toEqual([85, 0, 170, 192])
    expect(a.data).toEqual(b.data)
  })
  it('does not blend a translucent layer behind a later opaque surface', () => {
    const image = render(emptySkinTexture(), [face(1, [0, 0, 255, 128]), face(2, [255, 0, 0, 255])])
    expect(pixel(image)).toEqual([255, 0, 0, 255])
  })
  it('keeps distinct translucent quads even when their depths coincide', () => {
    const image = render(emptySkinTexture(), [face(1, [255, 0, 0, 128]), face(1, [0, 0, 255, 128])])
    expect(pixel(image)).toEqual([85, 0, 170, 192])
  })
  it('blends each diagonal quad edge only once', () => {
    const image = render(emptySkinTexture(), [face(1, [0, 0, 255, 128])])
    const painted = Array.from({ length: image.width * image.height }, (_, index) => image.data[index * 4 + 3]!).filter(alpha => alpha > 0)
    expect(painted.length).toBeGreaterThan(100)
    expect(new Set(painted)).toEqual(new Set([128]))
  })
})
