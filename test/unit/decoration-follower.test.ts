import { describe, expect, it } from 'vitest'
import { Box3, BoxGeometry, Group, Mesh, Scene, Vector3 } from 'three'
import { createPetFollower, followerState, stepFollower } from '../../app/lib/decorations/follower'
import { capeAngles, isMinecraftCapeUrl, previewCapeTexture } from '../../app/lib/decorations/cape'
import { channelMap, parseAnimation, parseGeometry, poseBone } from '../../app/lib/decorations/bedrock'
import { readFileSync } from 'node:fs'
import { catalogPose, decorationRenderFaces, renderCatalogDecoration } from '../../app/lib/decorations/catalogRender'
import sharp from 'sharp'

describe('ground companions and cape overlays', () => {
  it('renders the reference Blub texture visibly without a player hiding missing cosmetic pixels', async () => {
    const folder = 'creator-examples/blockbench/head_blub/export/'
    const { data } = await sharp(readFileSync(folder + 'texture.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const geometry = JSON.parse(readFileSync(folder + 'geometry.json', 'utf8'))
    const animations = JSON.parse(readFileSync(folder + 'animations.json', 'utf8'))
    const files = { 'geometry.json': geometry, 'animations.json': animations, 'channels.json': JSON.parse(readFileSync(folder + 'channels.json', 'utf8')) }
    const tex = { width: 128, height: 128, data: new Uint8ClampedArray(data) }
    const result = renderCatalogDecoration({ width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4) }, { slot: 'head', files, textures: { 'texture.png': tex } }, 256)
    expect(result.data.filter((value, index) => index % 4 === 3 && value > 70).length).toBeGreaterThan(300)
  })
  it('keeps Blub eyes on the body texture without overlapping face planes', () => {
    for (const id of ['shoulder_blub', 'head_blub', 'tiny_head_blub', 'walking_blub']) {
      const bones = JSON.parse(readFileSync(`creator-examples/blockbench/${id}/export/geometry.json`, 'utf8'))['minecraft:geometry'][0].bones
      expect(bones.some((bone: any) => /eye|mouth|color_1/.test(bone.name))).toBe(false)
      const folder = `creator-examples/blockbench/${id}/export/`
      const faces = decorationRenderFaces({ slot: id === 'walking_blub' ? 'pet' : id === 'shoulder_blub' ? 'companion' : 'head', files: { 'geometry.json': JSON.parse(readFileSync(folder + 'geometry.json', 'utf8')), 'animations.json': JSON.parse(readFileSync(folder + 'animations.json', 'utf8')) }, textures: { 'texture.png': { width: 128, height: 128, data: new Uint8ClampedArray(128 * 128 * 4).fill(255) } } }, catalogPose('head'))
      expect(faces.flatMap(face => face.corners.flat()).every(Number.isFinite), id).toBe(true)
      expect(Math.max(...faces.flatMap(face => face.corners.map(point => point[1]))), id).toBeGreaterThan(id === 'walking_blub' ? 12 : id === 'head_blub' ? 40 : id === 'tiny_head_blub' ? 35 : 27)
      const body = bones.find((bone: any) => bone.name === 'blub_body').cubes[0]
      expect(body.size).toEqual([10, 7, 10])
      expect(body.uv.north).toEqual({ uv: [10, 10], uv_size: [10, 7] })
    }
  })
  it('catches up smoothly, stops and snaps after teleporting', () => {
    const state = followerState()
    stepFollower(state, { x: 0, z: 0, yaw: 0 }, 0)
    stepFollower(state, { x: 10, z: 0, yaw: 0 }, .1)
    expect(state.x).toBeGreaterThan(0)
    expect(state.x).toBeLessThan(10)
    expect(state.speed).toBeLessThanOrEqual(32)
    for (let frame = 2; frame <= 180; frame++) stepFollower(state, { x: 10, z: 0, yaw: 0 }, frame / 10)
    expect(state.x).toBeCloseTo(10, 0)
    expect(state.speed).toBe(0)
    stepFollower(state, { x: 500, z: 500, yaw: 1 }, 19)
    expect([state.x, state.z, state.speed]).toEqual([500, 500, 0])
  })
  it('follows consistently at different frame rates and resets its clock', () => {
    const run = (fps: number) => {
      const state = followerState()
      stepFollower(state, { x: 0, z: 0, yaw: 0 }, 0)
      for (let frame = 1; frame <= fps; frame++) stepFollower(state, { x: 4, z: 6, yaw: 0 }, frame / fps)
      return state
    }
    expect(run(30).x).toBeCloseTo(run(120).x, 1)
    const state = run(60)
    stepFollower(state, { x: 1, z: 2, yaw: 0 }, 0)
    expect([state.x, state.z, state.speed]).toEqual([1, 2, 0])
  })
  it('keeps the pet on the ground outside the player hierarchy and removes its world rig', () => {
    const scene = new Scene(), player = new Group()
    scene.add(player)
    const pet = createPetFollower(player, [-12, 24, 5])
    pet.update(0)
    expect(pet.group.parent).toBe(scene)
    expect(player.children).not.toContain(pet.group)
    const old = pet.group.position.clone()
    player.position.set(6, -2, 0)
    pet.update(.1)
    expect(pet.group.position.y).toBe(0)
    expect(pet.group.position.x).toBeGreaterThan(old.x)
    expect(pet.group.position.x).toBeLessThan(old.x + 6)
    expect(pet.anchor.position).toEqual(new Vector3(12, 24, 5))
    const geometry = new BoxGeometry(2, 2, 2), mesh = new Mesh(geometry)
    mesh.position.y = -4
    pet.group.add(mesh)
    pet.ground()
    expect(new Box3().setFromObject(pet.group).min.y).toBeCloseTo(0)
    geometry.dispose()
    pet.remove()
    expect(scene.children).toEqual([player])
  })
  it('binds the fire to the cape and shows exactly one complete flame frame at a time', () => {
    const folder = 'creator-examples/blockbench/fire_cloak_overlay/export/'
    const bones = parseGeometry(JSON.parse(readFileSync(folder + 'geometry.json', 'utf8')))
    expect(bones[0]!.part).toBe('cape')
    const clip = parseAnimation(JSON.parse(readFileSync(folder + 'animations.json', 'utf8')), 'idle')!
    for (let tick = 0; tick < 160; tick++) {
      const visible = bones.filter(bone => bone.name.startsWith('color_') && poseBone(clip, bone.name, tick / 160)!.scale.some(value => value > 0))
      expect(visible).toHaveLength(2)
      expect(visible[0]!.name.split('_').at(-1)).toBe(visible[1]!.name.split('_').at(-1))
      for (const bone of visible) expect(poseBone(clip, bone.name, tick / 160)!.scale).toEqual([1, 1, 1])
    }
  })
  it('uses an opaque neutral preview cape and follows walking and torso motion', () => {
    expect(isMinecraftCapeUrl('https://textures.minecraft.net/texture/' + 'a'.repeat(64))).toBe(true)
    for (const url of ['https://example.test/cape.png', 'javascript:alert(1)', null]) expect(isMinecraftCapeUrl(url)).toBe(false)
    const cape = previewCapeTexture()
    expect(cape.width).toBe(64)
    expect(cape.height).toBe(32)
    for (let at = 3; at < cape.data.length; at += 4) expect(cape.data[at]).toBe(255)
    expect(capeAngles(0, false)[0]).toBeCloseTo(9 * Math.PI / 180)
    expect(capeAngles(1, true)[0]).toBeGreaterThan(capeAngles(1, false)[0])
    expect(capeAngles(1, false, .4)[0]).toBeLessThan(capeAngles(1, false)[0])
  })
  it('wraps seven glowing lamps around the cape without covering its original design', async () => {
    const folder = 'creator-examples/blockbench/christmas_cape_lights/export/'
    const geometry = JSON.parse(readFileSync(folder + 'geometry.json', 'utf8'))
    const source = geometry['minecraft:geometry'][0].bones
    expect(source).toHaveLength(17)
    expect(source.some((bone: any) => /physics_|color_rainbow/.test(bone.name))).toBe(false)
    expect(source.find((bone: any) => bone.name === 'light_strand').rotation).toEqual([0, 180, 0])
    expect(source.filter((bone: any) => /^lamp_\d$/.test(bone.name))).toHaveLength(7)
    const cord = source.find((bone: any) => bone.name === 'color_0_cord').cubes[0]
    expect(cord.size).toEqual([10, 16, 1])
    expect(cord.inflate).toBe(.05)
    expect(cord.uv.north.uv_size).toEqual([40, 64])
    const bones = parseGeometry(geometry)
    expect(bones[0]!.part).toBe('cape')
    const ownership = channelMap(bones, 128, 128)
    expect(ownership.shared).toBe(0)
    const texture = await sharp(readFileSync(folder + 'texture.png')).ensureAlpha().raw().toBuffer()
    const emissive = await sharp(readFileSync(folder + 'emissive.png')).ensureAlpha().raw().toBuffer()
    let wirePixels = 0, wireArea = 0
    const glowing = new Set<number>()
    for (let pixel = 0; pixel < ownership.map.length; pixel++) {
      const channel = ownership.map[pixel]!
      if (channel === 0) { wireArea++; if (texture[pixel * 4 + 3]) wirePixels++ }
      if (emissive[pixel * 4 + 3]) { expect(channel).toBeGreaterThan(0); glowing.add(channel) }
    }
    expect(wirePixels).toBeGreaterThan(20)
    expect(wirePixels / wireArea).toBeLessThan(.2)
    expect([...glowing].sort()).toEqual([1, 2, 3])
    const animation = parseAnimation(JSON.parse(readFileSync(folder + 'animations.json', 'utf8')), 'idle')!
    expect(animation.bones.size).toBe(7)
    for (const name of animation.bones.keys()) {
      expect(poseBone(animation, name, 0)!.rotation[2]).not.toBeCloseTo(poseBone(animation, name, 1)!.rotation[2], 4)
      expect(Math.abs(poseBone(animation, name, 1)!.rotation[2])).toBeLessThan(.03)
    }
  })
})
