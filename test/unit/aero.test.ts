import { describe, expect, it } from 'vitest'
import { aeroRailState, aeroStars, aeroTint } from '../../app/utils/aero'

describe('aeroStars', () => {
  it('is deterministic for a seed, so server and client render the same sky', () => {
    expect(aeroStars(20, 9)).toEqual(aeroStars(20, 9))
    expect(aeroStars(20, 9)).not.toEqual(aeroStars(20, 10))
  })

  it('keeps every star inside the sky with a visible opacity', () => {
    for (const star of aeroStars(200, 3)) {
      expect(star.left).toBeGreaterThanOrEqual(0)
      expect(star.left).toBeLessThan(100)
      expect(star.top).toBeGreaterThanOrEqual(0)
      expect(star.top).toBeLessThan(100)
      expect(star.opacity).toBeGreaterThanOrEqual(0.25)
      expect(star.opacity).toBeLessThanOrEqual(0.95)
      expect(star.delay).toBeLessThanOrEqual(0)
    }
  })

  it('returns no stars for zero, negative or fractional counts below one', () => {
    expect(aeroStars(0)).toEqual([])
    expect(aeroStars(-4)).toEqual([])
    expect(aeroStars(0.6)).toEqual([])
    expect(aeroStars(3.9)).toHaveLength(3)
  })
})

describe('aeroTint', () => {
  it('accepts short and long hex colours', () => {
    expect(aeroTint('#ba9553')).toBe('#ba9553')
    expect(aeroTint('#FFF')).toBe('#FFF')
  })

  it('falls back for anything that is not a hex colour, so it is safe inside a style attribute', () => {
    expect(aeroTint(undefined)).toBe('#9b84ff')
    expect(aeroTint('')).toBe('#9b84ff')
    expect(aeroTint('red; background:url(x)')).toBe('#9b84ff')
    expect(aeroTint('#12345', '#000000')).toBe('#000000')
  })
})

describe('aeroRailState', () => {
  it('hides the controls when everything fits', () => {
    expect(aeroRailState(0, 800, 800).scrollable).toBe(false)
  })

  it('disables back at the start and forward at the end', () => {
    expect(aeroRailState(0, 2000, 800)).toEqual({ scrollable: true, atStart: true, atEnd: false })
    expect(aeroRailState(600, 2000, 800)).toEqual({ scrollable: true, atStart: false, atEnd: false })
    expect(aeroRailState(1200, 2000, 800)).toEqual({ scrollable: true, atStart: false, atEnd: true })
  })
})
