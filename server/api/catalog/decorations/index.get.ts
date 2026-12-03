import { listDecorationBundles, listDecorations } from '../../../utils/decoration-catalog'

export default defineEventHandler(async (event) => {
  const viewer = await requireDecorationsRead(event)
  const [items, bundles, owned] = await Promise.all([listDecorations(), listDecorationBundles(), viewer ? ownedDecorations(viewer.id) : []])
  return { items, bundles, owned }
})
