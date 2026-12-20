import type { Decoration } from './decorations'
import { CAPE_UPLOAD_HASH } from './cape-design'

/**
 * `base` recolors texture pixels outside the emissive mask, `glow` recolors the
 * emissive mask and the texture pixels under it, `outline` is the ink hull,
 * `particles` tints the emitter and `tint` multiplies the white texels of one
 * `color_<n>` channel of an uploaded model.
 */
export type DecorationColorLayer = 'base' | 'glow' | 'outline' | 'particles' | 'tint'
export type DecorationSide = 'right' | 'left'

export interface DecorationColorChannel { id: string, label: string, layer: DecorationColorLayer, default: string, channel?: number }
export interface DecorationTintChannel { label: string, default: string }
export const MAX_TINT_CHANNELS = 4

/** Reads a creator's channels.json: up to four named channels with their default colors. */
export function parseDecorationChannels(raw: unknown): DecorationTintChannel[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_TINT_CHANNELS) throw new Error('channels.json must list 1–4 color channels')
  return raw.map((entry, index) => {
    const label = entry && typeof entry === 'object' && typeof entry.label === 'string' ? entry.label.trim() : ''
    const color = entry && typeof entry === 'object' && typeof entry.default === 'string' ? entry.default.toLowerCase() : ''
    if (!label || label.length > 32) throw new Error(`Channel ${index + 1} needs a label of up to 32 characters`)
    if (!/^#[0-9a-f]{6}$/.test(color)) throw new Error(`Channel ${index + 1} needs a default color like #ff8800`)
    return { label, default: color }
  })
}
export interface DecorationVariant { id: string, label: string, hide?: string[], glow?: false }

export function parseDecorationVariants(raw: unknown, bones?: Set<string>): DecorationVariant[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > 8) throw new Error('variants.json must list 1–8 styles')
  const ids = new Set<string>()
  return raw.map(entry => {
    if (!entry || typeof entry !== 'object' || Object.keys(entry).some(key => !['id', 'label', 'hide'].includes(key))) throw new Error('Invalid decoration style')
    const { id, label, hide = [] } = entry
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(id) || ids.has(id)) throw new Error('Style IDs must be unique lowercase names')
    if (typeof label !== 'string' || !label.trim() || label.trim().length > 32) throw new Error('A style needs a label of up to 32 characters')
    if (!Array.isArray(hide) || hide.length > 64 || new Set(hide).size !== hide.length || hide.some(name => typeof name !== 'string' || !name || name.length > 128 || (bones && !bones.has(name)))) throw new Error('A style refers to an invalid or missing bone')
    ids.add(id)
    return { id, label: label.trim(), ...(hide.length ? { hide: [...hide] } : {}) }
  })
}

export interface DecorationCapabilities {
  height?: boolean
  colors: DecorationColorChannel[]
  /** The first variant is the default. */
  variants: DecorationVariant[]
  outline: boolean
  /** The first side is where the model is authored; empty when it cannot move. */
  sides: DecorationSide[]
  /** The decoration's own clip played when it is presented. */
  entrance?: string
}

export interface DecorationSettings {
  cape?: string
  height?: number
  colors?: Record<string, string>
  variant?: string
  outline?: boolean
  side?: DecorationSide
}

export function decorationSideLabel(slot: string, side: DecorationSide) {
  return `${side === 'right' ? 'Right' : 'Left'} ${slot === 'arms' ? 'arm' : 'side'}`
}
export const DECORATION_HEIGHT = { min: -4, max: 4, step: .25 } as const

const OUTLINE: DecorationColorChannel = { id: 'outline', label: 'Outline', layer: 'outline', default: '#080a0c' }
const STARS: DecorationColorChannel = { id: 'stars', label: 'Stars', layer: 'particles', default: '#d24dff' }

/*
 * Options of the bundled decorations, keyed by builtinId. Defaults are the
 * average colors of the authored textures, so a default value leaves them as drawn.
 *   my_item: { colors: [{ id: 'fur', label: 'Fur', layer: 'base', default: '#d27430' }], variants: [], outline: true, sides: [], entrance: 'wave' },
 */
const BUILTIN_CAPABILITIES: Record<string, DecorationCapabilities> = {
  crystal_crown: {
    colors: [{ id: 'metal', label: 'Metal', layer: 'base', default: '#e8b446' }, { id: 'crystals', label: 'Crystals', layer: 'glow', default: '#5fe1f3' }, OUTLINE],
    variants: [{ id: 'crystals', label: 'With crystals' }, { id: 'band', label: 'Band only', hide: ['gem', 'ring'] }],
    outline: true, sides: [], entrance: 'flare',
  },
  moth_wings: {
    colors: [{ id: 'wings', label: 'Wings', layer: 'base', default: '#8868a1' }, { id: 'pattern', label: 'Pattern', layer: 'glow', default: '#f4cd7d' }, OUTLINE],
    variants: [{ id: 'glowing', label: 'Glowing pattern' }, { id: 'matte', label: 'Matte', glow: false }],
    outline: true, sides: [], entrance: 'hop',
  },
  fox_tail: {
    colors: [{ id: 'fur', label: 'Fur', layer: 'base', default: '#d27430' }, OUTLINE],
    variants: [], outline: true, sides: [], entrance: 'startle',
  },
  wisp: {
    colors: [{ id: 'glow', label: 'Color', layer: 'tint', channel: 0, default: '#89dfe6' }],
    variants: [], outline: false, sides: ['left', 'right'], entrance: 'spin',
  },
  stardust_aura: { colors: [STARS], variants: [], outline: false, sides: [] },
  stardust_trail: { colors: [STARS], variants: [], outline: false, sides: [] },
}

const MODEL_CAPABILITIES: DecorationCapabilities = { colors: [OUTLINE], variants: [], outline: true, sides: [] }
const FIXED: DecorationCapabilities = { colors: [], variants: [], outline: false, sides: [] }

type Identified = Pick<Decoration, 'id' | 'builtinId' | 'channels' | 'allowOutline' | 'variants' | 'side' | 'cape'> & { slot: string }

/** Slots whose uploaded models can be worn on either side of the player. */
export const SIDED_SLOTS = ['companion', 'arms']

export function decorationCapabilities(item: Identified): DecorationCapabilities {
  if (item.slot === 'cloak') return FIXED
  const builtin = BUILTIN_CAPABILITIES[item.builtinId || item.id]
  if (builtin && item.channels?.length) {
    const outline = item.allowOutline ?? builtin.outline
    const sides: DecorationSide[] = item.side && SIDED_SLOTS.includes(item.slot) ? [item.side, item.side === 'left' ? 'right' : 'left'] : builtin.sides
    const colors = item.channels.map((channel, index): DecorationColorChannel => ({ id: (item.builtinId || item.id) === 'wisp' && index === 0 ? 'glow' : `color_${index}`, label: channel.label, layer: 'tint', channel: index, default: channel.default }))
    return { ...builtin, height: item.slot !== 'particles', variants: item.variants ?? [], sides, outline, colors: [...colors, ...(outline ? [OUTLINE] : [])] }
  }
  if (builtin) return { ...builtin, height: item.slot !== 'particles' }
  if (item.slot === 'particles') return FIXED
  const outline = item.allowOutline !== false
  const sides: DecorationSide[] = item.side && SIDED_SLOTS.includes(item.slot) ? [item.side, item.side === 'left' ? 'right' : 'left'] : []
  const model = { ...MODEL_CAPABILITIES, variants: item.variants ?? [], height: true, outline, colors: outline ? [OUTLINE] : [], sides }
  if (!item.channels?.length) return model
  const tints = item.channels.map((channel, index): DecorationColorChannel => ({ id: `color_${index}`, label: channel.label, layer: 'tint', channel: index, default: channel.default }))
  return { ...model, colors: [...tints, ...(outline ? [OUTLINE] : [])] }
}

export function isConfigurable(item: Identified) {
  if (item.slot === 'cloak') return Boolean(item.cape?.custom || (item.cape?.presets.length ?? 0) > 1)
  const caps = decorationCapabilities(item)
  return caps.colors.length > 0 || caps.variants.length > 1 || caps.outline || caps.sides.length > 1 || caps.height === true
}

const HEX = /^#[0-9a-f]{6}$/

/** Checks saved options against what this decoration offers and keeps only values that differ from its defaults. */
export function validateDecorationSettings(item: Identified, raw: unknown): DecorationSettings {
  if (raw === undefined || raw === null) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Decoration options must be an object')
  const caps = decorationCapabilities(item)
  const input = raw as Record<string, unknown>
  const result: DecorationSettings = {}
  for (const key of Object.keys(input)) if (!['colors', 'variant', 'outline', 'side', 'height', 'cape'].includes(key)) throw new Error(`Unknown option: ${key}`)
  if (input.cape !== undefined) {
    if (item.slot !== 'cloak' || !item.cape || typeof input.cape !== 'string') throw new Error('This decoration has no cape design option')
    const index = item.cape.presets.findIndex(preset => preset.id === input.cape)
    if (index < 0 && !(item.cape.custom && CAPE_UPLOAD_HASH.test(input.cape))) throw new Error('Choose an available cape design')
    if (index !== 0) result.cape = input.cape
  }
  if (input.height !== undefined) {
    const height = input.height
    if (!caps.height || typeof height !== 'number' || !Number.isFinite(height) || height < DECORATION_HEIGHT.min || height > DECORATION_HEIGHT.max || !Number.isInteger(height / DECORATION_HEIGHT.step)) throw new Error('Choose a height from -4 to 4 pixels, in quarter-pixel steps')
    if (height !== 0) result.height = height
  }
  if (input.colors !== undefined) {
    if (!input.colors || typeof input.colors !== 'object' || Array.isArray(input.colors)) throw new Error('Colors must be an object')
    for (const [id, value] of Object.entries(input.colors)) {
      const channel = caps.colors.find(entry => entry.id === id)
      if (!channel) throw new Error(`This decoration has no ${id} color`)
      const color = typeof value === 'string' ? value.toLowerCase() : ''
      if (!HEX.test(color)) throw new Error(`Choose a valid ${channel.label.toLowerCase()} color`)
      if (color !== channel.default) (result.colors ??= {})[id] = color
    }
  }
  if (input.variant !== undefined) {
    const index = caps.variants.findIndex(entry => entry.id === input.variant)
    if (index < 0) throw new Error('This style is not available for this decoration')
    if (index > 0) result.variant = input.variant as string
  }
  if (input.outline !== undefined) {
    if (typeof input.outline !== 'boolean' || (input.outline && !caps.outline)) throw new Error('This decoration has no outline option')
    if (input.outline) result.outline = true
  }
  if (input.side !== undefined) {
    const index = caps.sides.indexOf(input.side as DecorationSide)
    if (index < 0) throw new Error('This decoration cannot be moved to that side')
    if (index > 0) result.side = input.side as DecorationSide
  }
  return result
}

/** Saved options that still apply to the decoration; anything outdated falls back to its default. */
export function readDecorationSettings(item: Identified, raw: unknown): DecorationSettings {
  try { return validateDecorationSettings(item, raw) }
  catch { return {} }
}

/** Options for an outfit, keyed by decoration id. Only worn decorations may carry options. */
export function validateWardrobeSettings(items: Identified[], wear: string[], raw: unknown): Record<string, DecorationSettings> {
  if (raw === undefined || raw === null) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Decoration options must be an object')
  const result: Record<string, DecorationSettings> = {}
  for (const [id, value] of Object.entries(raw)) {
    const item = wear.includes(id) ? items.find(entry => entry.id === id) : undefined
    if (!item) throw new Error('Options can only be saved for decorations you wear')
    const settings = validateDecorationSettings(item, value)
    if (Object.keys(settings).length) result[id] = settings
  }
  return result
}

/** Saved outfit options that still match what is worn and what each decoration offers. */
export function readWardrobeSettings(items: Identified[], wear: string[], raw: unknown): Record<string, DecorationSettings> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result: Record<string, DecorationSettings> = {}
  for (const id of wear) {
    const item = items.find(entry => entry.id === id)
    const settings = item ? readDecorationSettings(item, (raw as Record<string, unknown>)[id]) : {}
    if (Object.keys(settings).length) result[id] = settings
  }
  return result
}

export function resolveDecorationSettings(item: Identified, raw: unknown) {
  const caps = decorationCapabilities(item)
  const saved = readDecorationSettings(item, raw)
  return {
    caps,
    colors: Object.fromEntries(caps.colors.map(channel => [channel.id, saved.colors?.[channel.id] ?? channel.default])) as Record<string, string>,
    variant: caps.variants.find(entry => entry.id === saved.variant) ?? caps.variants[0],
    outline: saved.outline === true,
    side: saved.side ?? caps.sides[0],
    mirrored: Boolean(saved.side && caps.sides.length && saved.side !== caps.sides[0]),
    height: saved.height ?? 0,
  }
}

/**
 * How a renderer draws the chosen options, without knowing the decoration's
 * declaration: colors move `from` the authored average `to` the chosen one.
 */
export interface DecorationLook {
  colors?: { layer: Exclude<DecorationColorLayer, 'outline' | 'tint'>, from: string, to: string }[]
  /** Every channel's color, in channel order, when any differs from its default. */
  tints?: string[]
  hide?: string[]
  glow?: false
  outline?: string
  mirror?: true
}

export function decorationLook(item: Identified, raw: unknown): DecorationLook {
  const resolved = resolveDecorationSettings(item, raw)
  const look: DecorationLook = {}
  const colors = resolved.caps.colors
    .filter(channel => channel.layer !== 'outline' && channel.layer !== 'tint' && resolved.colors[channel.id] !== channel.default)
    .map(channel => ({ layer: channel.layer as Exclude<DecorationColorLayer, 'outline' | 'tint'>, from: channel.default, to: resolved.colors[channel.id]! }))
  if (colors.length) look.colors = colors
  const tints = resolved.caps.colors.filter(channel => channel.layer === 'tint')
  if (tints.some(channel => resolved.colors[channel.id] !== channel.default)) look.tints = tints.map(channel => resolved.colors[channel.id]!)
  if (resolved.variant?.hide?.length) look.hide = [...resolved.variant.hide]
  if (resolved.variant?.glow === false) look.glow = false
  if (resolved.outline) look.outline = resolved.colors.outline ?? '#080a0c'
  if (resolved.mirrored) look.mirror = true
  return look
}

export function sameDecorationSettings(a: DecorationSettings | undefined, b: DecorationSettings | undefined) {
  const key = (value: DecorationSettings | undefined) => JSON.stringify([Object.entries(value?.colors || {}).sort(), value?.variant ?? null, value?.outline ?? false, value?.side ?? null, value?.height ?? 0])
  return key(a) === key(b)
}

type Rgb = [number, number, number]
const hex = (value: string): Rgb => [1, 3, 5].map(i => Number.parseInt(value.slice(i, i + 2), 16) / 255) as Rgb

function toHsv([r, g, b]: Rgb): Rgb {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, max === 0 ? 0 : d / max, max]
}

function toRgb([h, s, v]: Rgb): Rgb {
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s)
  return ([[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]] as Rgb[])[((i % 6) + 6) % 6]!
}

/**
 * Returns a function that moves 0–1 RGB colors the way `from` moves to `to`:
 * hue is offset and saturation and brightness scaled, so shading and highlights
 * inside one channel survive the change.
 */
export function colorShift(from: string, to: string): ((rgb: Rgb) => Rgb) | null {
  if (from.toLowerCase() === to.toLowerCase()) return null
  const [fh, fs, fv] = toHsv(hex(from)), [th, ts, tv] = toHsv(hex(to))
  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  return (rgb) => {
    const [h, s, v] = toHsv(rgb)
    return toRgb([(h + th - fh + 1) % 1, clamp(fs > 0.02 ? s * ts / fs : ts), clamp(fv > 0.02 ? v * tv / fv : tv)])
  }
}
