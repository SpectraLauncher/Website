export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  const { mode, playing, playingFor } = await readBody<{ mode?: string, playing?: boolean, playingFor?: string[] | null }>(event) ?? {}

  if (mode !== undefined && !PRESENCE_MODES.includes(mode as PresenceMode)) {
    throw createError({ statusCode: 400, statusMessage: 'unknown presence mode' })
  }
  if (playingFor != null && !(Array.isArray(playingFor) && playingFor.length <= 1000
    && playingFor.every(id => typeof id === 'string' && id.length <= 64))) {
    throw createError({ statusCode: 400, statusMessage: 'playingFor must be a list of user ids or null' })
  }

  await exec(
    `UPDATE "user" SET "lastSeen" = $1, playing = COALESCE($2, playing), presence = COALESCE($3, presence, 'visible'),
       "playingFor" = CASE WHEN $4 THEN $5::text[] ELSE "playingFor" END
     WHERE id = $6`,
    [Date.now(), playing === undefined ? null : !!playing, mode ?? null, playingFor !== undefined, playingFor ?? null, me.id],
  )

  const row = await one<any>(
    'SELECT presence, "lastSeen", playing, "playingFor" FROM "user" WHERE id = $1', [me.id])
  return { mode: row?.presence ?? 'visible', status: visibleStatus(row ?? {}), playingFor: row?.playingFor ?? null }
})
