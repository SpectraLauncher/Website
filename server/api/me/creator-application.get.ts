export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const user = await requireUser(event)
  const application = await one('SELECT 1 FROM creator_application WHERE user_id = $1', [user.id])
  return { submitted: Boolean(application) }
})
