/**
 * How a decoration is shown when it is put on. The camera move, the player's
 * reaction and the decoration's own clip are separate: the viewer drives the
 * first two from here and asks the worn decoration to play the third.
 *
 * Angles are degrees in the viewer's player space: the character faces +z and
 * its left hand is at +x. Camera azimuth 0 looks at the face, 180 at the back.
 */
export type ReactionJoint = 'head' | 'torso' | 'rightArm' | 'leftArm'
type Euler = [number, number, number]

export interface Reaction {
  duration: number
  rise: number
  fall: number
  pose: Partial<Record<ReactionJoint, Euler>>
}

export interface Presentation {
  azimuth: number
  elevation: number
  /** Multiplies the fitted camera distance. */
  zoom: number
  reaction: Reaction | null
}

export const CAMERA_DELAY = 0.1
export const CAMERA_DURATION = 1
/** How long an interrupted reaction takes to settle back to the idle pose. */
export const REACTION_RELEASE = 0.35

/*
 * One entry per decoration slot. `side` is 1 for the character's left, -1 for its right.
 *   slot: side => ({ azimuth, elevation, zoom, reaction: { duration, rise, fall, pose: { head: [x, y, z] } } }),
 */
const PRESENTATIONS: Record<string, (side?: 1 | -1) => Presentation> = {
  cape: () => ({ azimuth: 160, elevation: 8, zoom: 1, reaction: { duration: 2.8, rise: .6, fall: .8, pose: { head: [4, 55, 0], torso: [0, 10, 0] } } }),
  cloak: () => ({ azimuth: 160, elevation: 8, zoom: 1, reaction: { duration: 2.8, rise: .6, fall: .8, pose: { head: [4, 55, 0], torso: [0, 10, 0] } } }),
  pet: () => ({ azimuth: -22, elevation: 5, zoom: 1.1, reaction: { duration: 2.4, rise: .6, fall: .8, pose: { head: [18, -24, 0] } } }),
  aura: () => ({ azimuth: 20, elevation: 8, zoom: 1.12, reaction: { duration: 2.2, rise: .55, fall: .75, pose: { head: [-8, 0, 0], rightArm: [0, 0, -22], leftArm: [0, 0, 22] } } }),
  // Looks down at the arm wearing it, from that side.
  arms: (side = -1) => ({ azimuth: 30 * side, elevation: 8, zoom: 1, reaction: { duration: 2.4, rise: .6, fall: .8, pose: { head: [18, 22 * side, 0], [side > 0 ? 'leftArm' : 'rightArm']: [-36, 0, 18 * side] } } }),
  // Looks back over the left shoulder while the camera comes round behind.
  back: () => ({ azimuth: 150, elevation: 8, zoom: 1, reaction: { duration: 3.2, rise: 0.8, fall: 1, pose: { head: [6, 68, 0], torso: [0, 14, 0] } } }),
  // Glances down at the tail from a lower rear angle.
  tail: () => ({ azimuth: 145, elevation: 2, zoom: 1, reaction: { duration: 2.8, rise: 0.7, fall: 0.9, pose: { head: [24, 58, 0], torso: [0, 16, 0] } } }),
  // Straightens the crown from a raised three-quarter view.
  head: () => ({ azimuth: 28, elevation: 20, zoom: 0.92, reaction: { duration: 1.9, rise: 0.45, fall: 0.6, pose: { head: [-6, 0, -8], rightArm: [-150, 0, 18] } } }),
  // Looks up at the companion on whichever shoulder it sits.
  companion: (side = 1) => ({ azimuth: 38 * side, elevation: 10, zoom: 1, reaction: { duration: 2.6, rise: 0.6, fall: 0.8, pose: { head: [-16, 42 * side, 0] } } }),
  // Opens the arms to the effect from a slightly wider front view.
  particles: () => ({ azimuth: 0, elevation: 6, zoom: 1.12, reaction: { duration: 2.2, rise: 0.55, fall: 0.75, pose: { head: [-10, 0, 0], rightArm: [0, 0, -32], leftArm: [0, 0, 32] } } }),
}

/** `side` is where it is worn; each slot has its own default when it has no side. */
export function presentationFor(slot: string, side?: 1 | -1): Presentation | null {
  return PRESENTATIONS[slot]?.(side) ?? null
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/** 0–1 strength of a reaction `elapsed` seconds in, released from `cut` when the user interrupted it. */
export function reactionWeight(reaction: Reaction, elapsed: number, cut: number | null = null) {
  if (elapsed < 0 || elapsed >= reaction.duration) return 0
  let weight = smooth(clamp01(elapsed / reaction.rise)) * smooth(clamp01((reaction.duration - elapsed) / reaction.fall))
  if (cut !== null && elapsed >= cut) {
    const atCut = smooth(clamp01(cut / reaction.rise)) * smooth(clamp01((reaction.duration - cut) / reaction.fall))
    weight = Math.min(weight, atCut * (1 - smooth(clamp01((elapsed - cut) / REACTION_RELEASE))))
  }
  return weight
}

/** 0–1 eased progress of the camera move `elapsed` seconds after it was asked for. */
export function cameraProgress(elapsed: number) {
  const t = clamp01((elapsed - CAMERA_DELAY) / CAMERA_DURATION)
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

/** The signed shortest turn from one angle to another, in radians. */
export function shortestTurn(from: number, to: number) {
  const turn = (to - from) % (Math.PI * 2)
  return turn > Math.PI ? turn - Math.PI * 2 : turn < -Math.PI ? turn + Math.PI * 2 : turn
}

export function framingDistance(points: Euler[], direction: Euler, fovDegrees: number, aspect: number) {
  const halfV = Math.tan(fovDegrees * Math.PI / 360)
  const halfH = halfV * aspect
  const [dx, dy, dz] = direction
  const across = Math.hypot(dx, dz) || 1
  const right: Euler = [dz / across, 0, -dx / across]
  const up: Euler = [dy * right[2] - dz * right[1], dz * right[0] - dx * right[2], dx * right[1] - dy * right[0]]
  const dot = (a: Euler, b: Euler) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  return Math.max(0, ...points.map(point => dot(point, direction) + Math.max(Math.abs(dot(point, right)) / halfH, Math.abs(dot(point, up)) / halfV))) * 1.06
}

export function fitDistance(size: { x: number, y: number, z: number }, fovDegrees: number, aspect: number, minimum = 0, lift = 0) {
  const halfV = Math.tan(fovDegrees * Math.PI / 360)
  const halfH = halfV * aspect
  const reach = Math.hypot(size.x, size.z) / 2
  const vertical = size.y * (0.5 + lift) / halfV + reach
  const horizontal = reach / halfH + reach
  return Math.max(minimum, vertical, horizontal) * 1.06
}
