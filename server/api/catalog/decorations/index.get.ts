import { listDecorations } from '../../../utils/decoration-catalog'

export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  return { items: await listDecorations() }
})
