const surfaces = {
  scales: ['99cddc99', '7bffffb7', '667cc766', 'b779977b', 'fdc99cdf', 'bffffffb', '77bccb77', '66899866'],
  cloth: ['abcddcba', 'bcdeedcb', 'ccdeeccb', 'bcdddcba', 'abccdcba', '9abcdb99', '89accb98', '789bb987'],
  fur: ['cfeffcfd', 'effdfeef', 'dfefdfed', 'fdfefefd', 'dedefded', 'cddcddcd', 'bcddcbcd', '9bcbbcba'],
  snow: ['effffffe', 'ffffffff', 'feffefff', 'efffeffe', 'deffedff', 'cdeffdde', 'bccdeecd', '9abbccba'],
  metal: ['cffffffe', 'bdeffedc', 'aacddcba', '9abccb99', '99abba99', '889aa988', '77999877', '66788766'],
  wax: ['efffffee', 'deffdfed', 'cdeffdcd', 'bdeffccb', 'bcdefcbb', 'bbdedbbb', 'aabcdbba', '99abbaa9'],
  cookie: ['cddccddc', 'dfddceec', 'cdeedddc', 'bcdddcbd', 'cddbdcdd', 'bcddcdcb', 'abcbccba', '89abbaa9'],
  paper: ['effffffe', 'deeffeed', 'ddeeeedd', 'ccddddcc', 'bbcddcbb', 'aabbcbaa', '9aabbba9', '899aaa98'],
}

export function modelKit({ Model, paintedTexture }, { id, title, slot, attachment = 'body', length = 4, channels, materials, collections = [] }) {
  const m = new Model(id, title, slot, slot, attachment, length)
  m.channels = channels.map(([label, color]) => ({ label, default: color }))
  m.collections = collections
  const entries = Object.entries(materials), layers = new Map(), paintings = []
  const root = m.bone(attachment, null, attachment === 'head' ? [0, 24, 0] : attachment === 'body' ? [0, 24, 0] : [0, 0, 0])
  const group = (name, parent = root, pivot = [0, 24, 0], rotation = [0, 0, 0]) => m.bone(name, parent.name, pivot, rotation)
  const owner = (parent, material) => {
    const channel = materials[material].channel
    if (channel === undefined) return parent
    const key = `${channel}_${parent.name}`
    if (!layers.has(key)) layers.set(key, m.bone('color_' + key, parent.name, [...parent.pivot]))
    return layers.get(key)
  }
  const uv = (material, face) => {
    const index = entries.findIndex(([name]) => name === material)
    if (index < 0) throw new Error('Unknown material: ' + material)
    const top = face === 'up' ? 0 : face === 'down' ? 4 : 0
    return { uv: [index % 8 * 8, Math.floor(index / 8) * 8 + top], uv_size: [8, face === 'up' || face === 'down' ? 4 : 8] }
  }
  const box = (parent, name, origin, size, material, options = {}) => {
    const bone = owner(parent, material)
    bone.cubes.push({ name, origin, size, uv: Object.fromEntries(['north', 'south', 'east', 'west', 'up', 'down'].map(face => [face, uv(material, face)])), ...options })
  }
  const sheet = (parent, name, origin, size, material, region, options = {}) => {
    owner(parent, material).cubes.push({ name, origin, size: [size[0], size[1], 0], uv: { south: { uv: [region[0], region[1]], uv_size: [region[2], region[3]] } }, ...options })
  }
  const cycle = (bone, channel, value, samples = 32) => m.animate(bone, channel, Array.from({ length: samples + 1 }, (_, i) => [i / samples * length, value(i / samples)]))
  const bob = (bone, amount = .35, phase = 0) => cycle(bone, 'position', t => [0, amount * Math.sin((t + phase) * Math.PI * 2), 0])
  const finish = () => {
    m.texture = paintedTexture(put => {
      entries.forEach(([, material], index) => {
        const hex = material.color ?? '#ffffff'
        const rgb = hex.match(/\w\w/g).map(value => parseInt(value, 16))
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
          const pattern = surfaces[material.surface]
          const relief = pattern ? parseInt(pattern[y][x], 16) / 15 : material.glow ? 1 : 1 - y * .035
          const shade = (material.shade ?? 1) * relief
          const color = '#' + rgb.map(value => Math.round(value * shade).toString(16).padStart(2, '0')).join('')
          put(index % 8 * 8 + x, Math.floor(index / 8) * 8 + y, color, material.glow === true)
        }
      })
      for (const paint of paintings) paint(put)
    })
    return m
  }
  return { m, root, group, box, sheet, cycle, bob, finish, paintings }
}
