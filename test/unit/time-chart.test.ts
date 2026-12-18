import { describe, expect, it } from 'vitest'
import { hoveredIndex } from '../../app/utils/timeChart'

const view = { width: 720, height: 180, plotLeft: 44, plotWidth: 664 }

describe('time chart hover', () => {
  it('maps the mouse through the centred drawing, not the whole box', () => {
    const box = { left: 0, width: 1000, height: 176 }
    const scale = 176 / 180
    const side = (1000 - 720 * scale) / 2
    const at = (svgX: number) => side + svgX * scale
    const day = (i: number) => 44 + (i / 8) * 664

    expect(hoveredIndex(at(day(0)), box, view, 9)).toBe(0)
    expect(hoveredIndex(at(day(1)), box, view, 9)).toBe(1)
    expect(hoveredIndex(at(day(4) + 30), box, view, 9)).toBe(4)
    expect(hoveredIndex(at(day(8)), box, view, 9)).toBe(8)
    expect(hoveredIndex(5, box, view, 9)).toBe(0)
    expect(hoveredIndex(995, box, view, 9)).toBe(8)
  })

  it('matches the old reading when the box has the drawing’s own shape', () => {
    const box = { left: 10, width: 720, height: 180 }
    expect(hoveredIndex(10 + 44 + 664 / 2, box, view, 3)).toBe(1)
    expect(hoveredIndex(400, box, view, 1)).toBe(0)
  })
})
