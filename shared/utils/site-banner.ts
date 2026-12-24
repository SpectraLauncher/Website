/** The bar above every page. The owner edits it in the panel's settings. */
export interface BannerSettings {
  enabled: boolean
  /** Background, as #rrggbb. */
  color: string
  text: string
  /** Shown on the Polish site; the English text stands in while it is empty. */
  textPl: string
}

/** Two lines on a phone. */
export const BANNER_TEXT_MAX = 100

/** Shown until somebody saves a banner in the panel. */
export const DEFAULT_BANNER: BannerSettings = {
  enabled: true,
  color: '#b3202c',
  text: 'Christmas sale: 50% off with code CHRISTMAS',
  textPl: 'Świąteczna promocja: 50% taniej z kodem CHRISTMAS',
}

/** A banner as sent or stored, or null when it cannot be shown. */
export function parseBanner(raw: unknown): BannerSettings | null {
  const value = (raw ?? {}) as Record<string, unknown>
  const text = typeof value.text === 'string' ? value.text.trim() : ''
  const textPl = typeof value.textPl === 'string' ? value.textPl.trim() : ''

  if (typeof value.enabled !== 'boolean') return null
  if (typeof value.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.color)) return null
  if (text.length > BANNER_TEXT_MAX || textPl.length > BANNER_TEXT_MAX) return null
  if (value.enabled && !text) return null

  return { enabled: value.enabled, color: value.color.toLowerCase(), text, textPl }
}

/** Whether white text reads better than black on a #rrggbb background, by WCAG contrast. */
export function whiteReadsOn(color: string): boolean {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(color.slice(at, at + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b

  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05
}
