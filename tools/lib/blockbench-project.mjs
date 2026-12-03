import { createHash } from 'node:crypto'

const id = value => { const h = createHash('sha256').update('spectra-prepared:' + value).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}` }
const mirror = ([x, y, z]) => [-x, y, z]
const rotation = ([x, y, z]) => [-x, -y, z]

export function projectFromExport(name, geometry, animations, texture, previous) {
  const model = geometry['minecraft:geometry'][0], elements = [], groups = new Map()
  const width = model.description.texture_width, height = model.description.texture_height
  for (const bone of model.bones) {
    const group = { name: bone.name, uuid: id(name + bone.name), origin: mirror(bone.pivot || [0, 24, 0]), rotation: rotation(bone.rotation || [0, 0, 0]), export: true, visibility: true, isOpen: !bone.name.startsWith('color_'), children: [] }
    groups.set(bone.name, group)
    for (const [index, cube] of (bone.cubes || []).entries()) {
      const [x, y, z] = cube.origin, [w, h, d] = cube.size, uuid = id(name + bone.name + index)
      const faces = Object.fromEntries(['north', 'east', 'south', 'west', 'up', 'down'].map(side => {
        const face = cube.uv[side]
        let uv = face ? [...face.uv, face.uv[0] + face.uv_size[0], face.uv[1] + face.uv_size[1]] : [0, 0, 0, 0]
        if (side === 'up' || side === 'down') uv = [uv[2], uv[3], uv[0], uv[1]]
        return [side, { uv, texture: face ? 0 : null, ...(face?.uv_rotation ? { rotation: face.uv_rotation } : {}) }]
      }))
      elements.push({ type: 'cube', name: cube.name || `${bone.name}_${index + 1}`, uuid, from: [-x - w, y, z], to: [-x, y + h, z + d], origin: mirror(cube.pivot || bone.pivot || [0, 24, 0]), rotation: rotation(cube.rotation || [0, 0, 0]), box_uv: false, autouv: 0, color: 4, export: true, visibility: true, faces, ...(cube.inflate ? { inflate: cube.inflate } : {}) })
      group.children.push(uuid)
    }
  }
  const outliner = []
  for (const bone of model.bones) (bone.parent ? groups.get(bone.parent).children : outliner).push(groups.get(bone.name))
  const refs = structuredClone(previous.elements.filter(cube => cube.export === false))
  for (const cube of refs) for (const face of Object.values(cube.faces)) if (face.texture !== null) face.texture = 0
  elements.push(...refs)
  outliner.push({ name: 'ref_MakotoPD_DO_NOT_EXPORT', uuid: id(name + 'reference'), origin: [0, 24, 0], export: false, visibility: true, isOpen: false, children: refs.map(cube => cube.uuid) })
  const clips = Object.entries(animations.animations).map(([clipName, clip]) => {
    const animators = {}
    for (const [bone, channels] of Object.entries(clip.bones || {})) {
      const keyframes = []
      for (const [channel, times] of Object.entries(channels)) for (const [time, frame] of Object.entries(Array.isArray(times) ? { 0: times } : times)) {
        const points = Array.isArray(frame) ? [frame] : frame.pre && frame.post ? [frame.pre, frame.post] : [frame.post || frame.pre]
        keyframes.push({ uuid: id(name + clipName + bone + channel + time), channel, time: Number(time), interpolation: frame.lerp_mode === 'catmullrom' ? 'catmullrom' : 'linear', data_points: points.map(value => ({ x: String(value[0]), y: String(value[1]), z: String(value[2]) })) })
      }
      animators[groups.get(bone).uuid] = { name: bone, type: 'bone', keyframes }
    }
    return { uuid: id(name + clipName), name: clipName, loop: clip.loop ? 'loop' : 'once', length: clip.animation_length || 4, snapping: 24, animators }
  })
  return { ...previous, meta: { format_version: '4.10', model_format: 'bedrock', box_uv: false }, resolution: { width, height }, groups: undefined, elements, outliner, animations: clips, textures: [{ ...previous.textures[0], source: 'data:image/png;base64,' + texture.toString('base64'), mode: 'bitmap', internal: true, width, height, uv_width: width, uv_height: height }] }
}
