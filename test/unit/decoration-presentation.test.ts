import { describe, expect, it } from 'vitest'
import { CAMERA_DELAY, CAMERA_DURATION, REACTION_RELEASE, cameraProgress, presentationFor, reactionWeight, shortestTurn } from '../../app/lib/decorations/presentation'

describe('decoration presentation', () => {
  it('chooses a camera and reaction per slot and side', () => {
    expect(presentationFor('back')!.azimuth).toBeGreaterThan(90)
    expect(presentationFor('tail')!.azimuth).toBeGreaterThan(90)
    expect(Math.abs(presentationFor('head')!.azimuth)).toBeLessThan(90)
    expect(presentationFor('companion', 1)!.azimuth).toBe(-presentationFor('companion', -1)!.azimuth)
    expect(presentationFor('companion', -1)!.reaction!.pose.head![1]).toBeLessThan(0)
    expect(presentationFor('animations')).toBeNull()
    expect(presentationFor('aura')!.zoom).toBeGreaterThan(1)
  })

  it('waits briefly, then eases the camera there in a second', () => {
    expect(cameraProgress(0)).toBe(0)
    expect(cameraProgress(CAMERA_DELAY)).toBe(0)
    expect(cameraProgress(CAMERA_DELAY + CAMERA_DURATION / 2)).toBeCloseTo(0.5)
    expect(cameraProgress(CAMERA_DELAY + CAMERA_DURATION)).toBe(1)
    expect(cameraProgress(5)).toBe(1)
  })

  it('rises, holds and returns the player to idle', () => {
    const reaction = presentationFor('back')!.reaction!
    expect(reactionWeight(reaction, -0.1)).toBe(0)
    expect(reactionWeight(reaction, 0)).toBe(0)
    expect(reactionWeight(reaction, reaction.duration / 2)).toBe(1)
    expect(reactionWeight(reaction, reaction.duration)).toBe(0)
    let last = 2
    for (let t = reaction.duration - reaction.fall; t < reaction.duration; t += 0.05) {
      const weight = reactionWeight(reaction, t)
      expect(weight).toBeLessThanOrEqual(last)
      last = weight
    }
  })

  it('settles quickly from wherever the user interrupted it', () => {
    const reaction = presentationFor('back')!.reaction!
    const cut = 1.5
    expect(reactionWeight(reaction, cut, cut)).toBe(1)
    expect(reactionWeight(reaction, cut + REACTION_RELEASE / 2, cut)).toBeCloseTo(0.5)
    expect(reactionWeight(reaction, cut + REACTION_RELEASE, cut)).toBe(0)
    expect(reactionWeight(reaction, 0.3, cut)).toBe(reactionWeight(reaction, 0.3))
  })

  it('turns the camera the short way round', () => {
    expect(shortestTurn(0, Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2)
    expect(shortestTurn(Math.PI * 1.9, Math.PI * 0.1)).toBeCloseTo(Math.PI * 0.2)
    expect(shortestTurn(1, 1)).toBe(0)
  })
})
