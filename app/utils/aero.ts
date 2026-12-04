export interface AeroFilterOption { id: string, label: string, count?: number, note?: string }

export interface AeroStar {
  left: number
  top: number
  opacity: number
  delay: number
  big: boolean
}

export function aeroStars(count: number, seed = 7): AeroStar[] {
  let state = seed >>> 0
  const next = () => (state = (state * 1664525 + 1013904223) >>> 0) / 4294967296
  return Array.from({ length: Math.max(0, Math.floor(count)) }, () => ({
    left: +(next() * 100).toFixed(2),
    top: +(next() * 100).toFixed(2),
    opacity: +(0.25 + next() * 0.7).toFixed(2),
    delay: +(-next() * 4).toFixed(2),
    big: next() > 0.85,
  }))
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

export function aeroTint(color: string | null | undefined, fallback = '#9b84ff') {
  return color && HEX.test(color) ? color : fallback
}

export function aeroRailState(scrollLeft: number, scrollWidth: number, clientWidth: number) {
  const max = scrollWidth - clientWidth - 2
  return { scrollable: max > 0, atStart: scrollLeft <= 2, atEnd: scrollLeft >= max }
}
