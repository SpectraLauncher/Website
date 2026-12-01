export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  const row = await one<{ wear: string[], revision: number, updated: number }>('SELECT wear, revision, updated FROM cosmetic_wardrobe WHERE user_id = $1', [user.id])
  const profile = await one<{ mcUsername: string | null }>('SELECT "mcUsername" FROM "user" WHERE id = $1', [user.id])
  return { wear: row?.wear || [], revision: row?.revision || 0, mcUsername: profile?.mcUsername || null, canPublish: await decorationCreator(user as { id: string, role?: string | null }) }
})
