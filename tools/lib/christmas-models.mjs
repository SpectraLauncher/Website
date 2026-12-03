import { modelKit } from './model-kit.mjs'

const christmas = ['christmas']
const ink = { color: '#18202a' }, white = { color: '#ffffff' }

export function santaHat(api) {
  const k = modelKit(api, { id: 'santa_hat', title: 'Santa hat', slot: 'head', collections: christmas, channels: [['Fabric', '#cf3146'], ['Fur', '#fff6e6']], materials: { cloth: { channel: 0, surface: 'cloth' }, fur: { channel: 1, surface: 'fur' } } })
  const { root, group, box, cycle } = k
  for (const [name, origin, size] of [['front_fur', [-4.7, 31.7, -4.7], [9.4, 1.8, 1.1]], ['back_fur', [-4.7, 31.7, 3.6], [9.4, 1.8, 1.1]], ['left_fur', [-4.7, 31.7, -3.6], [1.1, 1.8, 7.2]], ['right_fur', [3.6, 31.7, -3.6], [1.1, 1.8, 7.2]]]) box(root, name, origin, size, 'fur')
  const hat = group('hat_fabric', root, [0, 33, 0])
  box(hat, 'fabric_base', [-4.1, 33, -4.1], [8.2, 2.8, 8.2], 'cloth')
  box(hat, 'fabric_taper', [-3.35, 35.6, -3.35], [6.7, 2.4, 6.7], 'cloth')
  const fold = group('folded_tip', hat, [1.2, 37, 0], [0, 0, -42])
  box(fold, 'tip_upper', [-.8, 36.8, -2.6], [4, 4.7, 5.2], 'cloth')
  const tip = group('hanging_tip', fold, [1.2, 40.7, 0], [0, 0, -68])
  box(tip, 'tip_lower', [.05, 40.5, -1.6], [2.3, 3.2, 3.2], 'cloth')
  box(tip, 'pom_center', [-.3, 43.1, -1.5], [3, 2.5, 3], 'fur')
  box(tip, 'pom_soft_edge', [-.55, 43.6, -1.15], [3.5, 1.5, 2.3], 'fur')
  cycle(fold, 'rotation', t => [2 * Math.sin(t * Math.PI * 2), 0, 3 * Math.sin(t * Math.PI * 2)])
  cycle(tip, 'rotation', t => [0, 0, 5 * Math.sin((t - .12) * Math.PI * 2)])
  return k.finish()
}

export function snowman(api) {
  const k = modelKit(api, { id: 'snowman_companion', title: 'Snowman companion', slot: 'companion', attachment: 'snowman', collections: christmas, channels: [['Snow', '#effaff'], ['Scarf', '#d7374b'], ['Carrot', '#f79832']], materials: { snow: { channel: 0, surface: 'snow' }, scarf: { channel: 1, surface: 'cloth' }, carrot: { channel: 2, surface: 'wax' }, coal: ink, twig: { color: '#78533d' }, hat: { color: '#263440' } } })
  const { root, group, box, cycle, bob } = k
  root.pivot = [-11, 25, 0]
  box(root, 'snow_bottom', [-14, 23.1, -2.5], [6, 3.3, 5], 'snow')
  box(root, 'snow_bottom_round_base', [-13.5, 22.5, -2], [5, .6, 4], 'snow')
  box(root, 'snow_bottom_round_top', [-13.5, 26.4, -2], [5, .6, 4], 'snow')
  box(root, 'snow_body', [-13.4, 27.1, -2], [4.8, 2.8, 4], 'snow')
  box(root, 'snow_body_round_base', [-13, 26.6, -1.6], [4, .5, 3.2], 'snow')
  box(root, 'snow_body_round_top', [-13, 29.9, -1.6], [4, .5, 3.2], 'snow')
  const head = group('snowman_head', root, [-11, 30, 0])
  box(head, 'snow_head', [-13.1, 30.4, -2], [4.2, 2.9, 4], 'snow')
  box(head, 'snow_head_round_top', [-12.7, 33.3, -1.6], [3.4, .4, 3.2], 'snow')
  box(head, 'snow_head_round_bottom', [-12.7, 30, -1.6], [3.4, .4, 3.2], 'snow')
  for (const x of [-12.05, -10.35]) box(head, 'eye_' + x, [x, 32, -2.15], [.5, .5, .25], 'coal')
  box(head, 'carrot_base', [-11.4, 31, -3.1], [.8, .8, 1.3], 'carrot')
  box(head, 'carrot_tip', [-11.23, 31.17, -3.8], [.46, .46, .8], 'carrot')
  for (const y of [24, 26, 28]) box(root, 'coal_button_' + y, [-11.2, y, -2.6], [.45, .45, .3], 'coal')
  box(root, 'scarf_wrap', [-13.55, 29.5, -2.15], [5.1, 1, 4.3], 'scarf')
  const scarf = group('scarf_end', root, [-9.7, 29.8, -2.2])
  box(scarf, 'scarf_tail', [-10.2, 26.1, -2.45], [1.1, 3.8, .5], 'scarf')
  const hat = group('top_hat', head, [-11, 33.6, 0])
  box(hat, 'hat_brim', [-13.6, 33.6, -2.6], [5.2, .5, 5.2], 'hat')
  box(hat, 'hat_crown', [-12.55, 34, -1.55], [3.1, 2.6, 3.1], 'hat')
  box(hat, 'hat_ribbon', [-12.6, 34.3, -1.6], [3.2, .6, 3.2], 'scarf')
  for (const sign of [-1, 1]) {
    const arm = group('twig_arm_' + sign, root, [-11 + sign * 2, 28, 0], [0, 0, sign * -30])
    box(arm, 'twig_' + sign, [-11 + (sign > 0 ? 1.8 : -4.8), 27.8, -.2], [3, .4, .4], 'twig')
    cycle(arm, 'rotation', t => [0, 0, sign * 8 * Math.sin(t * Math.PI * 2)])
  }
  k.m.styles = [{ id: 'festive', label: 'With top hat' }, { id: 'simple', label: 'Without top hat', hide: ['top_hat'] }]
  bob(root, .3)
  cycle(root, 'scale', () => [.8, .8, .8])
  cycle(head, 'rotation', t => [0, 8 * Math.sin(t * Math.PI * 2), 0])
  cycle(scarf, 'rotation', t => [5 * Math.sin(t * Math.PI * 2), 0, 0])
  return k.finish()
}

export function reindeer(api) {
  const k = modelKit(api, { id: 'reindeer_companion', title: 'Shoulder reindeer', slot: 'companion', attachment: 'body', collections: christmas, channels: [['Coat', '#a16b46'], ['Antlers & muzzle', '#e7ca94'], ['Scarf', '#319d76'], ['Nose', '#fb424b']], materials: { coat: { channel: 0, surface: 'fur' }, antler: { channel: 1, surface: 'wax' }, scarf: { channel: 2, surface: 'cloth' }, nose: { channel: 3, glow: true }, eyes: ink, hooves: { color: '#463c36' } } })
  const { root, group, box, cycle } = k
  const deer = group('reindeer', root, [-6.5, 23.8, .2], [0, -12, 0])
  box(deer, 'body_coat', [-8.2, 24.9, -1.6], [3.4, 2.8, 4.3], 'coat')
  for (const x of [-7.8, -5.9]) for (const z of [-1, 1.7]) {
    box(deer, `leg_${x}_${z}`, [x, 23.7, z], [.8, 1.6, .9], 'coat')
    box(deer, `hoof_${x}_${z}`, [x - .05, 23.6, z - .05], [.9, .45, 1], 'hooves')
  }
  const head = group('reindeer_head', deer, [-6.5, 27.5, -1.2])
  box(head, 'head_coat', [-7.85, 27.1, -3.4], [2.7, 2.7, 2.8], 'coat')
  box(head, 'muzzle', [-7.55, 27, -4.3], [2.1, 1.25, 1.1], 'antler')
  for (const x of [-7.9, -5.4]) box(head, 'eye_' + x, [x, 28.5, -2.7], [.3, .45, .6], 'eyes')
  for (const sign of [-1, 1]) {
    box(head, 'ear_' + sign, [-6.5 + sign * 1.7 - .3, 29.1, -1.65], [.6, 1, 1.2], 'coat', { pivot: [-6.5 + sign * 1.2, 29, -1], rotation: [0, 0, -sign * 36] })
    const antler = group('antler_' + sign, head, [-6.5 + sign * .85, 29.7, -1.7])
    box(antler, 'antler_stem_' + sign, [-6.5 + sign * .85 - .2, 29.7, -1.9], [.4, 2.8, .4], 'antler')
    box(antler, 'antler_branch_' + sign, [-6.5 + sign * 1.1 - .5, 31.1, -1.9], [1, .4, .4], 'antler')
    box(antler, 'antler_tine_' + sign, [-6.5 + sign * 1.5 - .15, 31.1, -1.9], [.3, 1.1, .4], 'antler')
  }
  box(deer, 'scarf', [-8.3, 26.6, -1.8], [3.6, .7, 1.3], 'scarf')
  const nose = group('glowing_nose', head, [-6.5, 27.8, -4.5])
  box(nose, 'nose', [-6.9, 27.45, -4.75], [.8, .7, .6], 'nose')
  const tail = group('deer_tail', deer, [-6.5, 26.7, 2.6])
  box(tail, 'tail', [-6.9, 26.5, 2.4], [.8, 1.1, 1.3], 'antler')
  cycle(head, 'rotation', t => [3 * Math.sin(t * Math.PI * 2), 9 * Math.sin(t * Math.PI * 2), 0])
  cycle(tail, 'rotation', t => [0, 14 * Math.sin(t * Math.PI * 4), 0])
  k.m.styles = [{ id: 'rudolph', label: 'Glowing nose' }, { id: 'natural', label: 'Natural nose', hide: ['glowing_nose'] }]
  box(head, 'natural_nose', [-6.85, 27.5, -4.55], [.7, .6, .25], 'hooves')
  for (const bone of k.m.bones) {
    bone.pivot[0] *= -1
    if (bone !== root) bone.pivot[2] -= 2
    if (bone.rotation) { bone.rotation[1] *= -1; bone.rotation[2] *= -1 }
    for (const cube of bone.cubes) {
      cube.origin[0] = -cube.origin[0] - cube.size[0]
      cube.origin[2] -= 2
      if (cube.pivot) { cube.pivot[0] *= -1; cube.pivot[2] -= 2 }
      if (cube.rotation) { cube.rotation[1] *= -1; cube.rotation[2] *= -1 }
    }
    for (const point of Object.values(k.m.tracks[bone.name]?.rotation ?? {})) { point[1] *= -1; point[2] *= -1 }
  }
  return k.finish()
}

export function candleAura(api) {
  const k = modelKit(api, { id: 'candle_aura', title: 'Candlelight aura', slot: 'aura', length: 10, collections: christmas, channels: [['Wax', '#f5e8c1'], ['Holders', '#d6a64c'], ['Flames', '#ffbc68']], materials: { wax: { channel: 0, surface: 'wax' }, gold: { channel: 1, surface: 'metal' }, flame: { channel: 2, glow: true }, core: { color: '#fff8d5', glow: true }, wick: ink } })
  const { root, group, box, cycle } = k
  k.m.allowOutline = false
  const orbit = group('candle_orbit', root, [0, 0, 0])
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, x = Math.cos(a) * 11.5, z = Math.sin(a) * 11.5, y = 5.5 + (i % 3) * 2.2
    const candle = group('candle_' + i, orbit, [x, y, z])
    box(candle, 'holder_' + i, [x - 1.3, y - .4, z - 1.3], [2.6, .5, 2.6], 'gold')
    box(candle, 'wax_' + i, [x - .8, y, z - .8], [1.6, 3.2 + i % 2, 1.6], 'wax')
    box(candle, 'wax_drip_' + i, [x - .95, y + 1.4, z - .9], [.35, 1.2, .4], 'wax')
    const top = y + 3.2 + i % 2
    box(candle, 'wick_' + i, [x - .12, top, z - .12], [.24, .45, .24], 'wick')
    const flame = group('flame_' + i, candle, [x, top + .4, z])
    box(flame, 'flame_body_' + i, [x - .45, top + .3, z - .45], [.9, 1.2, .9], 'flame')
    box(flame, 'flame_tip_' + i, [x - .22, top + 1.4, z - .22], [.44, .7, .44], 'flame')
    box(flame, 'flame_core_' + i, [x - .23, top + .32, z - .48], [.46, .65, .12], 'core')
    cycle(candle, 'position', t => [0, .45 * Math.sin((t * 2 + i / 6) * Math.PI * 2), 0])
    cycle(flame, 'scale', t => [1 + .07 * Math.sin((t * 8 + i / 6) * Math.PI * 2), .9 + .16 * Math.sin((t * 8 + i / 6) * Math.PI * 2), 1])
  }
  cycle(orbit, 'rotation', t => [0, 360 * t, 0])
  return k.finish()
}

export function giftBackpack(api) {
  const k = modelKit(api, { id: 'gift_backpack', title: 'Present backpack', slot: 'back', collections: christmas, channels: [['Wrapping', '#c83c52'], ['Ribbon', '#edcc6d'], ['Small present', '#338c6c']], materials: { paper: { channel: 0, surface: 'cloth' }, ribbon: { channel: 1, surface: 'metal' }, green: { channel: 2, surface: 'cloth' }, straps: { color: '#57443d' } } })
  const { root, group, box, cycle } = k
  const gift = group('present_stack', root, [0, 19, 3])
  for (const x of [-2.7, 2]) box(gift, 'strap_' + x, [x, 13.5, 2.05], [.7, 9.5, 1], 'straps')
  box(gift, 'large_present', [-4, 13.5, 3], [8, 8, 5], 'paper')
  box(gift, 'front_ribbon', [-.6, 13.4, 8.01], [1.2, 8.2, .2], 'ribbon')
  box(gift, 'cross_ribbon', [-4.1, 17, 8], [8.2, 1, .22], 'ribbon')
  box(gift, 'top_ribbon', [-.6, 21.5, 3], [1.2, .2, 5.2], 'ribbon')
  box(gift, 'small_present', [-2.4, 21.7, 3.5], [4.8, 3.6, 4], 'green')
  box(gift, 'small_ribbon', [-.35, 21.7, 7.5], [.7, 3.6, .2], 'ribbon')
  const bow = group('gift_bow', gift, [0, 25.3, 5.5])
  for (const sign of [-1, 1]) box(bow, 'bow_loop_' + sign, [sign < 0 ? -2.1 : .2, 25.1, 5.2], [1.9, 1, .6], 'ribbon', { pivot: [0, 25.3, 5.5], rotation: [0, 0, sign * 24] })
  box(bow, 'bow_knot', [-.4, 25.1, 4.9], [.8, .8, 1.2], 'ribbon')
  cycle(bow, 'rotation', t => [3 * Math.sin(t * Math.PI * 2), 0, 2 * Math.sin(t * Math.PI * 2)])
  return k.finish()
}

export function candyCane(api) {
  const k = modelKit(api, { id: 'candy_cane_staff', title: 'Candy cane staff', slot: 'back', collections: christmas, channels: [['Candy stripes', '#d62d45'], ['Sugar', '#fff4df'], ['Bow', '#338f69']], materials: { red: { channel: 0, surface: 'wax' }, sugar: { channel: 1, surface: 'wax' }, bow: { channel: 2, surface: 'cloth' } } })
  const { root, group, box, cycle } = k
  const cane = group('candy_cane', root, [0, 20, 4], [0, 0, -24])
  for (let i = 0; i < 13; i++) box(cane, 'candy_stripe_' + i, [-.9, 7 + i * 1.7, 3.1], [1.8, 1.7, 1.8], i % 2 ? 'red' : 'sugar')
  for (const [i, x, y] of [[0, .5, 29.1], [1, 1.9, 29.7], [2, 3.3, 29.1], [3, 4.1, 27.7], [4, 4.1, 26.1]]) box(cane, 'hook_stripe_' + i, [x, y, 3.1], [1.8, 1.7, 1.8], i % 2 ? 'sugar' : 'red')
  const bow = group('cane_bow', cane, [0, 23, 4.1])
  for (const sign of [-1, 1]) box(bow, 'bow_' + sign, [sign < 0 ? -3.1 : .25, 22.3, 4.7], [2.85, 1.7, .6], 'bow', { pivot: [0, 23, 4.9], rotation: [0, 0, sign * 25] })
  box(bow, 'bow_knot', [-.5, 22.3, 4.6], [1, 1.2, .9], 'bow')
  cycle(bow, 'rotation', t => [0, 0, 3 * Math.sin(t * Math.PI * 2)])
  return k.finish()
}

export function gingerbread(api) {
  const k = modelKit(api, { id: 'gingerbread_companion', title: 'Gingerbread friend', slot: 'companion', attachment: 'gingerbread', collections: christmas, channels: [['Cookie', '#bd824d'], ['Icing', '#fff2d6'], ['Buttons', '#d82e49']], materials: { cookie: { channel: 0, surface: 'cookie' }, icing: { channel: 1, surface: 'wax' }, red: { channel: 2 }, eyes: ink } })
  const { root, group, box, cycle, bob } = k
  root.pivot = [-11, 27, 0]
  box(root, 'cookie_body', [-12.5, 23.8, -.7], [3, 4.1, 1.4], 'cookie')
  box(root, 'cookie_head', [-13, 27.6, -.8], [4, 3.4, 1.6], 'cookie')
  for (const x of [-12.2, -10.3]) box(root, 'eye_' + x, [x, 29.5, -.95], [.5, .5, .2], 'eyes')
  box(root, 'icing_smile', [-11.8, 28.4, -.95], [1.6, .25, .2], 'icing')
  for (const y of [25.1, 26.5]) box(root, 'button_' + y, [-11.3, y, -.95], [.6, .6, .25], 'red')
  for (const sign of [-1, 1]) {
    const arm = group('cookie_arm_' + sign, root, [-11 + sign * 1.3, 26.7, 0], [0, 0, sign * 24])
    box(arm, 'arm_' + sign, [-11 + sign * 1.9 - .7, 24.8, -.65], [1.4, 2.4, 1.3], 'cookie')
    box(arm, 'cuff_icing_' + sign, [-11 + sign * 1.9 - .7, 25.1, -.76], [1.4, .3, .2], 'icing')
    box(root, 'leg_' + sign, [-11 + sign * .9 - .6, 21.6, -.65], [1.2, 2.6, 1.3], 'cookie')
    box(root, 'ankle_icing_' + sign, [-11 + sign * .9 - .65, 22.1, -.76], [1.3, .3, .2], 'icing')
    cycle(arm, 'rotation', t => [0, 0, sign * 14 * Math.sin((t + (sign > 0 ? .25 : 0)) * Math.PI * 2)])
  }
  bob(root, .4)
  return k.finish()
}

export function christmasWings({ Model }) {
  const m = new Model('christmas_wings', 'Christmas wings', 'back', 'back', 'body', 5)
  m.collections = christmas
  m.tags = ['limited', 'seasonal']
  m.allowOutline = false
  m.channels = [['Needles', '#257b48'], ['Baubles & bow', '#cf3044'], ['Snow', '#f2f6ec'], ['Branches & fittings', '#c9b57e']].map(([label, color]) => ({ label, default: color }))
  m.styles = [{ id: 'branches', label: 'Branches & baubles', hide: ['bow', 'bell_r'] }, { id: 'festive', label: 'With bow & bells' }]
  return m
}

export const christmasModels = api => [santaHat(api), snowman(api), reindeer(api), candleAura(api), giftBackpack(api), candyCane(api), gingerbread(api), christmasWings(api)]
