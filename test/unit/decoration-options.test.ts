import { describe, expect, it } from 'vitest'
import { BUILTIN_DECORATIONS } from '../../shared/utils/decorations'
import { colorShift, decorationCapabilities, decorationLook, isConfigurable, readWardrobeSettings, resolveDecorationSettings, sameDecorationSettings, validateDecorationSettings, validateWardrobeSettings } from '../../shared/utils/decoration-options'

const item = (id: string) => BUILTIN_DECORATIONS.find(entry => entry.id === id)!
const custom = { id: 'abc', slot: 'back' as const }

describe('decoration options', () => {
  it('validates, resolves and compares per-decoration fitting heights', () => {
    const target = { id: 'uploaded-wings', slot: 'back' }
    expect(validateDecorationSettings(target, { height: 0 })).toEqual({})
    expect(validateDecorationSettings(target, { height: -2.25 })).toEqual({ height: -2.25 })
    expect(resolveDecorationSettings(target, { height: 4 }).height).toBe(4)
    expect(sameDecorationSettings({ height: 0 }, {})).toBe(true)
    expect(sameDecorationSettings({ height: 1 }, {})).toBe(false)
    for (const height of [NaN, Infinity, -4.25, 4.25, .1, '2', null]) expect(() => validateDecorationSettings(target, { height })).toThrow(/height/)
    expect(() => validateDecorationSettings(item('stardust_aura'), { height: 1 })).toThrow(/height/)
    expect(decorationLook(item('moth_wings'), { height: 2, variant: 'matte' })).toEqual({ glow: false })
  })
  it('declares only options each bundled model can render', () => {
    expect(decorationCapabilities(item('wisp')).sides).toEqual(['left', 'right'])
    expect(decorationCapabilities(item('wisp')).outline).toBe(false)
    expect(decorationCapabilities(item('moth_wings')).variants.map(v => v.id)).toEqual(['glowing', 'matte'])
    expect(decorationCapabilities(item('crystal_crown')).variants[1]!.hide).toEqual(['gem', 'ring'])
    expect(decorationCapabilities(item('stardust_trail')).colors.map(c => c.layer)).toEqual(['particles'])
    expect(decorationCapabilities(custom)).toMatchObject({ outline: true, variants: [], sides: [] })
    expect(isConfigurable({ id: 'p', slot: 'particles' })).toBe(false)
    for (const entry of BUILTIN_DECORATIONS) expect(isConfigurable(entry)).toBe(true)
  })

  it('tints Wisp from grayscale while preserving the saved glow color key', () => {
    expect(decorationCapabilities(item('wisp')).colors).toEqual([{ id: 'glow', label: 'Color', layer: 'tint', channel: 0, default: '#89dfe6' }])
    expect(validateDecorationSettings(item('wisp'), { colors: { glow: '#ff8800' }, side: 'right' })).toEqual({ colors: { glow: '#ff8800' }, side: 'right' })
    expect(decorationLook(item('wisp'), { colors: { glow: '#ff8800' } })).toEqual({ tints: ['#ff8800'] })
  })

  it('keeps only valid values that differ from the defaults', () => {
    expect(validateDecorationSettings(item('moth_wings'), { colors: { wings: '#8868A1', pattern: '#FF0000' }, variant: 'glowing', outline: false })).toEqual({ colors: { pattern: '#ff0000' } })
    expect(validateDecorationSettings(item('wisp'), { side: 'right' })).toEqual({ side: 'right' })
    expect(validateDecorationSettings(item('wisp'), { side: 'left' })).toEqual({})
    expect(validateDecorationSettings(item('fox_tail'), undefined)).toEqual({})
  })

  it.each([
    [item('moth_wings'), { colors: { wings: 'red' } }, /valid wings color/],
    [item('moth_wings'), { colors: { fur: '#ffffff' } }, /no fur color/],
    [item('moth_wings'), { variant: 'rainbow' }, /style/],
    [item('moth_wings'), { side: 'right' }, /side/],
    [item('wisp'), { outline: true }, /outline/],
    [item('wisp'), { glow: true }, /Unknown option/],
    [item('wisp'), [], /object/],
    [item('fox_tail'), { outline: 'yes' }, /outline/],
  ])('rejects options a decoration does not offer', (target, raw, message) => {
    expect(() => validateDecorationSettings(target, raw)).toThrow(message)
  })

  it('validates whole outfits and reads outdated saves leniently', () => {
    const items = BUILTIN_DECORATIONS
    expect(validateWardrobeSettings(items, ['wisp'], { wisp: { side: 'right' } })).toEqual({ wisp: { side: 'right' } })
    expect(validateWardrobeSettings(items, ['wisp'], { wisp: {} })).toEqual({})
    expect(() => validateWardrobeSettings(items, ['wisp'], { fox_tail: {} })).toThrow(/wear/)
    expect(() => validateWardrobeSettings(items, ['missing'], { missing: {} })).toThrow(/wear/)
    expect(readWardrobeSettings(items, ['wisp', 'fox_tail'], { wisp: { side: 'up' }, fox_tail: { outline: true }, moth_wings: { variant: 'matte' } })).toEqual({ fox_tail: { outline: true } })
    expect(readWardrobeSettings(items, ['wisp'], null)).toEqual({})
  })

  it('resolves defaults and compares saved values regardless of key order', () => {
    const wisp = resolveDecorationSettings(item('wisp'), { side: 'right' })
    expect(wisp).toMatchObject({ side: 'right', mirrored: true, colors: { glow: '#89dfe6' } })
    expect(resolveDecorationSettings(item('wisp'), {}).mirrored).toBe(false)
    expect(sameDecorationSettings({ colors: { a: '#000000', b: '#ffffff' } }, { colors: { b: '#ffffff', a: '#000000' } })).toBe(true)
    expect(sameDecorationSettings(undefined, {})).toBe(true)
    expect(sameDecorationSettings({ outline: true }, {})).toBe(false)
  })

  it('turns options into render instructions that need no declaration', () => {
    expect(decorationLook(item('crystal_crown'), {})).toEqual({})
    expect(decorationLook(item('crystal_crown'), { colors: { crystals: '#ff3355', outline: '#ffffff' }, variant: 'band', outline: true })).toEqual({ colors: [{ layer: 'glow', from: '#5fe1f3', to: '#ff3355' }], hide: ['gem', 'ring'], outline: '#ffffff' })
    expect(decorationLook(item('moth_wings'), { variant: 'matte', colors: { outline: '#ffffff' } })).toEqual({ glow: false })
    expect(decorationLook(item('wisp'), { side: 'right' })).toEqual({ mirror: true })
    expect(decorationLook(item('stardust_aura'), { colors: { stars: '#33ff66' } })).toEqual({ colors: [{ layer: 'particles', from: '#d24dff', to: '#33ff66' }] })
    expect(decorationLook(item('wisp'), { side: 'up' })).toEqual({})
  })

  it('moves a channel from its default to the chosen color and leaves the default unchanged', () => {
    expect(colorShift('#8868a1', '#8868A1')).toBeNull()
    const toGreen = colorShift('#8868a1', '#2f9e5a')!
    const [r, g, b] = toGreen([0x88 / 255, 0x68 / 255, 0xa1 / 255]).map(v => Math.round(v * 255))
    expect([r, g, b]).toEqual([0x2f, 0x9e, 0x5a])
    const toGrey = colorShift('#d27430', '#808080')!
    const grey = toGrey([1, 1, 1])
    expect(grey[0]).toBeCloseTo(grey[1]!)
    for (const value of toGreen([1, 0, 1])) expect(value).toBeGreaterThanOrEqual(0)
  })
})
