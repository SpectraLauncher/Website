const inPolygon = (x, y, points) => {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = points[i], [c, d] = points[j]
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) inside = !inside
  }
  return inside
}
const rasterPath = (points, thickness = 1) => {
  const pixels = new Map()
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], length = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
    for (let step = 0; step <= length; step++) {
      const x = Math.round(x0 + (x1 - x0) * step / length), y = Math.round(y0 + (y1 - y0) * step / length)
      for (let dy = -thickness + 1; dy < thickness; dy++) for (let dx = -thickness + 1; dx < thickness; dx++) pixels.set(`${x + dx},${y + dy}`, Math.max(0, 1 - (Math.abs(dx) + Math.abs(dy)) * .2))
    }
  }
  return pixels
}
const gray = value => '#' + Math.round(Math.max(0, Math.min(1, value)) * 255).toString(16).padStart(2, '0').repeat(3)
export { inPolygon, rasterPath, gray }

export function designDemon({ Model, paintedTexture, paintPair, plane, flat, outward, wave }) {
  const m = new Model('demon_wings', 'Demon wings', 'back', 'back', 'body')
  m.allowOutline = false
  m.channels = [{ label: 'Frame', default: '#bd1539' }, { label: 'Membranes', default: '#302a40' }, { label: 'Claws', default: '#ec2450' }]
  const W = 30, H = 40
  const frame = rasterPath([[0, 20], [5, 24], [7, 29], [7, 35]], 2)
  for (const path of [
    [[7, 33], [16, 31], [25, 26], [26, 22]],
    [[25, 26], [25, 18], [23, 10], [24, 3], [23, 1]],
    [[17, 31], [18, 24], [17, 17], [18, 10]],
    [[11, 32], [12, 25], [11, 19], [12, 15]],
  ]) for (const [key, value] of rasterPath(path, path[0][0] === 7 ? 2 : 1)) frame.set(key, value)
  const claws = rasterPath([[7, 35], [8, 39]], 1)
  for (const path of [[[25, 25], [29, 28], [29, 25]], [[24, 10], [28, 12], [27, 8]], [[24, 3], [25, 0]], [[18, 10], [20, 11]], [[12, 15], [14, 16]]]) for (const [key, value] of rasterPath(path, 1)) claws.set(key, value)
  const membranes = [
    [[18, 29], [24, 25], [24, 18], [22, 12], [23, 6], [20, 10], [18, 12], [17, 18], [18, 24]],
    [[12, 30], [16, 29], [17, 24], [16, 18], [17, 13], [14, 16], [11, 19], [12, 25]],
    [[5, 24], [8, 29], [10, 30], [11, 25], [10, 20], [8, 18], [7, 22]],
  ]
  const art = [
    (x, y) => frame.has(`${x},${y}`) ? [gray(frame.get(`${x},${y}`) * ((x + y) % 7 === 0 ? .7 : .95))] : null,
    (x, y) => membranes.some(points => inPolygon(x + .5, y + .5, points)) ? [gray(.68 + ((x * 3 + y) % 5) * .06)] : null,
    (x, y) => claws.has(`${x},${y}`) ? [gray(.9 + ((x + y) % 2) * .1)] : null,
  ]
  m.texture = paintedTexture(put => art.forEach((draw, layer) => paintPair(put, draw, W, H, 0, 32, layer * 42)))
  const body = m.bone('body', null)
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left', scale = .75
    const wing = m.bone(side + '_wing', body.name, [sign * 1.2, 18, 3], [0, -sign * 8, 0])
    const elbow = m.bone(side + '_forewing', wing.name, [sign * (1.2 + 14 * scale), 18, 3], [0, -sign * 26, -sign * 2])
    for (const [parent, start, width] of [[wing, 0, 14], [elbow, 14, W - 14]]) for (const [index, title] of ['frame', 'membranes', 'claws'].entries()) {
      const u = sign > 0 ? 32 + W - start - width : start
      const layer = m.bone(`color_${index}_${parent.name}_${title}`, parent.name, [...parent.pivot])
      plane(layer, `${parent.name}_${title}`, [outward(sign, 1.2 + start * scale, width * scale), 3, 3], [width * scale, H * scale], flat(u, index * 42, width, H), index === 1 ? 0 : 2)
    }
    m.animate(wing, 'rotation', wave(32, t => [sign * 1.5 * Math.sin(t * Math.PI * 2), sign * 10 * Math.sin(t * Math.PI * 2), sign * 1.8 * Math.sin(t * Math.PI * 2)]))
    m.animate(elbow, 'rotation', wave(32, t => [0, sign * 12 * Math.sin((t - .12) * Math.PI * 2), sign * 3 * Math.sin((t - .08) * Math.PI * 2)]))
  }
  return m
}

export function designBlossom({ Model, paintedTexture, paintPair, plane, flat, outward, wave }) {
  const m = new Model('blossom_wings', 'Blossom wings', 'back', 'back', 'body')
  m.allowOutline = false
  m.channels = [{ label: 'Petals', default: '#fff2d6' }, { label: 'Flower centers', default: '#ff973f' }, { label: 'Leaves', default: '#567851' }]
  const W = 26, H = 28, branches = rasterPath([[0, 9], [5, 13], [8, 17], [11, 21], [17, 26]], 1)
  for (const path of [[[5, 13], [13, 12], [19, 16], [23, 20]], [[8, 17], [14, 18], [20, 23]], [[8, 17], [6, 22], [8, 26]]]) for (const [key, value] of rasterPath(path, 1)) branches.set(key, value)
  const flowers = [[4, 12], [7, 16], [10, 21], [17, 25], [22, 20], [16, 14], [19, 17], [14, 18], [19, 23], [12, 12], [7, 25]]
  const flower = (x, y) => flowers.find(([a, b]) => Math.abs(x - a) <= 2 && Math.abs(y - b) <= 2 && !(Math.abs(x - a) === 2 && Math.abs(y - b) === 2))
  const core = (x, y) => flowers.some(([a, b]) => Math.abs(x - a) + Math.abs(y - b) <= 1)
  const leaves = [[3, 10], [5, 15], [9, 18], [11, 14], [17, 19], [21, 21], [14, 22]]
  const art = [
    (x, y) => branches.has(`${x},${y}`) && !flower(x, y) ? [(x + y) % 3 ? '#493446' : '#6a4b60'] : null,
    (x, y) => { const at = flower(x, y); return at && !core(x, y) ? [gray((x + y) % 4 === 0 ? .8 : 1), true] : null },
    (x, y) => core(x, y) ? [gray((x + y) % 3 === 0 ? .78 : 1), true] : null,
    (x, y) => !flower(x, y) && leaves.some(([a, b]) => Math.abs(x - a) + Math.abs(y - b) <= 1) ? [gray((x + y) % 2 ? .72 : 1)] : null,
  ]
  m.texture = paintedTexture(put => art.forEach((draw, layer) => paintPair(put, draw, W, H, 0, 30, layer * 30)))
  const body = m.bone('body', null)
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left', u = sign > 0 ? 30 : 0, scale = .75
    const wing = m.bone(side + '_wing', body.name, [sign, 17, 3], [0, -sign * 12, 0])
    plane(wing, side + '_branches', [outward(sign, 1, W * scale), 9.25, 3], [W * scale, H * scale], flat(u, 0, W, H))
    for (const [channel, name] of ['petals', 'centers', 'leaves'].entries()) {
      const layer = m.bone(`color_${channel}_${side}_${name}`, wing.name, [sign, 17, 3])
      plane(layer, `${side}_${name}`, [outward(sign, 1, W * scale), 9.25, 3], [W * scale, H * scale], flat(u, (channel + 1) * 30, W, H), channel + 1)
    }
    m.animate(wing, 'rotation', wave(24, t => [0, sign * 4 * Math.sin(t * Math.PI * 2), sign * 1.8 * Math.sin(t * Math.PI * 2 - .3)]))
  }
  return m
}

export function designFairy({ Model, paintedTexture, paintPair, plane, flat, outward, wave }) {
  const m = new Model('fairy_wings', 'Fairy wings', 'back', 'back', 'body')
  m.allowOutline = false
  m.channels = [{ label: 'Upper wings', default: '#f164ef' }, { label: 'Lower wings', default: '#c637df' }, { label: 'Fairy dust', default: '#fff0fa' }]
  const top = { w: 24, h: 22, points: [[0, 0], [2, 7], [8, 12], [23, 21], [23, 17], [20, 14], [22, 14], [21, 11], [16, 8], [21, 9], [18, 5], [11, 3], [17, 2], [11, 0], [4, 1]] }
  const bottom = { w: 14, h: 20, points: [[0, 19], [5, 18], [10, 15], [13, 12], [10, 13], [11, 9], [8, 10], [9, 6], [6, 8], [5, 2], [3, 0], [4, 7], [2, 10], [1, 15]] }
  const layers = (shape, paths) => {
    const veins = new Set(paths.flatMap(path => [...rasterPath(path, 1).keys()]))
    const contains = (x, y) => inPolygon(x + .5, y + .5, shape.points)
    const edge = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !contains(x + dx, y + dy))
    return {
      base: (x, y) => !contains(x, y) ? null : edge(x, y) ? ['#6b187c'] : veins.has(`${x},${y}`) ? ['#fff0ff', true] : null,
      fill: (x, y) => contains(x, y) && !edge(x, y) && !veins.has(`${x},${y}`) ? [gray(.8 + ((x * 2 + y) % 7) * .033), true] : null,
    }
  }
  const upper = layers(top, [[[2, 2], [11, 11], [21, 19]], [[3, 3], [13, 9], [19, 12]], [[3, 2], [13, 5], [17, 6]]])
  const lower = layers(bottom, [[[2, 17], [6, 10], [4, 3]], [[3, 16], [9, 12]]])
  m.texture = paintedTexture(put => {
    paintPair(put, upper.base, top.w, top.h, 0, 28, 0)
    paintPair(put, upper.fill, top.w, top.h, 0, 28, 24)
    paintPair(put, lower.base, bottom.w, bottom.h, 0, 18, 48)
    paintPair(put, lower.fill, bottom.w, bottom.h, 0, 18, 70)
    for (const [x, y] of [[56, 1], [57, 0], [57, 1], [58, 1], [57, 2]]) put(x, y, '#ffffff', true)
  })
  const body = m.bone('body', null)
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left'
    const upperWing = m.bone(side + '_upper_wing', body.name, [sign, 18, 3], [0, -sign * 12, 0])
    const lowerWing = m.bone(side + '_lower_wing', body.name, [sign, 17, 3], [0, -sign * 10, 0])
    for (const [wing, size, originY, baseV, fillV, u, channel] of [
      [upperWing, top, 16, 0, 24, sign > 0 ? 28 : 0, 0],
      [lowerWing, bottom, 4, 48, 70, sign > 0 ? 18 : 0, 1],
    ]) {
      const origin = [outward(sign, 1, size.w), originY, 3]
      plane(wing, wing.name + '_veins', origin, [size.w, 14], flat(u, baseV, size.w, size.h))
      const color = m.bone(`color_${channel}_${wing.name}`, wing.name, [...wing.pivot])
      plane(color, wing.name + '_fill', origin, [size.w, 14], flat(u, fillV, size.w, size.h), 1)
      m.animate(wing, 'rotation', wave(32, t => [0, sign * (channel ? 9 : 12) * Math.sin((t * 4 - channel * .12) * Math.PI * 2), 0]))
    }
    for (let i = 0; i < 6; i++) {
      const x = sign * (3.5 + i * 2.7), y = 21 - i * 1.5, name = `fairy_dust_${side}_${i + 1}`
      const dust = m.bone(name, body.name, [x, y, 4])
      const color = m.bone('color_2_' + name, dust.name, [x, y, 4])
      plane(color, name + '_plane', [x - .55, y - .55, 4], [1.1, 1.1], flat(56, 0, 3, 3))
      const phase = t => (t + i / 6 + (sign > 0 ? 0 : .08)) % 1
      m.animate(dust, 'position', wave(32, t => { const q = phase(t); return [sign * q * 1.6, -q * 11, q * .8] }))
      m.animate(dust, 'rotation', wave(32, t => [0, 0, phase(t) * 140 * sign]))
      m.animate(dust, 'scale', wave(32, t => { const q = phase(t), value = q < .1 ? q / .1 : q > .72 ? (1 - q) / .28 : 1; return [value, value, value] }))
    }
  }
  return m
}
