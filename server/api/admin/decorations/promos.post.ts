import { promoCode } from '../../../utils/decoration-shop'

/** Creates a promotional code or changes one: how many purchases it makes free per account, until when, and whether it works. */
export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const body = await readBody<{ code?: unknown, freePurchases?: unknown, expires?: unknown, active?: unknown }>(event)
  const code = promoCode(body?.code)
  if (!code) throw createError({ statusCode: 400, statusMessage: 'Use 3 to 32 letters and digits for the code' })
  const free = Number(body?.freePurchases)
  if (!Number.isInteger(free) || free < 1 || free > 20) throw createError({ statusCode: 400, statusMessage: 'Choose from 1 to 20 free purchases' })
  const expires = body?.expires === null || body?.expires === undefined || body?.expires === '' ? null : Number(body.expires)
  if (expires !== null && (!Number.isSafeInteger(expires) || expires <= Date.now())) throw createError({ statusCode: 400, statusMessage: 'Choose an end date in the future' })
  const active = body?.active !== false
  await exec(`INSERT INTO decoration_promo (code, free_purchases, expires, active, created) VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (code) DO UPDATE SET free_purchases = EXCLUDED.free_purchases, expires = EXCLUDED.expires, active = EXCLUDED.active`,
  [code, free, expires, active, Date.now()])
  await recordStaffAction({ actor: admin, action: 'cosmetic.promo', subjectKind: 'decoration_promo', subjectId: code, summary: `${active ? 'Set' : 'Turned off'} the code ${code}: ${free} free ${free === 1 ? 'purchase' : 'purchases'} per account${expires ? ` until ${new Date(expires).toISOString().slice(0, 10)}` : ''}` })
  return { code }
})
