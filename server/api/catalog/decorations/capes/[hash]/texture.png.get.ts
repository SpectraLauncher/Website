import { readCapeUpload } from '../../../../../utils/decoration-capes'

export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  const hash = getRouterParam(event, 'hash') ?? ''
  if (!/^[a-f0-9]{128}$/.test(hash)) throw createError({ statusCode: 404 })
  const content = await readCapeUpload(user.id, hash)
  if (!content) throw createError({ statusCode: 404 })
  setHeader(event, 'Content-Type', 'image/png')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Cache-Control', 'private, no-store')
  return content
})
