import { describe, expect, it } from 'vitest'
import { CAMERA_DELAY, CAMERA_DURATION, REACTION_RELEASE, cameraProgress, fitDistance, framingDistance, presentationFor, reactionWeight, shortestTurn } from '../../app/lib/decorations/presentation'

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

  it('keeps every corner of a turning character inside the frame', () => {
    const halfV = Math.tan(45 * Math.PI / 360)
    for (const [size, aspect] of [[{ x: 16, y: 37, z: 8 }, 1], [{ x: 44, y: 34, z: 14 }, 1.4], [{ x: 16, y: 32, z: 8 }, 0.6]] as const) {
      const distance = fitDistance(size, 45, aspect, 0, 0.04)
      const center = size.y * 0.04
      for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 24) {
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
          const x = sx * size.x / 2, z = sz * size.z / 2
          const rx = x * Math.cos(yaw) - z * Math.sin(yaw), rz = x * Math.sin(yaw) + z * Math.cos(yaw)
          const depth = distance - rz
          expect(Math.abs(sy * size.y / 2 + center) / depth).toBeLessThanOrEqual(halfV)
          expect(Math.abs(rx) / depth).toBeLessThanOrEqual(halfV * aspect)
        }
      }
    }
    expect(fitDistance({ x: 1, y: 1, z: 1 }, 45, 1, 60)).toBeGreaterThanOrEqual(60)
  })

  it('keeps a tall hat in frame when the head presentation moves the camera in and up', () => {
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? 8 : -8, i & 2 ? 28 : -20, i & 4 ? 6 : -6] as [number, number, number])
    const plan = presentationFor('head')!
    const phi = (90 - plan.elevation) * Math.PI / 180, theta = plan.azimuth * Math.PI / 180
    const direction: [number, number, number] = [Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta)]
    const fov = 45, aspect = 589 / 520
    const inFrame = (radius: number) => {
      const halfV = Math.tan(fov * Math.PI / 360), halfH = halfV * aspect
      const across = Math.hypot(direction[0], direction[2])
      const right = [direction[2] / across, 0, -direction[0] / across]
      const up = [direction[1] * right[2]! - direction[2] * right[1]!, direction[2] * right[0]! - direction[0] * right[2]!, direction[0] * right[1]! - direction[1] * right[0]!]
      const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
      return corners.every((point) => {
        const depth = radius - dot(point, direction)
        return Math.abs(dot(point, right)) <= depth * halfH && Math.abs(dot(point, up)) <= depth * halfV
      })
    }
    const distance = framingDistance(corners, direction, fov, aspect)
    expect(inFrame(distance)).toBe(true)
    expect(inFrame(distance * 0.9)).toBe(false)
    expect(inFrame(fitDistance({ x: 16, y: 48, z: 12 }, fov, aspect) * plan.zoom)).toBe(false)
  })
})
