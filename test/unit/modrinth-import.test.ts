import { afterEach, describe, expect, it, vi } from 'vitest'
import { importTypeOf } from '../../server/utils/modrinth-api'
import { importableFor, ownsProject } from '../../server/utils/modrinth-import'

afterEach(() => vi.unstubAllGlobals())

describe('typy z Modrinth', () => {
  it('rozpoznaje pluginy i datapacki po loaderach', () => {
    expect(importTypeOf({ project_type: 'mod', loaders: ['fabric', 'forge'] })).toBe('mod')
    expect(importTypeOf({ project_type: 'mod', loaders: ['paper', 'spigot'] })).toBe('plugin')
    expect(importTypeOf({ project_type: 'mod', loaders: ['geyser'] })).toBe('plugin')
    expect(importTypeOf({ project_type: 'mod', loaders: ['datapack'] })).toBe('datapack')
    expect(importTypeOf({ project_type: 'mod', loaders: ['fabric', 'paper'] })).toBe('mod')
    expect(importTypeOf({ project_type: 'shader', loaders: ['iris'] })).toBe('shader')
    expect(importTypeOf({ project_type: 'minigame', loaders: [] })).toBeNull()
  })
})

describe('czyj jest projekt', () => {
  const project = (team: string, organization: string | null = null) => ({ team, organization }) as never
  const teams = new Map([
    ['t1', [{ user: { id: 'me' }, is_owner: true }]],
    ['t2', [{ user: { id: 'me' }, is_owner: false }, { user: { id: 'boss' }, is_owner: true }]],
  ])
  const orgs = [{ id: 'o1', members: [{ user: { id: 'me' }, role: 'Owner', is_owner: true }] }] as never

  it('wlasciciel tak, wspolpracownik nie', () => {
    expect(ownsProject(project('t1'), 'me', teams, [])).toBe(true)
    expect(ownsProject(project('t2'), 'me', teams, [])).toBe(false)
  })

  it('wlasciciel organizacji moze przeniesc jej projekt', () => {
    expect(ownsProject(project('t3', 'o1'), 'me', teams, orgs)).toBe(true)
    expect(ownsProject(project('t3', 'o2'), 'me', teams, orgs)).toBe(false)
  })
})

describe('lista do importu', () => {
  it('zbiera projekty, organizacje i kolekcje jednym tokenem i przedstawia sie Modrinthowi', async () => {
    const answers: Record<string, unknown> = {
      '/v2/user': { id: 'me', username: 'maker' },
      '/v3/user/me/all-projects': {
        projects: [{ id: 'P1' }, { id: 'P2' }],
        organizations: { O1: { id: 'O1', slug: 'studio', name: 'Studio', icon_url: null, members: [{ user: { id: 'me' }, role: 'Owner', is_owner: true }] } },
      },
      '/v3/user/me/collections': [{ id: 'C1', name: 'Favs', icon_url: null, status: 'listed', projects: ['P1', 'X'] }],
      [`/v2/projects?ids=${encodeURIComponent('["P1","P2"]')}`]: [
        { id: 'P1', slug: 'thing', title: 'Thing', description: 's', project_type: 'mod', loaders: ['fabric'], status: 'draft', versions: ['v1', 'v2'], team: 'T1', icon_url: null },
        { id: 'P2', slug: 'shared', title: 'Shared', description: 's', project_type: 'mod', loaders: ['fabric'], status: 'approved', versions: [], team: 'T2', organization: 'O1', icon_url: null },
      ],
      // Out of order on purpose: Labrinth does not answer in the order it was asked.
      [`/v3/teams?ids=${encodeURIComponent('["T1","T2"]')}`]: [[{ team_id: 'T2', user: { id: 'other' }, is_owner: true }], [{ team_id: 'T1', user: { id: 'me' }, is_owner: true }]],
    }
    const fetch = vi.fn(async (url: string) => {
      const path = url.replace('https://api.modrinth.com', '')
      return path in answers ? new Response(JSON.stringify(answers[path])) : new Response('', { status: 404 })
    })
    vi.stubGlobal('fetch', fetch)
    vi.stubGlobal('createError', (e: object) => Object.assign(new Error('x'), e))
    vi.doMock('../../server/utils/db', () => ({ q: async () => [] }))
    vi.resetModules()
    const { importableFor: list } = await import('../../server/utils/modrinth-import')

    const result = await list('mro_token')
    expect(result.account.username).toBe('maker')
    expect(result.projects).toEqual([
      expect.objectContaining({ id: 'P1', type: 'mod', owned: true, versions: 2, local: null }),
      expect.objectContaining({ id: 'P2', organization: 'O1', owned: true }),
    ])
    expect(result.organizations).toEqual([{ id: 'O1', slug: 'studio', name: 'Studio', icon: null, owned: true, local: null }])
    expect(result.collections).toEqual([expect.objectContaining({ id: 'C1', projects: 2 })])
    for (const call of fetch.mock.calls as unknown as [string, RequestInit][]) {
      expect(call[1].headers).toMatchObject({ authorization: 'mro_token', 'user-agent': expect.any(String) })
    }
    vi.doUnmock('../../server/utils/db')
    expect(importableFor).toBeTypeOf('function')
  })
})
