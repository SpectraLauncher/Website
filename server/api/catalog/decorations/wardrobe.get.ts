import { readWardrobeSettings } from '../../../../shared/utils/decoration-options'

export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  const row = await one<{ wear: string[], revision: number, updated: number, settings: unknown }>('SELECT wear, revision, updated, settings FROM cosmetic_wardrobe WHERE user_id = $1', [user.id])
  const profile = await one<{ mcUsername: string | null }>('SELECT "mcUsername" FROM "user" WHERE id = $1', [user.id])
  const wear = row?.wear || []
  const known = row ? await listDecorations() : []
  return {
    wear,
    settings: readWardrobeSettings(known, known.map(item => item.id), row?.settings),
    revision: row?.revision || 0,
    owned: await ownedDecorations(user.id),
    mcUsername: profile?.mcUsername || null,
    canPublish: await decorationCreator(user as { id: string, role?: string | null }),
  }
})
