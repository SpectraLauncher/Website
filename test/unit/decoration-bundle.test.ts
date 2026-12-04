import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'
import { BUILTIN_DECORATIONS, filterDecorations } from '../../shared/utils/decorations'
import { parseGeometry } from '../../app/lib/decorations/bedrock'
import { DEFAULT_DECORATION_PLAYER } from '../../shared/utils/decoration-player'

const bundle = (id: string, slot: string) => ({ format: 1, slot, files: Object.fromEntries(readdirSync(`server/assets/cosmetics/${id}`).filter(name => !name.startsWith('triggers')).map(name => [name, name.endsWith('.png') ? readFileSync(`server/assets/cosmetics/${id}/${name}`).toString('base64') : JSON.parse(readFileSync(`server/assets/cosmetics/${id}/${name}`, 'utf8'))])) })

describe('decoration bundles', () => {
  it('includes the pinned player and skin in immutable hashes and round-trips the snapshot', async () => {
    const previewPlayer = { ...DEFAULT_DECORATION_PLAYER, skin: readFileSync('public' + DEFAULT_DECORATION_PLAYER.skin).toString('base64') }
    const plain = bundle('fox_tail', 'tail')
    const parsed = await validateDecorationBundle({ ...plain, previewPlayer })
    expect(parsed.bundle.previewPlayer).toEqual(previewPlayer)
    expect(parsed.sha512).not.toBe((await validateDecorationBundle(plain)).sha512)
    expect(parsed.sha512).toBe((await validateDecorationBundle(JSON.parse(parsed.content.toString()))).sha512)
    expect(parsed.sha512).not.toBe((await validateDecorationBundle({ ...plain, previewPlayer: { ...previewPlayer, model: 'classic' } })).sha512)
  })
  it('rejects malformed or remotely referenced catalog player snapshots', async () => {
    const plain = bundle('fox_tail', 'tail')
    const previewPlayer = { ...DEFAULT_DECORATION_PLAYER, skin: readFileSync('public' + DEFAULT_DECORATION_PLAYER.skin).toString('base64') }
    for (const patch of [{ skin: 'https://example.com/skin.png' }, { uuid: '../secret' }, { model: 'wide' }, { skin: Buffer.from('not PNG').toString('base64') }, { name: '<script>' }]) {
      await expect(validateDecorationBundle({ ...plain, previewPlayer: { ...previewPlayer, ...patch } })).rejects.toMatchObject({ statusCode: 400 })
    }
  })
  for (const item of BUILTIN_DECORATIONS) it(`validates the real ${item.id} files and immutable hashes`, async () => {
    const first = await validateDecorationBundle(bundle(item.id, item.slot))
    const second = await validateDecorationBundle(JSON.parse(first.content.toString()))
    expect(first.sha1).toMatch(/^[a-f0-9]{40}$/)
    expect(first.sha512).toMatch(/^[a-f0-9]{128}$/)
    expect(second.sha512).toBe(first.sha512)
    if (item.slot !== 'particles') expect(parseGeometry(first.bundle.files['geometry.json']).flatMap(bone => bone.positions).every(Number.isFinite)).toBe(true)
  })
  it('rejects unknown files, remote URLs, cyclic bones and excessive emitters', async () => {
    const files = bundle('crystal_crown', 'head')
    await expect(validateDecorationBundle({ ...files, files: { ...files.files, 'script.js': 'alert(1)' } })).rejects.toMatchObject({ statusCode: 400 })
    const geometry = files.files['geometry.json']
    geometry['minecraft:geometry'][0].bones[0].parent = geometry['minecraft:geometry'][0].bones[0].name
    await expect(validateDecorationBundle(files)).rejects.toMatchObject({ statusCode: 400 })
    const particles = bundle('stardust_aura', 'particles')
    particles.files['particle.json'].particle_effect.components['minecraft:emitter_rate_steady'].spawn_rate = 1_000_000
    await expect(validateDecorationBundle(particles)).rejects.toMatchObject({ statusCode: 400 })
    const remote = bundle('wisp', 'companion')
    remote.files['animations.json'].source = 'https://example.com/asset'
    await expect(validateDecorationBundle(remote)).rejects.toMatchObject({ statusCode: 400 })
  })
  it('preserves explicit translucent materials and rejects non-boolean modes', async () => {
    for(const mode of[true,false]){
      const file=bundle('wisp','companion')
      file.files['geometry.json']['minecraft:geometry'][0].description.spectra_translucent=mode
      const result=await validateDecorationBundle(file)
      expect((result.bundle.files['geometry.json'] as any)['minecraft:geometry'][0].description.spectra_translucent).toBe(mode)
    }
    for(const mode of['true',1,null,[]]){
      const file=bundle('wisp','companion')
      file.files['geometry.json']['minecraft:geometry'][0].description.spectra_translucent=mode
      await expect(validateDecorationBundle(file)).rejects.toMatchObject({statusCode:400})
    }
  })
  it('rejects mixed particle/model effects and corrupted PNGs', async () => {
    const mixed = bundle('wisp', 'companion')
    mixed.files['particle.json'] = bundle('stardust_aura', 'particles').files['particle.json']
    await expect(validateDecorationBundle(mixed)).rejects.toMatchObject({ statusCode: 400 })
    const corrupt = bundle('wisp', 'companion')
    corrupt.files['texture.png'] = Buffer.from('not an image').toString('base64')
    await expect(validateDecorationBundle(corrupt)).rejects.toMatchObject({ statusCode: 400 })
  })
  it('combines category, search, bundle and alphabetical ordering', () => {
    expect(filterDecorations(BUILTIN_DECORATIONS, { category: 'particles', q: 'trail' }).map(item => item.id)).toEqual(['stardust_trail'])
    expect(filterDecorations(BUILTIN_DECORATIONS.map(item => ({ ...item, projectId: item.id })), { bundle: { id: 'b', slug: 'stardust', title: 'Stardust', summary: '', items: ['stardust_trail', 'stardust_aura'] } }).map(item => item.id)).toEqual(['stardust_trail', 'stardust_aura'])
    expect(filterDecorations(BUILTIN_DECORATIONS, { q: 'nothing' })).toEqual([])
    expect(filterDecorations(BUILTIN_DECORATIONS, { sort: 'name' })[0]?.id).toBe('crystal_crown')
    expect(filterDecorations(BUILTIN_DECORATIONS, { category: 'animations' })).toEqual([])
  })
})
