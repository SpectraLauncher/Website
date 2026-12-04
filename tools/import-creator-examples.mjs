import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const connection = process.env.SPECTRA_CREATOR_DATABASE_URL
const ownerName = process.argv[2]
if (!connection || !ownerName) throw new Error('Set SPECTRA_CREATOR_DATABASE_URL and pass the local catalog owner username')
const location = new URL(connection)
if (!['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) throw new Error('This importer only writes to a local preview database')
process.env.DATABASE_URL = connection
process.env.DATABASE_READ_URL = ''
const require = createRequire(import.meta.url)
const { createJiti } = createRequire(require.resolve('nuxt/package.json'))('jiti')
const jiti = createJiti(import.meta.url, { fsCache: false, tryNative: false })
globalThis.createError = input => Object.assign(new Error(input.statusMessage), input)
globalThis.defineCachedFunction = handler => handler
globalThis.useStorage = base => ({ getItemRaw: async name => {
  if (base !== 'assets:skins' || !/^[a-z0-9._-]+$/i.test(name)) throw new Error('Invalid local skin asset')
  return readFile(resolve(root, 'public/skins', name))
} })
const { usePool, one } = await jiti.import(resolve(root, 'server/utils/db.ts'))
const { publishDecoration } = await jiti.import(resolve(root, 'server/utils/decoration-catalog.ts'))
const { validateDecorationBundle } = await jiti.import(resolve(root, 'server/utils/decoration-bundle.ts'))
const { decorationPlayerSnapshot } = await jiti.import(resolve(root, 'server/utils/decoration-player.ts'))
const { newId } = await jiti.import(resolve(root, 'server/utils/ids.ts'))
const { ensureDecorationsSchema } = await jiti.import(resolve(root, 'server/utils/schema-decorations.ts'))
const { capeMetadata } = await jiti.import(resolve(root, 'server/utils/decoration-capes.ts'))
const manifest = JSON.parse(await readFile(resolve(root, 'creator-examples/blockbench/manifest.json'), 'utf8'))
const capes = JSON.parse(await readFile(resolve(root, 'creator-examples/capes/manifest.json'), 'utf8'))
manifest.models.push(...capes.map(item => ({ ...item, category: 'cloak', websiteSlot: 'cloak', allowOutline: false, tags: ['new'] })))
manifest.models = manifest.models.filter(item => !item.draft)
const requested = process.argv.slice(3)
if (requested.some(id => !manifest.models.some(item => item.id === id))) throw new Error('Unknown creator example: ' + requested.filter(id => !manifest.models.some(item => item.id === id)).join(', '))
const models = requested.length ? manifest.models.filter(item => requested.includes(item.id)) : manifest.models
const summaries = {
  miner_helmet: 'A miner’s helmet with a glowing headlamp.', devil_horns: 'Curved devil horns with colorable tips.',
  back_katana: 'A sheathed katana worn diagonally across your back.', skyfeather_wings: 'Feathered wings with luminous cyan tips.',
  crystal_bracelet: 'A gold wristband with a glowing crystal.', enchanted_arm: 'Animated enchant glyphs spiralling around your arm.',
  enchant_pull: 'White enchant glyphs drawn toward your character.', arcane_convergence: 'A brighter field of blue runes converging around you.',
  clockwork_wings: 'Mechanical wings with moving gears and glowing vents.', square_halo: 'A luminous square halo that turns above your head.',
  lantern_familiar: 'A floating lantern with a swaying tassel.', demon_wings: 'Articulated demon wings with claws and layered membranes.',
  fairy_wings: 'Fluttering fairy wings with drifting sparkles.', blossom_wings: 'Flower-covered wings with independently colored petals.',
  blue_butterfly_wings: 'Four simple blue butterfly wings with soft, independent movement.',
  ember_butterfly_wings: 'Dark butterfly wings edged with a warm ember pattern.',
  monarch_butterfly_wings: 'Orange monarch-inspired butterfly wings with dark branching veins.',
  ender_dragon_wings: 'Three articulated wing sections with a solid dark skeleton, purple membranes and pale claws.',
  angel_wings: 'Wide feathered wings with a separately colored outline that you can turn off.',
  arcane_grimoire: 'A floating spellbook with turning pages, gilded covers and a luminous seal.',
  runic_sigil: 'Two glowing rune rings rotate independently behind your character.',
  celestial_dragon: 'A little celestial dragon with a waving segmented body, horns and a luminous tail.',
  santa_hat: 'A soft Santa hat with a folded tip, fluffy trim and a gently swinging pompom.',
  snowman_companion: 'A cheerful snowman with a scarf, carrot nose and optional top hat.',
  reindeer_companion: 'A tiny reindeer on your shoulder, with antlers, a scarf and an optional glowing nose.',
  candle_aura: 'Six floating candles circle your character with soft movement and flickering flames.',
  gift_backpack: 'A stack of wrapped presents on your back, finished with a little bow.',
  candy_cane_staff: 'A striped candy cane worn on your back with a festive green bow.',
  gingerbread_companion: 'A waving gingerbread companion with icing, little buttons and a cheerful smile.',
  christmas_wings: 'Snow-dusted fir wings with red baubles, little lights and an optional bow with bells.',
  shoulder_blub: 'A little Blub on your shoulder, with curious moving ears and its original Dungeons II texture.',
  head_blub: 'A full-size Blub perched on your head, with animated ears and its original Dungeons II texture.',
  tiny_head_blub: 'A tiny Blub sitting on top of your head.',
  walking_blub: 'A ground companion that follows your character in the fitting room, walking when it moves and resting when it stops.',
  fire_cloak_overlay: 'Animated flames over your Minecraft cape. A plain preview cape is used when you have none; the overlay includes no cape of its own.',
  christmas_cape_lights: 'Seven glowing Christmas lights and a winding cord wrapped around your Minecraft cape. A plain preview cape is used when you have none.',
}
const saved = []
try {
  await ensureDecorationsSchema()
  const owner = await one('SELECT id, role, banned FROM "user" WHERE username = $1', [ownerName])
  if (!owner || !['owner', 'admin'].includes(owner.role) || owner.banned) throw new Error('Choose an active administrator in the local preview database')
  for (const item of models) {
    const slug = item.id.replaceAll('_', '-'), directory = item.category === 'cloak' ? resolve(root, 'creator-examples/capes', item.id) : resolve(root, 'creator-examples/blockbench', item.id, item.category === 'particles' ? 'particle' : 'export')
    const summary = summaries[item.id] ?? item.summary
    const files = {}
    const names = item.category === 'cloak' ? ['cape.json', 'texture.png'] : item.category === 'particles' ? ['particle.json', 'particle.png'] : ['geometry.json', 'animations.json', 'texture.png', 'emissive.png']
    if (!['particles', 'cloak'].includes(item.category)) try { await readFile(resolve(directory, 'channels.json')); names.push('channels.json') } catch (error) { if (error.code !== 'ENOENT') throw error }
    if (!['particles', 'cloak'].includes(item.category)) try { await readFile(resolve(directory, 'variants.json')); names.push('variants.json') } catch (error) { if (error.code !== 'ENOENT') throw error }
    for (const name of names) { const bytes = await readFile(resolve(directory, name)); files[name] = name.endsWith('.png') ? bytes.toString('base64') : JSON.parse(bytes.toString()) }
    const slot = item.websiteSlot
    if (!slot) throw new Error('Missing website slot: ' + item.id)
    const raw = { format: 1, slot, files, ...(item.allowOutline === undefined ? {} : { allowOutline: item.allowOutline }) }
    await validateDecorationBundle(raw)
    const previous = await one('SELECT id, owner_id, summary, meta FROM project WHERE slug = $1', [slug])
    if (previous && (previous.owner_id !== owner.id || previous.meta.creatorExample !== item.id)) throw new Error('The slug belongs to another project: ' + slug)
    if (!previous) {
      const created = await publishDecoration(owner.id, { title: item.title, slug, summary, authorship: true, publish: true, previewPlayerName: 'MakotoPD', bundle: raw }, true)
      await usePool().query("UPDATE project SET meta = meta || jsonb_build_object('creatorExample', $2::text, 'collections', $3::jsonb, 'tags', $4::jsonb) WHERE id = $1", [created.id, item.id, JSON.stringify(item.collections ?? []), JSON.stringify(item.tags ?? (item.collections?.includes('christmas') ? ['seasonal'] : []))])
      saved.push({ id: created.id, slug, result: 'created' })
      continue
    }
    const parsed = await validateDecorationBundle({ ...raw, previewPlayer: await decorationPlayerSnapshot('MakotoPD') })
    const latest = await one('SELECT f.sha512 FROM version v JOIN version_file f ON f.version_id = v.id WHERE v.project_id = $1 AND f.is_primary ORDER BY v.created DESC LIMIT 1', [previous.id])
    if (latest?.sha512 === parsed.sha512) {
      if (previous.summary !== summary) await usePool().query('UPDATE project SET summary = $2 WHERE id = $1', [previous.id, summary])
      if (JSON.stringify(previous.meta.collections ?? []) !== JSON.stringify(item.collections ?? [])) await usePool().query("UPDATE project SET meta = meta || jsonb_build_object('collections', $2::jsonb) WHERE id = $1", [previous.id, JSON.stringify(item.collections ?? [])])
      saved.push({ id: previous.id, slug, result: 'unchanged' }); continue
    }
    const client = await usePool().connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT id FROM project WHERE id = $1 FOR UPDATE', [previous.id])
      const count = await client.query('SELECT COUNT(*)::int AS n FROM version WHERE project_id = $1', [previous.id])
      const number = '1.0.' + count.rows[0].n, version = newId(), now = Date.now()
      await client.query("INSERT INTO version (id, project_id, number, name, channel, meta, created) VALUES ($1,$2,$3,$3,'release',$4,$5)", [version, previous.id, number, JSON.stringify({ format: 'spectra-cosmetic', slot }), now])
      await client.query('INSERT INTO cosmetic_blob (sha512, content, created) VALUES ($1,$2,$3) ON CONFLICT (sha512) DO NOTHING', [parsed.sha512, parsed.content, now])
      await client.query('INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, is_primary, object_key, created) VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8)', [newId(), version, `${slug}-${number}.spectra-cosmetic`, parsed.content.length, parsed.sha1, parsed.sha512, 'cosmetics:' + parsed.sha512, now])
      const meta = { ...previous.meta, collections: item.collections ?? [], variants: files['variants.json'] ?? [], allowOutline: parsed.bundle.allowOutline ?? true, slot, assetFiles: names, channels: files['channels.json'] ?? [], ...(item.category === 'cloak' ? { cape: capeMetadata(parsed.bundle.files) } : {}) }
      await client.query("UPDATE project SET title = $2, summary = $3, meta = $4, categories = $5, status = 'published', updated = $6 WHERE id = $1", [previous.id, item.title, summary, JSON.stringify(meta), [slot], now])
      await client.query('COMMIT')
      saved.push({ id: previous.id, slug, result: 'updated' })
    } catch (error) { await client.query('ROLLBACK'); throw error }
    finally { client.release() }
  }
  for (const collection of new Set(models.flatMap(item => item.collections ?? []))) {
    const ids = models.filter(item => item.collections?.includes(collection)).map(item => saved.find(entry => entry.slug === item.id.replaceAll('_', '-'))).filter(entry => entry.result === 'created').map(entry => entry.id)
    if (!ids.length) continue
    await usePool().query(`UPDATE cosmetic_bundle SET items = items || ARRAY(SELECT id FROM unnest($2::text[]) AS id WHERE NOT id = ANY(items)), updated = $3 WHERE slug = $1 AND NOT items @> $2::text[]`, [collection, ids, Date.now()])
  }
  console.log(JSON.stringify({ imported: saved.length, items: saved }, null, 2))
} finally { await usePool().end() }
