import { describe, expect, it } from 'vitest'

const { sameName } = await import('../../server/utils/modrinth-match')

describe('ta sama nazwa na Modrinth', () => {
  it('nie patrzy na wielkosc liter, spacje ani znaki', () => {
    expect(sameName('Better Foliage!', 'better-foliage')).toBe(true)
    expect(sameName('Żółty Blok', 'żółty_blok')).toBe(true)
    expect(sameName('Better Foliage', 'Better Foliage 2')).toBe(false)
    expect(sameName('!!!', '???')).toBe(false)
  })
})
