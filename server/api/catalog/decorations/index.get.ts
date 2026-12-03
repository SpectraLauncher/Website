import { listDecorationBundles, listDecorations } from '../../../utils/decoration-catalog'

export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const [items, bundles] = await Promise.all([listDecorations(), listDecorationBundles()])
  return { items, bundles }
})
