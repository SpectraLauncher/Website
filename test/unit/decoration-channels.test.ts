import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { bakeTints, channelMap, channelOf, parseGeometry, UNTINTED } from '../../app/lib/decorations/bedrock'
import { decorationCapabilities, decorationLook, parseDecorationChannels, validateDecorationSettings } from '../../shared/utils/decoration-options'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'

const plane = (name: string, parent: string | undefined, u: number) => ({ name, ...(parent ? { parent } : {}), pivot: [0, 24, 0], cubes: [{ origin: [-2, 20, 2], size: [4, 4, 0], uv: { south: { uv: [u, 0], uv_size: [4, 4] } } }] })
const geometry = (bones: object[]) => ({ format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.test', texture_width: 16, texture_height: 16 }, bones }] })
const png = async () => (await sharp({ create: { width: 16, height: 16, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }).png().toBuffer()).toString('base64')

describe('color channels', () => {
  it('removes outline controls and rejects outfit options when the creator disables them', () => {
    const item = { id: 'flat-wings', slot: 'back', allowOutline: false, channels: [{ label: 'Petals', default: '#ffffff' }] }
    expect(decorationCapabilities(item).outline).toBe(false)
    expect(decorationCapabilities(item).colors.map(channel => channel.id)).toEqual(['color_0'])
    expect(() => validateDecorationSettings(item, { outline: true })).toThrow(/outline/)
    expect(() => validateDecorationSettings(item, { colors: { outline: '#ffffff' } })).toThrow(/outline/)
    expect(validateDecorationSettings(item, { colors: { color_0: '#ff00ff' } })).toEqual({ colors: { color_0: '#ff00ff' } })
  })

  it('always locks outlines off for flat models, including an explicit request to enable them', async () => {
    const file = { format: 1, slot: 'back', files: { 'geometry.json': geometry([plane('body', undefined, 0)]), 'texture.png': await png() } }
    const parsed = await validateDecorationBundle({ ...file, allowOutline: true })
    expect(parsed.bundle.allowOutline).toBe(false)
    expect((await validateDecorationBundle(JSON.parse(parsed.content.toString()))).sha512).toBe(parsed.sha512)
    await expect(validateDecorationBundle({ ...file, allowOutline: 'yes' })).rejects.toMatchObject({ statusCode: 400 })
  })
  it('names channels by the nearest color_<n> bone', () => {
    expect([channelOf('color_0'), channelOf('color_2_left_wing'), channelOf('color_10'), channelOf('colour_0'), channelOf('wing')]).toEqual([0, 2, null, null, null])
    const bones = parseGeometry(geometry([plane('body', undefined, 0), plane('color_1_wing', 'body', 4), plane('feather', 'color_1_wing', 8), plane('color_0_tip', 'feather', 12)]))
    expect(bones.map(bone => bone.channel)).toEqual([null, 1, 1, 0])
  })

  it('maps texels to their channel and bakes white into the exact chosen color', () => {
    const bones = parseGeometry(geometry([plane('body', undefined, 0), plane('color_0', 'body', 4)]))
    const { map, shared } = channelMap(bones, 16, 16)
    expect(shared).toBe(0)
    expect(map[0]).toBe(UNTINTED)
    expect(map[4]).toBe(0)
    expect(map[15 * 16]).toBe(-1)
    const data = new Uint8ClampedArray(16 * 16 * 4).fill(255)
    data.set([128, 128, 128, 255], 5 * 4)
    bakeTints(data, map, ['#ff3040'])
    expect([...data.subarray(4 * 4, 4 * 4 + 4)]).toEqual([255, 48, 64, 255])
    expect([...data.subarray(5 * 4, 5 * 4 + 4)]).toEqual([128, 24, 32, 255])
    expect([...data.subarray(0, 4)]).toEqual([255, 255, 255, 255])
  })

  it('reports texels shared between a channel and another part', () => {
    const bones = parseGeometry(geometry([plane('body', undefined, 0), plane('color_0', 'body', 2)]))
    expect(channelMap(bones, 16, 16).shared).toBeGreaterThan(0)
  })

  it('reads channels.json strictly', () => {
    expect(parseDecorationChannels([{ label: ' Petals ', default: '#F7A8C4' }])).toEqual([{ label: 'Petals', default: '#f7a8c4' }])
    for (const bad of [[], {}, [{ label: '', default: '#ffffff' }], [{ label: 'A', default: 'pink' }], Array(5).fill({ label: 'A', default: '#ffffff' })]) expect(() => parseDecorationChannels(bad)).toThrow()
  })

  it('offers every channel as a color and sends all channel colors to renderers when one changes', () => {
    const item = { id: 'upload', slot: 'back', channels: [{ label: 'Petals', default: '#f7a8c4' }, { label: 'Sparkles', default: '#fff6a8' }] }
    const caps = decorationCapabilities(item)
    expect(caps.colors.map(color => [color.id, color.layer, color.channel])).toEqual([['color_0', 'tint', 0], ['color_1', 'tint', 1], ['outline', 'outline', undefined]])
    expect(validateDecorationSettings(item, { colors: { color_1: '#00FF00' } })).toEqual({ colors: { color_1: '#00ff00' } })
    expect(decorationLook(item, {})).toEqual({})
    expect(decorationLook(item, { colors: { color_1: '#00ff00' } })).toEqual({ tints: ['#f7a8c4', '#00ff00'] })
  })

  it('validates channel bundles before publishing', async () => {
    const files = (bones: object[], channels?: unknown) => ({ 'geometry.json': geometry(bones), ...(channels === undefined ? {} : { 'channels.json': channels }) })
    const bundle = async (extra: Record<string, unknown>) => validateDecorationBundle({ format: 1, slot: 'back', files: { ...extra, 'texture.png': await png() } })
    await expect(bundle(files([plane('body', undefined, 0), plane('color_0', 'body', 4)], [{ label: 'Wings', default: '#ffffff' }]))).resolves.toHaveProperty('sha512')
    await expect(bundle(files([plane('body', undefined, 0), plane('color_0', 'body', 4)]))).rejects.toMatchObject({ statusMessage: expect.stringMatching(/channels\.json/) })
    await expect(bundle(files([plane('body', undefined, 0), plane('color_1', 'body', 4)], [{ label: 'Wings', default: '#ffffff' }]))).rejects.toMatchObject({ statusMessage: expect.stringMatching(/color_1/) })
    await expect(bundle(files([plane('body', undefined, 0), plane('color_0', 'body', 2)], [{ label: 'Wings', default: '#ffffff' }]))).rejects.toMatchObject({ statusMessage: expect.stringMatching(/shares texture pixels/) })
    await expect(validateDecorationBundle({ format: 1, slot: 'particles', files: { 'channels.json': [{ label: 'A', default: '#ffffff' }] } })).rejects.toBeTruthy()
  })

  it('ships channel examples whose layers stay separate', () => {
    for (const id of ['blossom_wings', 'fairy_wings']) {
      const root = `creator-examples/blockbench/${id}/export/`
      const channels = parseDecorationChannels(JSON.parse(readFileSync(root + 'channels.json', 'utf8')))
      const bones = parseGeometry(JSON.parse(readFileSync(root + 'geometry.json', 'utf8')))
      expect(Math.max(...bones.map(bone => bone.channel ?? -1))).toBe(channels.length - 1)
      expect(channelMap(bones, 128, 128).shared).toBe(0)
    }
  })
})
