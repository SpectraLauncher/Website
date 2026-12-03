import { Box3, Group, Vector3, type Object3D } from 'three'

export interface FollowerState { x: number, z: number, yaw: number, time: number | null, distance: number, speed: number }
export const followerState = (): FollowerState => ({ x: 0, z: 0, yaw: 0, time: null, distance: 0, speed: 0 })

export function stepFollower(state: FollowerState, target: { x: number, z: number, yaw: number }, seconds: number) {
  const gap = Math.hypot(target.x - state.x, target.z - state.z)
  if (state.time === null || seconds < state.time || gap > 128) {
    Object.assign(state, { x: target.x, z: target.z, yaw: target.yaw, time: seconds, speed: 0 })
    return
  }
  const dt = Math.min(.1, Math.max(0, seconds - state.time))
  state.time = seconds
  if (!dt) return
  const step = gap > .35 ? Math.min(gap - .25, gap * (1 - Math.exp(-5 * dt)), 32 * dt) : 0
  if (step > 0) {
    const dx = (target.x - state.x) / gap, dz = (target.z - state.z) / gap
    state.x += dx * step; state.z += dz * step
    const turn = Math.atan2(dx, dz) - state.yaw
    state.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-10 * dt))
    state.distance += step
  }
  state.speed = step / dt
}

/** The pet has a world-space parent, so walking, turning and crouching do not drag it with the player's bones. */
export function createPetFollower(player: Object3D, origin: readonly number[]) {
  if (!player.parent) throw new Error('The player must belong to a scene before adding a pet')
  const group = new Group(), anchor = new Group(), target = new Vector3(), forward = new Vector3(), bounds = new Box3(), state = followerState()
  const floor = player.getWorldPosition(new Vector3()).y
  anchor.position.set(-origin[0]!, origin[1]!, origin[2]!)
  group.add(anchor)
  player.parent.add(group)
  return {
    anchor, group, state,
    update(seconds: number) {
      player.updateWorldMatrix(true, false)
      target.set(-12, 0, -6).applyMatrix4(player.matrixWorld)
      player.getWorldDirection(forward)
      stepFollower(state, { x: target.x, z: target.z, yaw: Math.atan2(forward.x, forward.z) }, seconds)
      group.position.set(state.x, floor, state.z)
      group.rotation.y = state.yaw
    },
    ground() {
      bounds.setFromObject(group)
      if (!bounds.isEmpty()) group.position.y += floor - bounds.min.y
    },
    remove() { group.removeFromParent() },
  }
}
