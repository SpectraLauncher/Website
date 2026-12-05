import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'
import { parseAnimation, parseGeometry, poseBone, channelMap, bakeTints } from '../../app/lib/decorations/bedrock'
import { catalogPose, decorationRenderFaces, renderCatalogDecoration, trimCatalogRender, type CatalogRenderSource } from '../../app/lib/decorations/catalogRender'
import type { Texture } from '../../app/utils/mc/skinRender'
import { filterDecorations, type Decoration } from '../../shared/utils/decorations'

const root = 'creator-examples/blockbench'
const manifest = JSON.parse(readFileSync(root + '/manifest.json', 'utf8'))
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
async function texture(bytes: Buffer): Promise<Texture> {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height }
}
const png = (result: { data: Uint8ClampedArray, width: number, height: number }) => sharp(Buffer.from(result.data), { raw: { width: result.width, height: result.height, channels: 4 } }).png().toBuffer()

describe('editable creator examples', () => {
  it('keeps the Christmas wing hinges and solid baubles together, with an optional centre ornament', async () => {
    const directory = root + '/christmas_wings/export/'
    const geometry = json(directory + 'geometry.json'), bones = geometry['minecraft:geometry'][0].bones
    expect(bones[0].name).toBe('body')
    for (const side of ['left', 'right']) {
      expect(bones.find((bone: any) => bone.name === 'wing_' + side).pivot[1]).toBe(18)
      expect(bones.find((bone: any) => bone.name === 'branch_' + side + '_middle').parent).toBe('branch_' + side + '_inner')
      expect(bones.find((bone: any) => bone.name === 'branch_' + side + '_outer').parent).toBe('branch_' + side + '_middle')
    }
    const baubles = bones.flatMap((bone: any) => bone.cubes ?? []).filter((cube: any) => /^bauble_.*_0$/.test(cube.name))
    expect(baubles).toHaveLength(12)
    expect(baubles.every((cube: any) => cube.size.every((value: number) => value > 0))).toBe(true)
    expect(manifest.models.find((model: any) => model.id === 'christmas_wings').allowOutline).toBe(false)
    const animation = parseAnimation(json(directory + 'animations.json'), 'idle')!
    expect(animation.length).toBe(5)
    expect(poseBone(animation, 'wing_left', 0)!.rotation).not.toEqual(poseBone(animation, 'wing_left', 2)!.rotation)
    const source = { slot: 'back', files: { 'geometry.json': geometry, 'variants.json': json(directory + 'variants.json') }, textures: { 'texture.png': await texture(readFileSync(directory + 'texture.png')) } }
    expect(decorationRenderFaces(source, catalogPose('back')).length).toBeLessThan(decorationRenderFaces({ ...source, variant: 'festive' }, catalogPose('back')).length)
  })
  it('retains painted highlights and shadows when recoloring the new solid models', async () => {
    for (const item of manifest.models.filter((model: any) => model.collections?.length && model.id !== 'runic_sigil' && model.category !== 'cape')) {
      const directory = root + '/' + item.id + '/export/'
      const image = await texture(readFileSync(directory + 'texture.png'))
      const ownership = channelMap(parseGeometry(json(directory + 'geometry.json')), image.width, image.height)
      const levels = new Set<number>()
      for (let pixel = 0; pixel < ownership.map.length; pixel++) if (ownership.map[pixel] === 0 && image.data[pixel * 4 + 3]) levels.add(image.data[pixel * 4]!)
      expect(levels.size, item.id).toBeGreaterThanOrEqual(6)
      expect(Math.max(...levels) - Math.min(...levels), item.id).toBeGreaterThan(60)
      const tinted = new Uint8ClampedArray(image.data)
      bakeTints(tinted, ownership.map, ['#80c0ff'])
      const tintedLevels = new Set<number>()
      for (let pixel = 0; pixel < ownership.map.length; pixel++) if (ownership.map[pixel] === 0 && tinted[pixel * 4 + 3]) tintedLevels.add(tinted[pixel * 4 + 2]!)
      expect(tintedLevels.size, item.id).toBe(levels.size)
    }
  })
  it('keeps candle flames on six separately floating holders in one orbit', () => {
    const bones = json(root + '/candle_aura/export/geometry.json')['minecraft:geometry'][0].bones
    const candles = bones.filter((bone: any) => /^candle_\d$/.test(bone.name))
    expect(candles).toHaveLength(6)
    for (const [i, candle] of candles.entries()) {
      expect(candle.parent).toBe('candle_orbit')
      expect(Math.hypot(candle.pivot[0], candle.pivot[2])).toBeCloseTo(11.5)
      expect(bones.find((bone: any) => bone.name === 'flame_' + i).parent).toBe(candle.name)
    }
    const animation = parseAnimation(json(root + '/candle_aura/export/animations.json'), 'idle')!
    expect(poseBone(animation, 'candle_orbit', 5)!.rotation[1]).toBeCloseTo(Math.PI)
    expect(poseBone(animation, 'candle_0', 1)!.position).not.toEqual(poseBone(animation, 'candle_1', 1)!.position)
  })
  it('animates six turning pages and a connected chain of nine dragon segments', () => {
    const book = json(root + '/arcane_grimoire/export/geometry.json')['minecraft:geometry'][0].bones
    const pages = book.filter((bone: any) => /^(left|right)_cover_turning_page_\d$/.test(bone.name))
    expect(pages).toHaveLength(6)
    expect(pages.every((bone: any) => bone.parent === 'book' && bone.pivot[0] === 0)).toBe(true)
    const rootBone = book.find((bone: any) => bone.name === 'grimoire')
    expect(rootBone.pivot).toEqual([0, 16, -7.5])
    expect(rootBone.rotation).toEqual([0, 180, 0])
    expect(book.find((bone: any) => bone.name === 'book').rotation).toEqual([-62, 0, 0])
    const animation = parseAnimation(json(root + '/arcane_grimoire/export/animations.json'), 'idle')!
    expect(poseBone(animation, pages[0].name, 1)!.rotation).not.toEqual(poseBone(animation, pages[1].name, 1)!.rotation)
    const dragon = json(root + '/celestial_dragon/export/geometry.json')['minecraft:geometry'][0].bones
    for (let i = 0; i < 9; i++) expect(dragon.find((bone: any) => bone.name === 'body_segment_' + i).parent).toBe(i ? 'body_segment_' + (i - 1) : 'dragon')
  })
  it('finds Christmas and Arcana items by bundle in the order the bundle lists them, and by tag', () => {
    const items = manifest.models.map((model: any, i: number) => ({ id: 'project-' + i, projectId: 'project-' + i, slug: model.id, title: model.title, summary: '', slot: model.websiteSlot, priceMinor: 0, currency: 'EUR', tags: model.collections?.includes('christmas') ? ['seasonal'] : [] })) as Decoration[]
    const bundle = (name: string) => ({ id: name, slug: name, title: name, summary: '', items: manifest.models.flatMap((model: any, i: number) => model.collections?.includes(name) ? ['project-' + i] : []).reverse() })
    expect(filterDecorations(items, { bundle: bundle('christmas') })).toHaveLength(9)
    expect(filterDecorations(items, { bundle: bundle('arcana') }).map(item => item.projectId)).toEqual(bundle('arcana').items)
    expect(filterDecorations(items, { category: 'aura', bundle: bundle('christmas') }).map(item => item.slug)).toEqual(['candle_aura'])
    expect(filterDecorations(items, { tag: 'seasonal' })).toHaveLength(9)
    expect(filterDecorations(items, { tag: 'limited' })).toHaveLength(0)
  })
  it('builds dragon wings with a volumetric skeleton and three articulated sections on each side', () => {
    const bones = json(root + '/ender_dragon_wings/export/geometry.json')['minecraft:geometry'][0].bones
    const cubes = bones.flatMap((bone: any) => bone.cubes || [])
    expect(cubes.filter((cube: any) => cube.size.every((value: number) => value >= .9))).toHaveLength(12)
    expect(bones).toEqual(json('creator-examples/source-overrides/ender_dragon_wings/geometry.json')['minecraft:geometry'][0].bones.map((bone: any) => ({ ...bone, cubes: bone.cubes || [] })))
    for (const suffix of ['', '2']) {
      expect(bones.find((bone: any) => bone.name === 'middlewing' + suffix).parent).toBe('innerwingrotate' + suffix)
      expect(bones.find((bone: any) => bone.name === 'outerwing' + suffix).parent).toBe('middlewingrotate' + suffix)
    }
  })
  it('builds each butterfly from exactly four square planes with different painted patterns', () => {
    const patterns = new Set<string>()
    for (const id of ['blue_butterfly_wings', 'ember_butterfly_wings', 'monarch_butterfly_wings']) {
      const bones = json(root + '/' + id + '/export/geometry.json')['minecraft:geometry'][0].bones
      const cubes = bones.flatMap((bone: any) => bone.cubes || [])
      expect(cubes).toHaveLength(4)
      for (const cube of cubes) {
        expect(cube.size[0]).toBe(cube.size[1])
        expect(cube.size[2]).toBe(0)
        expect(Object.keys(cube.uv)).toEqual(['south'])
      }
      const hinges = bones.filter((bone: any) => bone.parent === 'body')
      expect(hinges).toHaveLength(4)
      expect(hinges.every((bone: any) => bone.pivot[1] === 17.5)).toBe(true)
      expect(manifest.models.find((model: any) => model.id === id).allowOutline).toBe(false)
      patterns.add(readFileSync(root + '/' + id + '/export/texture.png').toString('base64'))
    }
    expect(patterns.size).toBe(3)
  })
  it('gives the angel separate feathers and an optional outline without a halo', async () => {
    const folder = root + '/angel_wings/export/'
    const geometry = json(folder + 'geometry.json'), bones = geometry['minecraft:geometry'][0].bones
    expect(bones.some((bone: any) => /halo|^head$/.test(bone.name))).toBe(false)
    const channels = json(folder + 'channels.json')
    expect(channels.map((channel: any) => channel.label)).toEqual(['Feathers', 'Wing outline'])
    expect(json(folder + 'variants.json')[1].hide.sort()).toEqual(bones.filter((bone: any) => bone.name.startsWith('color_1_')).map((bone: any) => bone.name).sort())
    const tex = await texture(readFileSync(folder + 'texture.png'))
    const ownership = channelMap(parseGeometry(geometry), tex.width, tex.height)
    const original = new Uint8ClampedArray(tex.data), changed = new Uint8ClampedArray(original)
    bakeTints(changed, ownership.map, ['#ffffff', '#00ff00', '#ffffff', '#ffffff'])
    let outlinePixels = 0
    for (let pixel = 0; pixel < ownership.map.length; pixel++) {
      if (!original[pixel * 4 + 3]) continue
      if (ownership.map[pixel] === 1) { expect(changed[pixel * 4]).toBe(0); outlinePixels++ }
      else expect(changed.slice(pixel * 4, pixel * 4 + 4)).toEqual(original.slice(pixel * 4, pixel * 4 + 4))
    }
    expect(outlinePixels).toBeGreaterThan(50)
    expect(bones.filter((bone: any) => bone.name.startsWith('color_3_'))).toHaveLength(0)
    const source = { slot: 'back', files: { 'geometry.json': geometry, 'variants.json': json(folder + 'variants.json') }, textures: { 'texture.png': tex } }
    const outlined = decorationRenderFaces(source, catalogPose('back'))
    const plain = decorationRenderFaces({ ...source, variant: 'plain' }, catalogPose('back'))
    expect(outlined.length - plain.length).toBe(4)
  })
  it('attaches the redesigned wings below the head, with mirrored roots and articulated demon tips', () => {
    for (const id of ['fairy_wings', 'blossom_wings', 'demon_wings']) {
      const file = json(root + '/' + id + '/export/geometry.json')
      const bones = file['minecraft:geometry'][0].bones
      expect(bones[0].name).toBe('body')
      expect(manifest.models.find((model: any) => model.id === id).allowOutline).toBe(false)
      const anchors = bones.filter((bone: any) => /^(left|right)_(upper_|lower_)?wing$/.test(bone.name))
      expect(anchors.length).toBeGreaterThanOrEqual(2)
      expect(anchors.every((bone: any) => bone.parent === 'body' && bone.pivot[1] >= 16 && bone.pivot[1] <= 18)).toBe(true)
      const cubes = bones.flatMap((bone: any) => bone.cubes || [])
      expect(Math.max(...cubes.map((cube: any) => cube.origin[1] + cube.size[1]))).toBeLessThanOrEqual(33)
      const left = cubes.find((cube: any) => cube.name.startsWith('left_') && !cube.name.includes('dust'))
      expect(left.uv.south.uv[0]).toBeGreaterThanOrEqual(18)
    }
    const bones = json(root + '/demon_wings/export/geometry.json')['minecraft:geometry'][0].bones
    expect(bones.filter((bone: any) => /^(left|right)_forewing$/.test(bone.name))).toHaveLength(2)
    for (const side of ['left', 'right']) expect(Math.abs(bones.find((bone: any) => bone.name === side + '_forewing').rotation[1])).toBeGreaterThan(20)
  })
  it('animates twelve separate falling fairy-dust planes with staggered starts', () => {
    const file = json(root + '/fairy_wings/export/geometry.json')
    const bones = file['minecraft:geometry'][0].bones
    const dust = bones.filter((bone: any) => /^fairy_dust_/.test(bone.name))
    expect(dust).toHaveLength(12)
    const animation = parseAnimation(json(root + '/fairy_wings/export/animations.json'), 'idle')!
    const first = dust.find((bone: any) => bone.name === 'fairy_dust_left_1')
    expect(poseBone(animation, first.name, 1.5)!.position[1]).toBeLessThan(poseBone(animation, first.name, .5)!.position[1] - 2)
    expect(poseBone(animation, first.name, 0)!.scale[0]).toBe(0)
    expect(poseBone(animation, first.name, 1)!.scale[0]).toBeGreaterThan(.9)
    const initial = dust.map((bone: any) => poseBone(animation, bone.name, 0)!.position[1])
    expect(new Set(initial).size).toBeGreaterThan(6)
    for (const bone of dust) {
      const layer = bones.find((child: any) => child.parent === bone.name && child.name.startsWith('color_2_'))
      expect(layer.cubes[0].size[2]).toBe(0)
      expect(Object.keys(layer.cubes[0].uv)).toEqual(['south'])
    }
  })
  it('keeps the edited horns and removes the cuff from the enchanted arm', () => {
    const horns = json(root + '/devil_horns/export/geometry.json')['minecraft:geometry'][0].bones
    expect(horns.reduce((n: number, bone: any) => n + (bone.cubes?.length || 0), 0)).toBe(8)
    const arm = json(root + '/enchanted_arm/export/geometry.json')['minecraft:geometry'][0].bones
    expect(arm.some((bone: any) => /cuff/.test(bone.name))).toBe(false)
    expect(arm.reduce((n: number, bone: any) => n + (bone.cubes?.length || 0), 0)).toBe(12)
  })
  it('includes at least two distinct examples for every attachment category and a companion', () => {
    expect(manifest.models).toHaveLength(134)
    expect(new Set(manifest.models.map((model: any) => model.id)).size).toBe(134)
    for (const category of ['head', 'back', 'arms', 'particles']) expect(manifest.models.filter((model: any) => model.category === category).length).toBeGreaterThanOrEqual(2)
    expect(manifest.models.filter((model: any) => model.category === 'companion').length).toBeGreaterThanOrEqual(6)
  })
  for (const item of manifest.models) it(`validates the ${item.id} project, animation, textures and Spectra exports`, async () => {
    const directory = root + '/' + item.id
    const files: Record<string, any> = { 'geometry.json': json(directory + '/export/geometry.json'), 'animations.json': json(directory + '/export/animations.json'), 'texture.png': readFileSync(directory + '/export/texture.png').toString('base64'), 'emissive.png': readFileSync(directory + '/export/emissive.png').toString('base64') }
    if (existsSync(directory + '/export/variants.json')) files['variants.json'] = json(directory + '/export/variants.json')
    if (existsSync(directory + '/export/channels.json')) files['channels.json'] = json(directory + '/export/channels.json')
    await expect(validateDecorationBundle({ format: 1, slot: item.category === 'particles' ? 'back' : item.category, files })).resolves.toHaveProperty('sha512')
    const bones = files['geometry.json']['minecraft:geometry'][0].bones
    expect(bones.every((bone: any) => !bone.name.startsWith('ref_'))).toBe(true)
    expect(bones[0].name).toBe(item.attachment)
    expect(bones.length).toBeLessThanOrEqual(64)
    expect(item.cubes).toBeLessThanOrEqual(400)
    const parsed = parseGeometry(files['geometry.json'])
    expect(parsed.flatMap(bone => bone.positions).every(Number.isFinite)).toBe(true)
    const animation = parseAnimation(files['animations.json'], 'idle')!
    for (const name of animation.bones.keys()) {
      expect(bones.some((bone: any) => bone.name === name)).toBe(true)
      for (const time of [0, .35, 1.15, item.animationLength - .01]) {
        const pose = poseBone(animation, name, time)!
        expect([...pose.position, ...pose.rotation, ...pose.scale].every(Number.isFinite)).toBe(true)
      }
    }
    const project = json(directory + '/' + item.id + '.bbmodel')
    const groups: any[] = []
    const visit = (nodes: any[]) => nodes.forEach(node => {
      if (typeof node === 'string') return
      const group = node.uuid ? project.groups?.find((value: any) => value.uuid === node.uuid) ?? node : node
      groups.push(group)
      visit(node.children ?? [])
    })
    visit(project.outliner)
    expect(project.meta.model_format).toBe('bedrock')
    expect(project.textures[0].source.startsWith('data:image/png;base64,')).toBe(true)
    expect(project.elements.filter((element: any) => element.export !== false)).toHaveLength(item.cubes)
    expect(project.elements.filter((element: any) => element.export === false)).toHaveLength(item.category === 'cape' ? 7 : 6)
    expect(groups.find(group => group.name.startsWith('ref_')).export).toBe(false)
    for (const a of project.animations) for (const id of Object.keys(a.animators)) expect(groups.some(group => group.uuid === id)).toBe(true)
    for (const clip of project.animations) for (const animator of Object.values(clip.animators) as any[]) for (const frame of animator.keyframes) for (const point of frame.data_points) expect([point.x, point.y, point.z].every(value => Number.isFinite(Number(value)))).toBe(true)
    if (item.category === 'arms') {
      const classic = json(directory + '/classic/geometry.json')
      expect(classic).not.toEqual(files['geometry.json'])
      await expect(validateDecorationBundle({ format: 1, slot: 'arms', files: { ...files, 'geometry.json': classic } })).resolves.toHaveProperty('sha512')
    }
    const textures = { 'texture.png': await texture(Buffer.from(files['texture.png'], 'base64')), 'emissive.png': await texture(Buffer.from(files['emissive.png'], 'base64')) }
    const channels=files['channels.json']??[]
    if(item.fixedTexture)expect(channels).toHaveLength(0)
    else expect(channels.length).toBeGreaterThan(0)
    const { width, height } = textures['texture.png']
    const ownership = channelMap(parsed, width, height)
    expect(ownership.shared).toBe(0)
    const seen = new Set<number>()
    for (const name of ['texture.png', 'emissive.png'] as const) for (let pixel = 0; pixel < ownership.map.length; pixel++) {
      const channel = ownership.map[pixel]!, at = pixel * 4, data = textures[name].data
      if (channel < 0 || !data[at + 3]) continue
      seen.add(channel)
      if (!item.id.endsWith('_blub')) {
        expect(data[at]).toBe(data[at + 1]); expect(data[at]).toBe(data[at + 2])
      }
    }
    expect(seen.size).toBe(channels.length)
    const red = new Uint8ClampedArray(textures['texture.png'].data), blue = new Uint8ClampedArray(red)
    bakeTints(red, ownership.map, channels.map(() => '#ff0000'))
    bakeTints(blue, ownership.map, channels.map(() => '#0000ff'))
    if(channels.length)expect(red).not.toEqual(blue)
    else expect(red).toEqual(blue)
    const [referenceX, referenceY] = item.id === 'breeze_aura' ? [384, 192] : [64, 0]
    for (let y = 0; y < 64; y++) {
      const start = ((y + referenceY) * width + referenceX) * 4
      expect(red.slice(start, start + 64 * 4)).toEqual(textures['texture.png'].data.slice(start, start + 64 * 4))
    }
    const skin = await texture(readFileSync('public/skins/makotopd-c99628852983.png'))
    const source = { slot: item.category, files, textures, model: 'slim' as const }
    const geometryRender = trimCatalogRender(renderCatalogDecoration(skin, { ...source, slot: item.category === 'particles' ? 'effect-model' : item.category }, 512))
    if (process.env.SPECTRA_EXAMPLE_PREVIEWS) writeFileSync(directory + '/blockbench-preview.png', await png(geometryRender))
    let preview = geometryRender
    let animatedSource: CatalogRenderSource = source
    if (item.category === 'particles') {
      const particle = json(directory + '/particle/particle.json'), image = readFileSync(directory + '/particle/particle.png')
      await expect(validateDecorationBundle({ format: 1, slot: 'particles', files: { 'particle.json': particle, 'particle.png': image.toString('base64') } })).resolves.toHaveProperty('sha512')
      const emitter = { slot: 'particles', files: { 'particle.json': particle }, textures: { 'particle.png': await texture(image) }, model: 'slim' as const }
      const faces = decorationRenderFaces(emitter, catalogPose('particles'))
      expect(faces.length).toBeGreaterThan(10)
      expect(faces.flatMap(face => face.corners.flat()).every(Number.isFinite)).toBe(true)
      preview = trimCatalogRender(renderCatalogDecoration(skin, emitter, 512))
      animatedSource = emitter
    }
    if (process.env.SPECTRA_EXAMPLE_PREVIEWS) {
      writeFileSync(directory + '/preview.png', await png(preview))
      if (item.category === 'arms' || item.category === 'particles' || item.collections?.length || item.tags?.includes('new') || item.category === 'back' && item.allowOutline === false) {
        const frames: Buffer[] = []
        const shown = item.category === 'pet' ? parseAnimation(files['animations.json'], 'walk')! : animation
        for (let frame = 0; frame < 24; frame++) {
          const time = frame / 24 * shown.length
          const snapshot = Object.fromEntries([...shown.bones.keys()].map(name => {
            const value = poseBone(shown, name, time)!
            return [name, { position: value.position, rotation: value.rotation.map(r => r * 180 / Math.PI), scale: value.scale }]
          }))
          const still = { ...source, slot: item.category === 'particles' ? 'effect-model' : item.category, files: { ...files, 'animations.json': { animations: { idle: { loop: true, animation_length: 1, bones: snapshot } } } } }
          const result = renderCatalogDecoration(skin, item.category === 'particles' ? { ...animatedSource, time: 1.6 + time } : still, 320)
          frames.push(Buffer.from(result.data))
        }
        writeFileSync(directory + '/animation.gif', await sharp(Buffer.concat(frames), { raw: { width: 320, height: 320 * 24, channels: 4, pageHeight: 320 } }).gif({ loop: 0, delay: Math.round(shown.length / 24 * 1000) }).toBuffer())
      }
    }
  })
})
