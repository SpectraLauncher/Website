/** Promotional codes, with how many free purchases each has given and to how many accounts. */
export default defineEventHandler(async (event) => {
  await requireDecorationAdmin(event)
  await requireAdmin(event)
  const items = await q<{ code: string, free_purchases: number, expires: string | null, active: boolean, created: string, used: string, accounts: string }>(`
    SELECT d.code, d.free_purchases, d.expires, d.active, d.created,
      COUNT(p.transaction_id) FILTER (WHERE p.status = 'completed') AS used,
      COUNT(DISTINCT u.user_id) FILTER (WHERE p.status = 'completed') AS accounts
    FROM decoration_promo d
    LEFT JOIN decoration_promo_use u ON u.code = d.code
    LEFT JOIN cosmetic_purchase p ON p.transaction_id = u.transaction_id
    GROUP BY d.code ORDER BY d.created DESC`)
  return { items: items.map(row => ({ code: row.code, freePurchases: row.free_purchases, expires: row.expires === null ? null : Number(row.expires), active: row.active, created: Number(row.created), used: Number(row.used), accounts: Number(row.accounts) })) }
})
