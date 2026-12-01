import type { H3Event } from 'h3'

export async function requireDecorationsRead(event: H3Event) {
  const user = await optionalUser(event)
  if ((!catalogIsPublic() && !canModerate(user as { role?: string } | null)) || (user as { banned?: boolean } | null)?.banned) {
    throw createError({ statusCode: 404, statusMessage: 'not found' })
  }
  return user
}
