export const BLUB_MOUNTS = [
  ['shoulder_blub', 'body', [6.5, 24, -1.5], .3],
  ['head_blub', 'head', [0, 32, 0], .8],
  ['tiny_head_blub', 'head', [0, 32, -.3], .3],
  ['walking_blub', 'pet', [-12, 0, 5], .9],
]

const degrees = 180 / Math.PI
const round = value => Math.round(value * 1e6) / 1e6
const vec = point => point.map(round)
const boxUv = ([u, v], [w, h, d]) => {
  const faces = {
    north: { uv: [u + d, v + d], uv_size: [w, h] },
    east: { uv: [u, v + d], uv_size: [d, h] },
    south: { uv: [u + 2 * d + w, v + d], uv_size: [w, h] },
    west: { uv: [u + d + w, v + d], uv_size: [d, h] },
    up: { uv: [u + d, v], uv_size: [w, d] },
    down: { uv: [u + d + w, v + d], uv_size: [w, -d] },
  }
  for (const [name, face] of Object.entries(faces)) if (face.uv_size.some(value => value === 0) || h === 0 && name === 'down') delete faces[name]
  return faces
}

// CEM uses radians; the existing Molang interpreter takes degrees. Only data is
// translated here, never evaluated as JavaScript from the imported resource pack.
export function cemExpression(source) {
  const variable = name => 'variable.' + name.replaceAll('.', '_')
  function rewrite(text) {
    let result = ''
    for (let at = 0; at < text.length;) {
      const token = /^[a-zA-Z_][\w.]*/.exec(text.slice(at))?.[0]
      if (!token) { result += text[at++]; continue }
      at += token.length
      while (text[at] === ' ') at++
      if (text[at] !== '(') { result += variable(token); continue }
      const args = [], start = ++at
      let depth = 1, from = start
      for (; at < text.length && depth; at++) {
        if (text[at] === '(') depth++
        if (text[at] === ')') depth--
        if (text[at] === ',' && depth === 1 || depth === 0) { args.push(rewrite(text.slice(from, at))); from = at + 1 }
      }
      if (depth) throw new Error('Unclosed CEM function')
      if (token === 'if') {
        let value = args.at(-1)
        for (let i = args.length - 3; i >= 0; i -= 2) value = `(${args[i]} ? ${args[i + 1]} : ${value})`
        result += value
      } else if (['sin', 'cos'].includes(token)) result += `math.${token}((${args[0]}) * ${degrees})`
      else if (['min', 'max', 'abs'].includes(token)) result += `math.${token}(${args.join(',')})`
      else throw new Error('Unsupported CEM function: ' + token)
    }
    return result
  }
  return rewrite(String(source))
}

export function convertBlub(jem, mount, compile) {
  const [id, attachment, at, scale] = mount
  const body = jem.models.find(model => model.id === 'body')
  const source = body?.submodels?.find(model => model.id === 'body2')
  if (!source || jem.textureSize?.join(',') !== '64,32') throw new Error('Expected the adult Dungeons II Blub CEM model')
  const bindings = Object.assign({}, ...jem.models.flatMap(model => (model.animations ?? []).map(values => Object.fromEntries(Object.entries(values).map(([key, value]) => [key.replace(/^this\./, model.id + '.'), value])))))
  const expressions = new Map(Object.entries(bindings).filter(([key]) => !key.startsWith('var.')).map(([key, value]) => [key, compile(cemExpression(value))]))
  const sample = (key, time, walking, fallback = 0) => {
    const expression = expressions.get(key)
    if (!expression) return fallback
    return expression({ animTime: time, lifeTime: time, moveSpeed: walking ? .35 : 0, distanceMoved: walking ? time : 0, variables: {
      age: time * 20, limb_swing: walking ? time * 4 : 0, limb_speed: walking ? .35 : 0,
      head_yaw: 0, swing_progress: 0, is_sitting: 0, is_on_ground: 1, is_in_water: 0,
      var_ground1: .32, var_gt: 1, var_air: 0, var_hurt: 0, var_runhop: 0,
      var_water: 0, var_water_cd: 0, var_water_jump: 0, var_sit: 0,
    } })
  }
  const nativeScale = sample('body.sx', 0, false, 1)
  const origin = [at[0], at[1] + 4, at[2] - 1]
  const nameOf = name => name === 'body2' ? 'blub_body' : name
  const bones = [
    { name: attachment, pivot: attachment === 'pet' ? at : [0, 24, 0], cubes: [] },
    { name: 'blub_mount', parent: attachment, pivot: at, cubes: [] },
    { name: 'color_0', parent: 'blub_mount', pivot: at, cubes: [] },
  ]
  const visit = (part, parent, pivot, root = false) => {
    if (part.invertAxis !== 'xy') throw new Error('Unexpected Blub coordinate system')
    const position = root ? pivot : [pivot[0] - part.translate[0], pivot[1] + part.translate[1], pivot[2] + part.translate[2]]
    const bone = { name: nameOf(part.id), parent, pivot: vec(position), cubes: [] }
    if (part.rotate) bone.rotation = [-part.rotate[0], part.rotate[1], -part.rotate[2]]
    for (const [index, box] of (part.boxes ?? []).entries()) {
      const [x, y, z, w, h, d] = box.coordinates
      bone.cubes.push({ name: part.id + '_' + index, origin: vec([position[0] - x - w, position[1] + y, position[2] + z]), size: [w, h, d], uv: boxUv(box.textureOffset, [w, h, d]), ...(box.sizeAdd ? { inflate: box.sizeAdd } : {}), ...(part.mirrorTexture?.includes('u') ? { mirror: true } : {}) })
    }
    bones.push(bone)
    for (const child of part.submodels ?? []) visit(child, bone.name, position)
  }
  visit(source, 'color_0', origin, true)
  const animations = {}
  for (const walking of attachment === 'pet' ? [false, true] : [false]) {
    const length = Math.PI * (walking ? 5 : 1), count = Math.ceil(length * 24)
    const tracks = { blub_mount: { scale: { 0: vec([scale * nativeScale, scale * nativeScale, scale * nativeScale]) } } }
    const baseline = sample('body2.ty', 0, walking, -16)
    for (let index = 0; index <= count; index++) {
      const time = index / count * length, key = String(round(time))
      for (const part of [source, ...source.submodels.filter(model => model.id !== 'tag')]) {
        const name = nameOf(part.id), track = tracks[name] ??= {}
        const rotation = vec(['x', 'y', 'z'].map((axis, axisIndex) => sample(part.id + '.r' + axis, time, walking) * degrees * (axisIndex === 1 ? 1 : -1)))
        if (rotation.some(value => value !== 0) || Object.keys(track).includes('rotation')) (track.rotation ??= { 0: [0, 0, 0] })[key] = rotation
        if (part.id === 'body2') {
          track.position ??= {}
          track.scale ??= {}
          track.position[key] = vec([0, -(sample('body2.ty', time, walking, -16) - baseline), 0])
          track.scale[key] = vec(['x', 'y', 'z'].map(axis => sample('body2.s' + axis, time, walking, 1)))
        }
      }
    }
    animations[`animation.spectra.${id}.${walking ? 'walk' : 'idle'}`] = { loop: true, animation_length: round(length), bones: tracks }
  }
  return { bones, animations }
}
