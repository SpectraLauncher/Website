import { createHmac } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const LAUNCHER = '111'
const EARLYBIRD = '1130570745492291685'

const discordRequest = vi.fn(async (..._: unknown[]) => ({ id: 'message' }))
let role: string | null

vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
vi.stubGlobal('createError', (e: { statusMessage: string }) => Object.assign(new Error(e.statusMessage), e))
vi.stubGlobal('readRawBody', async (event: { body: string }) => event.body)
vi.stubGlobal('getHeader', (event: { signature: string }) => event.signature)
vi.stubGlobal('useDiscord', () => ({ guildId: '1' }))
vi.stubGlobal('one', async () => ({ release_channel: '2', release_role: role }))
vi.stubGlobal('exec', async () => 1)
vi.stubGlobal('discordRequest', discordRequest)
vi.stubEnv('GITHUB_WEBHOOK_SECRET', 'secret')

const handler = (await import('../../server/api/hooks/github-release.post')).default as unknown as (event: unknown) => Promise<{ skipped?: string }>

async function announce(release: Record<string, unknown>) {
  const body = JSON.stringify({ action: 'published', release: { id: 1, body: 'Notes', ...release } })
  const signature = `sha256=${createHmac('sha256', 'secret').update(body).digest('hex')}`
  const answer = await handler({ body, signature })
  const message = discordRequest.mock.calls[0]?.[3] as {
    content?: string, embeds: { title: string }[], allowed_mentions: unknown
  } | undefined
  return { answer, message }
}

describe('announcing a launcher release on Discord', () => {
  beforeEach(() => {
    discordRequest.mockClear()
    role = LAUNCHER
  })

  it('tells only the launcher role about a stable version', async () => {
    const { message } = await announce({ tag_name: 'v1.4.0', prerelease: false })
    expect(message?.embeds[0]?.title).toBe('Version 1.4.0 is out')
    expect(message?.content).toBe(`<@&${LAUNCHER}>`)
    expect(message?.allowed_mentions).toEqual({ roles: [LAUNCHER] })
  })

  it('tells both roles about a beta', async () => {
    const { message } = await announce({ tag_name: 'v1.4.0-1', prerelease: true })
    expect(message?.embeds[0]?.title).toBe('Beta 1.4.0-1 is out')
    expect(message?.content).toBe(`<@&${LAUNCHER}> <@&${EARLYBIRD}>`)
    expect(message?.allowed_mentions).toEqual({ roles: [LAUNCHER, EARLYBIRD] })
  })

  it('works without a role picked in the panel', async () => {
    role = null
    expect((await announce({ tag_name: 'v1.4.0', prerelease: false })).message?.allowed_mentions).toEqual({ parse: [] })
    discordRequest.mockClear()
    expect((await announce({ tag_name: 'v1.4.0-1', prerelease: true })).message?.content).toBe(`<@&${EARLYBIRD}>`)
  })

  it('stays quiet about the update channel and drafts', async () => {
    expect((await announce({ tag_name: 'ultraviolet', prerelease: true })).answer.skipped).toBe('not a version')
    expect((await announce({ tag_name: 'v1.4.0', draft: true })).answer.skipped).toBe('draft')
    expect(discordRequest).not.toHaveBeenCalled()
  })
})
