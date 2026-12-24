/** The bar above every page. The texts are empty while it is switched off. */
export default defineEventHandler(async () => {
  const { enabled, color, text, textPl } = await siteBanner()
  return enabled ? { color, text, textPl } : { color, text: '', textPl: '' }
})
