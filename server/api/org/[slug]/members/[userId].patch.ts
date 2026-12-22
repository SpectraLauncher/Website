
export default defineEventHandler(async (event) => {
  const { org, actor, target } = await memberContext(event)

  if (!has(actor.mask, 'edit_member')) {
    throw createError({ statusCode: 403, statusMessage: 'you cannot edit members here' })
  }

  const body = await readBody<{ role?: unknown, roleLabel?: unknown, permissions?: unknown }>(event) ?? {}
  const role = body.role === undefined ? target.role : String(body.role)

  if (!isOrgRole(role)) throw createError({ statusCode: 400, statusMessage: 'unknown role' })

  // You may not hand somebody a rank you do not outrank yourself, and you may
  // not touch somebody who already stands level with you.
  if (rankOf(target.role) >= actor.rank && !actor.siteAdmin) {
    throw createError({ statusCode: 403, statusMessage: 'that member outranks you' })
  }
  if (rankOf(role) > actor.rank) {
    throw createError({ statusCode: 403, statusMessage: 'you cannot grant a role above your own' })
  }

  let mask: number | null = null
  if (body.permissions !== undefined) {
    mask = listToMask(body.permissions)
    if (!canGrant(actor.mask, mask)) {
      throw createError({ statusCode: 403, statusMessage: 'you cannot grant what you do not have' })
    }
  }

  // Handing the last owner's chair away would leave the organization ownerless.
  if (target.role === 'owner' && role !== 'owner' && await ownerCount(org.id) < 2) {
    throw createError({ statusCode: 409, statusMessage: 'an organization needs an owner' })
  }

  if (body.roleLabel !== undefined && (typeof body.roleLabel !== 'string' || body.roleLabel.trim().length > 48 || /[\u0000-\u001f\u007f]/.test(body.roleLabel))) {
    throw createError({ statusCode: 400, statusMessage: 'role names must have at most 48 characters' })
  }
  const roleLabel = typeof body.roleLabel === 'string' ? body.roleLabel.trim() || null : target.roleLabel
  await exec(`UPDATE member SET role = $3, role_label = $4,
       permissions = CASE WHEN $5 THEN $6::bigint ELSE permissions END
     WHERE "organizationId" = $1 AND "userId" = $2`,
  [org.id, target.userId, role, roleLabel, body.permissions !== undefined, mask])

  return { members: await orgMembers(org.id) }
})
