import { storeCapeUpload } from '../../../../utils/decoration-capes'

export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  rateLimit(event, { key: `cape-upload:${user.id}`, limit: 20, windowMs: 60_000 })
  const body = await decorationBody(event, 6_000_000)
  return storeCapeUpload(user.id, body.image)
})
