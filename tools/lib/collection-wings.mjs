import { inPolygon, rasterPath, gray } from './reference-wings.mjs'

const contains = points => (x, y) => inPolygon(x + .5, y + .5, points)
const border = mask => (x, y) => mask(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !mask(x + dx, y + dy))
const inkOutside = mask => (x, y) => !mask(x, y) && [-1, 0, 1].some(dx => [-1, 0, 1].some(dy => mask(x + dx, y + dy)))
const mirroredU = (sign, start, width, fullWidth, mirror) => sign > 0 ? mirror + fullWidth - start - width : start

export function designButterflies(api) {
  const { Model, paintedTexture, paintPair, plane, flat, outward, wave } = api
  const mask = points => contains(points.map(([x, y]) => [x * 2, y * 2]))
  const upper = mask([[0, 1], [1, 8], [5, 11], [15, 15], [15, 10], [13, 5], [9, 1], [4, 0]])
  const lower = mask([[0, 11], [10, 11], [11, 8], [10, 3], [8, 0], [4, 0], [1, 4]])
  const styles = [
    { id: 'blue_butterfly_wings', title: 'Blue butterfly wings', colors: ['#6deaff', '#4fbaff'], style: 'blue' },
    { id: 'ember_butterfly_wings', title: 'Ember butterfly wings', colors: ['#ff811c', '#ec5718'], style: 'ember' },
    { id: 'monarch_butterfly_wings', title: 'Monarch butterfly wings', colors: ['#ffa934', '#f68421'], style: 'monarch' },
  ]
  return styles.map(({ id, title, colors, style }) => {
    const m = new Model(id, title, 'back', 'back', 'body')
    m.allowOutline = false
    m.channels = colors.map((color, i) => ({ label: i ? 'Lower wings' : 'Upper wings', default: color }))
    const paint = (mask, size, bottom) => {
      const edge = border(mask)
      const root = bottom ? [2, 20] : [2, 2]
      const veins = new Set((bottom
        ? [[[1, 10], [7, 7], [8, 2]], [[1, 10], [4, 5], [5, 1]], [[2, 9], [9, 9]]]
        : [[[1, 1], [5, 6], [14, 14]], [[3, 3], [10, 5], [14, 10]], [[4, 4], [6, 10]], [[5, 6], [11, 8]]]
      ).flatMap(path => [...rasterPath(path.map(([x, y]) => [x * 2, y * 2]), 1).keys()]))
      return (x, y) => {
        if (!mask(x, y)) return null
        if (edge(x, y)) return [gray(.035)]
        const nearEdge = [-3, 0, 3].some(dx => [-3, 0, 3].some(dy => !mask(x + dx, y + dy)))
        const noise = ((Math.floor(x / 2) * 7 + Math.floor(y / 2) * 11) % 5) * .016
        if (style === 'ember') {
          const spots = x > size * .65 && y > size * .65 && (x + y) % 7 < 3
          return [gray(spots ? 1 : nearEdge ? .88 + noise : .075 + noise * .4)]
        }
        if (veins.has(`${x},${y}`)) return [gray(style === 'monarch' ? .055 : .30)]
        const radial = Math.hypot(x - root[0], y - root[1]) / size
        const spot = style === 'monarch' && nearEdge && (x * 3 + y) % 5 < 2
        return [gray(spot ? 1 : style === 'monarch' ? .78 + noise + (1 - radial) * .12 : .73 + noise + radial * .16)]
      }
    }
    m.texture = paintedTexture(put => {
      paintPair(put, paint(upper, 32, false), 32, 32, 0, 32, 0)
      paintPair(put, paint(lower, 24, true), 24, 24, 0, 26, 34)
    })
    const body = m.bone('body', null)
    for (const sign of [-1, 1]) for (const [channel, size, originY, v, mirror] of [[0, 16, 16, 0, 32], [1, 12, 5, 34, 26]]) {
      const side = sign < 0 ? 'right' : 'left'
      const wing = m.bone(`${side}_${channel ? 'lower' : 'upper'}_wing`, body.name, [sign, 17.5, 3], [0, -sign * 10, 0])
      const color = m.bone(`color_${channel}_${wing.name}`, wing.name, [...wing.pivot])
      plane(color, wing.name, [outward(sign, 1, size), originY, 3], [size, size], flat(sign > 0 ? mirror : 0, v, size * 2, size * 2))
      m.animate(wing, 'rotation', wave(32, t => [0, sign * (channel ? 12 : 16) * Math.sin((t * 3 - channel * .09) * Math.PI * 2), sign * .7 * Math.sin(t * Math.PI * 2)]))
    }
    return m
  })
}

export function designDragon({ Model, paintedTexture, paintPair, plane, flat, outward, wave }) {
  const m = new Model('ender_dragon_wings', 'Ender dragon wings', 'back', 'back', 'body')
  m.allowOutline = false
  m.channels = [{ label: 'Bones', default: '#282234' }, { label: 'Membranes', default: '#9b48e5' }, { label: 'Claws', default: '#eee1ff' }]
  const W = 25, H = 26
  const skeleton = new Map()
  for (const path of [
    [[0, 12], [4, 23], [12, 24], [23, 19], [21, 7], [19, 2]],
    [[4, 23], [8, 16], [11, 5]], [[12, 24], [13, 17], [16, 3]],
    [[23, 19], [24, 16]],
  ]) for (const [key, value] of rasterPath(path, 2)) skeleton.set(key, value)
  const membranes = [
    [[5, 21], [10, 22], [12, 16], [14, 6], [11, 5], [8, 9], [7, 16]],
    [[14, 22], [22, 18], [20, 7], [18, 3], [16, 4], [15, 11], [14, 17]],
    [[1, 12], [4, 20], [6, 15], [8, 8], [5, 8], [3, 10]],
  ]
  const claw = new Set([rasterPath([[4, 23], [3, 25]], 1), rasterPath([[19, 2], [18, 0]], 1), rasterPath([[11, 5], [10, 4]], 1), rasterPath([[16, 3], [16, 1]], 1)].flatMap(path => [...path.keys()]))
  const art = [
    (x, y) => skeleton.has(`${x},${y}`) ? [gray((x + y) % 4 === 0 ? .55 : .85)] : null,
    (x, y) => !skeleton.has(`${x},${y}`) && membranes.some(mask => inPolygon(x + .5, y + .5, mask)) ? [gray(.43 + (1 - y / H) * .48 + ((x * 3 + y) % 4) * .025)] : null,
    (x, y) => claw.has(`${x},${y}`) ? ['#ffffff', true] : null,
  ]
  m.texture = paintedTexture(put => art.forEach((paint, layer) => paintPair(put, paint, W, H, 0, 28, layer * 28)))
  const body = m.bone('body', null)
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left'
    const inner = m.bone(side + '_wing', body.name, [sign, 18, 3], [0, -sign * 8, 0])
    const outer = m.bone(side + '_forewing', inner.name, [sign * 12, 24, 3], [0, -sign * 18, 0])
    for (const [parent, start, width] of [[inner, 0, 11], [outer, 11, 14]]) for (const channel of [0, 1, 2]) {
      const color = m.bone(`color_${channel}_${parent.name}`, parent.name, [...parent.pivot])
      plane(color, color.name, [outward(sign, 1 + start, width), 6, 3], [width, H], flat(mirroredU(sign, start, width, W, 28), channel * 28, width, H), channel === 1 ? 0 : channel + 1)
    }
    m.animate(inner, 'rotation', wave(32, t => [0, sign * 11 * Math.sin(t * Math.PI * 2), sign * 2 * Math.sin(t * Math.PI * 2)]))
    m.animate(outer, 'rotation', wave(32, t => [0, sign * 16 * Math.sin((t - .1) * Math.PI * 2), 0]))
  }
  return m
}

export function designAngel({ Model, paintedTexture, paintPair, plane, flat, outward }) {
  const m = new Model('angel_wings', 'Angel wings & halo', 'back', 'back', 'body', 8)
  m.allowOutline = false
  m.channels = [{ label: 'Feathers', default: '#ffffff' }, { label: 'Wing outline', default: '#c90824' }, { label: 'Halo', default: '#fff2d6' }, { label: 'Halo outline', default: '#c90824' }]
  const W = 30, H = 28
  const shape = [[1, 15], [7, 18], [28, 24], [27, 21], [22, 19], [28, 17], [26, 15], [23, 15], [27, 11], [25, 9], [21, 10], [23, 6], [20, 4], [17, 7], [17, 2], [14, 1], [12, 5], [10, 1], [7, 0], [6, 4], [4, 1], [1, 2]].map(([x, y]) => [x, y + 1])
  const mask = contains(shape), outline = inkOutside(mask)
  const seams = new Set([
    [[3, 15], [8, 11], [7, 3]], [[5, 16], [12, 12], [14, 3]],
    [[7, 17], [16, 13], [20, 6]], [[10, 18], [18, 16], [25, 11]],
    [[13, 20], [21, 19], [26, 17]], [[8, 17], [18, 20], [26, 24]],
  ].flatMap(path => [...rasterPath(path, 1).keys()]))
  const feather = (x, y) => !mask(x, y) ? null : [gray(seams.has(`${x},${y}`) ? .70 : .88 + ((Math.floor(x / 3) + Math.floor(y / 4)) % 3) * .035 + (x > 18 ? .04 : 0))]
  const haloMask = (x, y) => {
    const dx = Math.abs(x - 11.5), dy = Math.abs(y - 11.5), r = Math.max(dx, dy) + Math.min(dx, dy) * .4142
    return (r >= 6.7 && r <= 8.3) || (r >= 7 && r < 11 && (Math.min(dx, dy) < .8 || Math.abs(dx - dy) < .7))
  }
  const haloOutline = inkOutside(haloMask)
  m.texture = paintedTexture(put => {
    paintPair(put, feather, W, H, 0, 32, 0)
    paintPair(put, (x, y) => outline(x, y) ? ['#ffffff', true] : null, W, H, 0, 32, 30)
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      if (haloMask(x, y)) put(x, 60 + 23 - y, '#ffffff', true)
      if (haloOutline(x, y)) put(x, 86 + 23 - y, '#ffffff', true)
    }
  })
  const body = m.bone('body', null)
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left'
    const inner = m.bone(side + '_wing', body.name, [sign, 18, 3], [0, -sign * 7, 0])
    const outer = m.bone(side + '_forewing', inner.name, [sign * 13, 18, 3], [0, -sign * 9, 0])
    for (const [parent, start, width] of [[inner, 0, 12], [outer, 12, 18]]) for (const channel of [0, 1]) {
      const color = m.bone(`color_${channel}_${parent.name}`, parent.name, [...parent.pivot])
      plane(color, color.name, [outward(sign, 1 + start, width), 4, 3], [width, H], flat(mirroredU(sign, start, width, W, 32), channel * 30, width, H), channel ? 0 : 2)
    }
    const wave = value => Array.from({ length: 49 }, (_, i) => [i / 6, value(i / 48)])
    m.animate(inner, 'rotation', wave(t => [0, sign * 7 * Math.sin(t * Math.PI * 4), sign * 1.2 * Math.sin(t * Math.PI * 4)]))
    m.animate(outer, 'rotation', wave(t => [0, sign * 9 * Math.sin((t - .07) * Math.PI * 4), 0]))
  }
  const head = m.bone('head', null)
  const halo = m.bone('halo', head.name, [0, 38.5, 1])
  for (const channel of [2, 3]) {
    const color = m.bone(`color_${channel}_halo${channel === 3 ? '_outline' : ''}`, halo.name, [...halo.pivot])
    plane(color, color.name, [-5, 33.5, 1], [10, 10], flat(0, channel === 2 ? 60 : 86, 24, 24), channel === 2 ? 2 : 0)
  }
  m.animate(halo, 'rotation', [[0, [0, 0, 0]], [2, [0, 0, 90]], [4, [0, 0, 180]], [6, [0, 0, 270]], [8, [0, 0, 360]]])
  m.animate(halo, 'position', [[0, [0, 0, 0]], [2, [0, .35, 0]], [4, [0, 0, 0]], [6, [0, .35, 0]], [8, [0, 0, 0]]])
  return m
}
