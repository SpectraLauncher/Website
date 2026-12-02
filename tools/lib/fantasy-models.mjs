import { modelKit } from './model-kit.mjs'

export function flyingBook(api) {
  const k = modelKit(api, { id: 'arcane_grimoire', title: 'Arcane grimoire', slot: 'companion', attachment: 'grimoire', length: 6, collections: ['arcana'], channels: [['Cover', '#673e9b'], ['Fittings', '#e7b858'], ['Runes', '#68eee1']], materials: { cover: { channel: 0, surface: 'cloth' }, gold: { channel: 1, surface: 'metal' }, runes: { channel: 2, glow: true }, paper: { color: '#f4e8c9', surface: 'paper' }, ink: { color: '#6e6055' } } })
  const { root, group, box, cycle, bob } = k
  root.pivot = [-12, 22, -1]
  const book = group('book', root, [-12, 22, -1], [16, -16, 0])
  box(book, 'spine', [-12.4, 17.5, -.8], [.8, 8, 1.1], 'cover')
  for (const sign of [-1, 1]) {
    const leaf = group(sign < 0 ? 'left_cover' : 'right_cover', book, [-12, 21.5, -.5], [0, sign * 24, 0])
    const x = sign < 0 ? -17.7 : -12
    box(leaf, leaf.name + '_board', [x, 17.5, -.65], [5.7, 8, .45], 'cover')
    box(leaf, leaf.name + '_pages', [x + .2, 17.8, -1.03], [5.3, 7.4, .45], 'paper')
    for (const y of [17.6, 24.9]) box(leaf, leaf.name + '_gold_' + y, [x, y, -1.12], [5.7, .45, .2], 'gold')
    for (let i = 0; i < 5; i++) box(leaf, leaf.name + '_text_' + i, [x + .65, 19 + i * .8, -1.13], [3.6 - i % 2, .15, .12], 'ink')
    for (let i = 0; i < 3; i++) {
      const page = group(leaf.name + '_turning_page_' + i, book, [-12, 21.5, -.7])
      box(page, page.name, [sign < 0 ? -17.2 : -12, 18, -.95 - i * .07], [5.2, 7, .055], 'paper')
      for (let row = 0; row < 5; row++) for (const front of [true, false]) box(page, `${page.name}_writing_${row}_${front}`, [(sign < 0 ? -17.2 : -12) + .6, 19 + row * .8, -.95 - i * .07 + (front ? -.015 : .055)], [3.8 - row % 2 * .7, .12, .015], 'ink')
      cycle(page, 'rotation', t => [0, sign * (15 + 55 * (.5 + .5 * Math.sin((t - i / 3) * Math.PI * 2))), 0])
    }
    cycle(leaf, 'rotation', t => [0, sign * 3 * Math.sin(t * Math.PI * 2), 0])
  }
  const seal = group('arcane_seal', book, [-12, 21, -1.2], [0, 0, 45])
  box(seal, 'seal', [-12.65, 20.35, -1.35], [1.3, 1.3, .3], 'runes')
  bob(root, .65)
  cycle(root, 'rotation', t => [3 * Math.sin(t * Math.PI * 2), 5 * Math.sin(t * Math.PI * 2), 2 * Math.sin(t * Math.PI * 2)])
  for (const bone of k.m.bones) {
    bone.pivot = [bone.pivot[0] + 12, bone.pivot[1] - 6, bone.pivot[2] - 6.5]
    for (const cube of bone.cubes) {
      cube.origin = [cube.origin[0] + 12, cube.origin[1] - 6, cube.origin[2] - 6.5]
      if (cube.pivot) cube.pivot = [cube.pivot[0] + 12, cube.pivot[1] - 6, cube.pivot[2] - 6.5]
    }
  }
  root.rotation = [0, 180, 0]
  book.rotation = [-62, 0, 0]
  return k.finish()
}

export function runicCircle(api) {
  const k = modelKit(api, { id: 'runic_sigil', title: 'Runic sigil', slot: 'aura', collections: ['arcana'], length: 8, channels: [['Outer runes', '#efad48'], ['Inner sigil', '#fff2b0']], materials: { outer: { channel: 0, glow: true }, inner: { channel: 1, glow: true } } })
  const { m, root, group, sheet, cycle, paintings } = k
  m.allowOutline = false
  const outer = group('outer_rune_ring', root, [0, 17, 4.5]), inner = group('inner_sigil', root, [0, 17, 4.55])
  const W = 60, center = 29.5
  const runePixels = new Set()
  const glyphs = [['101', '111', '010', '010', '110'], ['110', '010', '111', '010', '011'], ['111', '100', '110', '100', '111'], ['010', '110', '011', '110', '010']]
  for (let i = 0; i < 16; i++) {
    const angle = i / 16 * Math.PI * 2
    glyphs[i % glyphs.length].forEach((row, y) => [...row].forEach((pixel, x) => {
      if (pixel !== '1') return
      const radial = 25.5 + (y - 2) * .55, tangent = (x - 1) * .8
      runePixels.add(`${Math.round(center + Math.cos(angle) * radial - Math.sin(angle) * tangent)},${Math.round(center + Math.sin(angle) * radial + Math.cos(angle) * tangent)}`)
    }))
  }
  const line = (x, y, a, b, c, d) => {
    const dx = c - a, dy = d - b, u = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)))
    return Math.hypot(x - a - u * dx, y - b - u * dy) < .7
  }
  paintings.push(put => {
    const vertices = Array.from({ length: 7 }, (_, i) => [center + Math.cos(i * Math.PI * 2 / 7) * 21, center + Math.sin(i * Math.PI * 2 / 7) * 21])
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const dx = x - center, dy = y - center, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
      if ((r > 28 && r < 29) || (r > 22.7 && r < 23.4) || runePixels.has(`${x},${y}`)) put(x, 20 + y, '#ffffff', true)
      if ((r > 20.7 && r < 21.4) || vertices.some(([a, b], i) => line(x, y, a, b, ...vertices[(i + 3) % 7]))) put(x, 82 + y * .7 | 0, '#ffffff', true)
    }
  })
  sheet(outer, 'outer_runes', [-17, 0, 4.5], [34, 34], 'outer', [0, 20, 60, 60])
  sheet(inner, 'inner_sigil_plane', [-17, 0, 4.55], [34, 34], 'inner', [0, 82, 60, 42])
  cycle(outer, 'rotation', t => [0, 0, 360 * t])
  cycle(inner, 'rotation', t => [0, 0, -360 * t])
  return k.finish()
}

export function serpentDragon(api) {
  const k = modelKit(api, { id: 'celestial_dragon', title: 'Celestial dragon', slot: 'companion', attachment: 'dragon', length: 6, collections: ['arcana'], channels: [['Scales', '#b52f45'], ['Belly & horns', '#edcc87'], ['Spirit light', '#7fe5e0']], materials: { scales: { channel: 0, surface: 'scales' }, ridge: { channel: 0, surface: 'scales', shade: .55 }, belly: { channel: 1, surface: 'wax' }, horn: { channel: 1, surface: 'metal', shade: .86 }, glow: { channel: 2, glow: true }, eyes: { color: '#141a22' }, white: { color: '#ffffff' } } })
  const { root, group, box, cycle, bob } = k
  root.pivot = [-11, 27, 1]
  root.rotation = [0, -60, 0]
  let parent = root
  for (let i = 0; i < 9; i++) {
    const z = 1 + i * 2.3, size = 2.9 - i * .15
    const segment = group('body_segment_' + i, parent, [-11, 27, z], [2 * Math.sin(i * .6), 5 * Math.sin(i * .8), 0])
    box(segment, segment.name + '_scales', [-11 - size / 2, 27 - size / 2, z - .35], [size, size, 2.9], 'scales')
    for (let plate = 0; plate < 3; plate++) box(segment, `${segment.name}_belly_plate_${plate}`, [-11 - size * .32, 27 - size / 2 - .12, z - .25 + plate * .9], [size * .64, .3, .78], 'belly')
    box(segment, segment.name + '_dorsal_plate', [-11 - size * .34, 27 + size / 2 - .06, z + .35], [size * .68, .28, 1.65], 'ridge')
    box(segment, segment.name + '_spike', [-11.24, 27 + size / 2, z + .7], [.48, .7, .85], 'horn')
    box(segment, segment.name + '_spike_tip', [-11.13, 27 + size / 2 + .65, z + .95], [.26, .5, .5], 'belly')
    for (const sign of [-1, 1]) for (let plate = 0; plate < 2; plate++) box(segment, `${segment.name}_side_plate_${sign}_${plate}`, [-11 + sign * (size / 2 + .035) - .1, 27 + size * .04, z + plate * 1.25], [.2, size * .34, .95], 'ridge')
    cycle(segment, 'rotation', t => [5 * Math.sin((t - i * .07) * Math.PI * 2), 8 * Math.sin((t - i * .07) * Math.PI * 2), 0])
    if (i === 1 || i === 4) for (const sign of [-1, 1]) {
      box(segment, `${segment.name}_leg_${sign}`, [-11 + sign * (size / 2 + .6) - .4, 24.2, z + .2], [.8, 2, .8], 'scales', { pivot: [-11 + sign * size / 2, 27, z], rotation: [0, 0, sign * 22] })
      box(segment, `${segment.name}_paw_${sign}`, [-11 + sign * (size / 2 + .8) - .55, 24, z - .2], [1.1, .5, 1.1], 'scales')
      for (let toe = 0; toe < 3; toe++) box(segment, `${segment.name}_claw_${sign}_${toe}`, [-11 + sign * (size / 2 + .8) - .5 + toe * .35, 24.05, z - .55], [.23, .3, .6], 'belly')
    }
    parent = segment
  }
  const head = group('dragon_head', root, [-11, 27.5, -.8])
  box(head, 'skull', [-13.1, 26.2, -3.2], [4.2, 3.4, 3.6], 'scales')
  box(head, 'forehead_crest', [-12.5, 29.45, -2.9], [3, .45, 2.6], 'ridge')
  box(head, 'muzzle', [-12.6, 25.9, -5.3], [3.2, 1.7, 2.4], 'belly')
  box(head, 'upper_snout', [-12.45, 27.3, -5], [2.9, .65, 2.1], 'scales')
  box(head, 'mouth_shadow', [-12.65, 26.25, -5.38], [3.3, .22, 1.65], 'eyes')
  box(head, 'lower_jaw', [-12.4, 25.75, -5.2], [2.8, .45, 2.1], 'belly')
  box(head, 'chin_beard', [-11.45, 24.8, -4.55], [.9, 1.1, .5], 'horn')
  for (const sign of [-1, 1]) {
    box(head, 'cheek_' + sign, [-11 + sign * 2 - .35, 26.4, -1.9], [.7, 1.7, 1.6], 'ridge')
    box(head, 'eye_socket_' + sign, [-11 + sign * 2.13 - .2, 27.25, -2.95], [.4, 1.1, 1.6], 'eyes')
    box(head, 'eye_' + sign, [-11 + sign * 2.18 - .21, 27.45, -2.8], [.42, .65, 1.15], 'glow')
    box(head, 'pupil_' + sign, [-11 + sign * 2.22 - .22, 27.45, -2.42], [.44, .65, .25], 'eyes')
    box(head, 'brow_' + sign, [-11 + sign * 2.05 - .35, 28.1, -3], [.7, .42, 1.8], 'scales', { pivot: [-11 + sign * 2.05, 28.1, -2.2], rotation: [-12, 0, 0] })
    box(head, 'nostril_' + sign, [-11 + sign * .85 - .2, 27.6, -5.08], [.4, .3, .16], 'eyes')
    box(head, 'horn_' + sign, [-11 + sign * 1.35 - .35, 29.2, -1.5], [.7, 1.9, .8], 'horn', { pivot: [-11 + sign * 1.35, 29.2, -1], rotation: [-28, 0, -sign * 18] })
    box(head, 'horn_tip_' + sign, [-11 + sign * 1.95 - .2, 30.7, -.5], [.4, 1.6, .45], 'belly', { pivot: [-11 + sign * 1.95, 30.7, -.3], rotation: [-32, 0, sign * 20] })
    box(head, 'antler_branch_' + sign, [-11 + sign * 1.7 - .2, 30.1, -.3], [.4, .4, 1.5], 'horn')
    box(head, 'antler_tine_' + sign, [-11 + sign * 1.7 - .15, 30.15, .8], [.3, .9, .35], 'belly')
    box(head, 'whisker_' + sign, [-11 + sign * 1.9 - .15, 26.1, -6.4], [.3, .3, 2.9], 'belly', { pivot: [-11 + sign * 1.5, 26.1, -4], rotation: [0, sign * 35, 0] })
  }
  const tail = group('tail_flame', parent, [-11, 27, 22])
  for (const sign of [-1, 0, 1]) box(tail, 'tail_light_' + sign, [-11 + sign * .6 - .3, 26.6, 21.7], [.6, .8, sign ? 2.3 : 3.4], 'glow', { pivot: [-11, 27, 22], rotation: [0, sign * 18, 0] })
  bob(root, .45)
  cycle(head, 'rotation', t => [3 * Math.sin(t * Math.PI * 2), 8 * Math.sin(t * Math.PI * 2), 0])
  for (const bone of k.m.bones) {
    bone.pivot[0] -= 3
    for (const cube of bone.cubes) {
      cube.origin[0] -= 3
      if (cube.pivot) cube.pivot[0] -= 3
    }
  }
  return k.finish()
}
