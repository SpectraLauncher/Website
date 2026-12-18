import { afterEach, describe, expect, it, vi } from 'vitest'

import { bootstrapAdminEmails, isAdminEmail, parseAdminEmails, requireAdmin, requireModeration, requireOwner, requireStaff } from '../../server/utils/admin'
import * as roles from '../../shared/utils/staff-roles'
import { isAdmin } from '../../shared/utils/staff-roles'

// Deliberately duplicates part of test/admin-gate-check.mjs: this is the smoke
// test for the whole vitest harness — importing from server/utils, the
// auto-import shim, useRuntimeConfig. If this file passes, every later server
// test will at least run.
describe('brama admina', () => {
  it('otwiera sie na roli, nie na adresie', () => {
    expect(isAdmin({ role: 'admin' })).toBe(true)
    // owner stoi nad adminem, wiec przechodzi te same bramy
    expect(isAdmin({ role: 'owner' })).toBe(true)
    // moderator stoi nizej: moderuje katalog i nie siega po reszte panelu
    expect(isAdmin({ role: 'moderator' })).toBe(false)
    expect(isAdmin({ role: 'user' })).toBe(false)
    expect(isAdmin(null)).toBe(false)
  })

  it('czyta liste adresow z runtime configu', () => {
    expect(bootstrapAdminEmails()).toEqual(['patrydab4@gmail.com'])
  })

  it('normalizuje liste i nie daje sie podszyc', () => {
    const list = parseAdminEmails(' A@x.pl , b@Y.pl ,, ')
    expect(list).toEqual(['a@x.pl', 'b@y.pl'])
    expect(isAdminEmail('a@x.pl.evil.pl', list)).toBe(false)
  })
})

describe('bramy panelu nie potwierdzaja, ze cos istnieje', () => {
  afterEach(() => vi.unstubAllGlobals())
  const as = (user: unknown) => {
    for (const [name, fn] of Object.entries(roles)) vi.stubGlobal(name, fn)
    vi.stubGlobal('optionalUser', async () => user)
  }
  const guards = [requireAdmin, requireModeration, requireOwner, requireStaff]

  it('anonim dostaje 404, a nie prosbe o zalogowanie', async () => {
    as(null)
    for (const guard of guards) await expect(guard({} as never)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('zawieszone konto zespolu liczy sie jak obcy', async () => {
    as({ id: 'o', role: 'owner', banned: true })
    for (const guard of guards) await expect(guard({} as never)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('wlasciciel przechodzi przez wszystkie', async () => {
    const owner = { id: 'o', role: 'owner', banned: false }
    as(owner)
    for (const guard of guards) await expect(guard({} as never)).resolves.toBe(owner)
  })
})
