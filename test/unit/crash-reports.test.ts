import { describe, expect, it } from 'vitest'

import { crashSummary, isCrashReport } from '../../server/utils/crash-reports'

const report = (message: string, line: number, extra = '') => `---- Minecraft Crash Report ----
// Surprise! Haha. Well, this is awkward.

Time: 2026-12-23 12:00:00
Description: Rendering overlay

java.lang.IllegalStateException: ${message}
	at net.example.Mod.render(Mod.java:${line}) ~[mod.jar%23:1.0]${extra}
	at net.minecraft.client.Minecraft.run(Minecraft.java:${line + 5})

A detailed walkthrough of the error, its code path and all known details is as follows:
`

describe('crash reports', () => {
  it('groups the same crash whatever its message and line numbers', () => {
    const first = crashSummary(report('player 1', 10))
    expect(first.title).toBe('java.lang.IllegalStateException: player 1')
    expect(crashSummary(report('player 2', 99).replaceAll('\n', '\r\n')).signature).toBe(first.signature)
    expect(crashSummary(report('player 1', 10, '\n	at net.other.Mod.draw(Mod.java:1)')).signature).not.toBe(first.signature)
  })

  it('reads an exception without a message and a report without an exception', () => {
    expect(crashSummary(report('x', 1).replace(': x', '')).title).toBe('java.lang.IllegalStateException')
    expect(crashSummary('---- Minecraft Crash Report ----\nDescription: Watching Server').title).toBe('Watching Server')
    expect(crashSummary('').title).toBe('Unknown crash')
  })

  it('accepts only what Minecraft writes', () => {
    expect(isCrashReport(report('x', 1))).toBe(true)
    expect(isCrashReport('hello')).toBe(false)
    expect(isCrashReport(`${'x'.repeat(5000)}\n---- Minecraft Crash Report ----`)).toBe(false)
  })
})
