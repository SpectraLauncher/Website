import type { FoundMod } from '../../utils/mod-sides'

export default defineEventHandler(async (event) => {
  const user = await requireAdmin(event)

  const body = await readBody<{ id?: unknown, project?: unknown, source?: unknown, side?: unknown }>(event) ?? {}
  const side = body.side
  if (!isModSide(side)) throw createError({ statusCode: 400, statusMessage: 'unknown side' })

  let mod: FoundMod | null
  if (typeof body.project === 'string' && body.project) {
    mod = body.source === 'spectra' ? await spectraModIds(body.project) : await modrinthModIds(body.project)
    if (!mod) throw createError({ statusCode: 404, statusMessage: 'no such project' })
    if (!mod.ids.length) throw createError({ statusCode: 422, statusMessage: 'the files of this mod do not say its id' })
  }
  else {
    const id = cleanModId(body.id)
    if (!id) throw createError({ statusCode: 400, statusMessage: 'bad mod id' })
    mod = { name: '', ids: [id], modrinth: null }
  }

  await exec(
    `INSERT INTO mod_side (mod_id, name, side, modrinth_id, updated)
     SELECT id, $2, $3, $4, $5 FROM UNNEST($1::text[]) AS id
     ON CONFLICT (mod_id) DO UPDATE SET side = EXCLUDED.side, updated = EXCLUDED.updated,
                                        name = COALESCE(NULLIF(EXCLUDED.name, ''), mod_side.name),
                                        modrinth_id = COALESCE(EXCLUDED.modrinth_id, mod_side.modrinth_id)`,
    [mod.ids, mod.name.slice(0, 120), side, mod.modrinth, Date.now()],
  )
  await recordStaffAction({
    actor: user, action: 'mod-side.set', subjectKind: 'mod', subjectId: mod.ids[0], summary: `${mod.name || mod.ids[0]} → ${side}`, meta: { ids: mod.ids },
  })

  return { ids: mod.ids, mods: await listModSides() }
})
