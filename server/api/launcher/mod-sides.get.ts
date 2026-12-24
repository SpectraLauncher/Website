export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'public, max-age=300')

  return Object.fromEntries((await listModSides()).map(mod => [mod.id, mod.side]))
})
