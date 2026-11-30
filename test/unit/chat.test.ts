import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { chatMessageId, cleanChatEmoji, cleanChatIds, cleanChatName, cleanChatText, dmKey, MAX_CHAT_MEMBERS, MAX_CHAT_TEXT } from '../../server/utils/chat'
import { openChat, sealChat } from '../../server/utils/chat-crypto'

describe('szyfrowanie wiadomosci', () => {
  beforeEach(() => { process.env.CHAT_KEY = Buffer.alloc(32, 7).toString('base64') })
  afterEach(() => { delete process.env.CHAT_KEY })

  it('wraca to samo, a w bazie nie ma jawnego tekstu', () => {
    const sealed = sealChat('zażółć gęślą jaźń 🧊', 'message:c1:u1')
    expect(sealed.toString('utf8')).not.toContain('jaźń')
    expect(openChat(sealed, 'message:c1:u1')).toBe('zażółć gęślą jaźń 🧊')
  })

  it('ta sama wiadomosc za kazdym razem wyglada inaczej', () => {
    expect(sealChat('hej', 'm').equals(sealChat('hej', 'm'))).toBe(false)
  })

  // A row copied into another chat, or signed with another name, must not read
  // as something that person said there.
  it('nie otwiera sie dla innej rozmowy ani innego autora', () => {
    const sealed = sealChat('tylko tutaj', 'message:c1:u1')
    expect(openChat(sealed, 'message:c2:u1')).toBeNull()
    expect(openChat(sealed, 'message:c1:u2')).toBeNull()
  })

  it('zmieniony bajt, urwany zapis i zly klucz daja null zamiast smieci', () => {
    const sealed = sealChat('hej', 'm')
    const flipped = Buffer.from(sealed)
    flipped[flipped.length - 1]! ^= 1
    expect(openChat(flipped, 'm')).toBeNull()
    expect(openChat(sealed.subarray(0, 10), 'm')).toBeNull()

    process.env.CHAT_KEY = Buffer.alloc(32, 8).toString('base64')
    expect(openChat(sealed, 'm')).toBeNull()
  })

  it('bez porzadnego klucza nic nie jest zapisywane', () => {
    for (const bad of ['', 'za-krotki', Buffer.alloc(16).toString('base64')]) {
      process.env.CHAT_KEY = bad
      expect(() => sealChat('hej', 'm'), bad).toThrow('chat is not available')
    }
    delete process.env.CHAT_KEY
    expect(() => sealChat('hej', 'm')).toThrow('chat is not available')
  })
})

describe('co przechodzi jako wiadomosc', () => {
  it('przycina brzegi, zostawia nowe linie, wycina znaki sterujace', () => {
    expect(cleanChatText('  a\r\nb\u0000\u001b  ')).toBe('a\nb')
  })

  it('odrzuca puste, za dlugie i nie-teksty', () => {
    for (const bad of ['', '  \n ', 'x'.repeat(MAX_CHAT_TEXT + 1), null, 4, {}, ['a']]) {
      expect(cleanChatText(bad)).toBeNull()
    }
    expect(cleanChatText('x'.repeat(MAX_CHAT_TEXT))).toHaveLength(MAX_CHAT_TEXT)
  })

  it('nazwa grupy jest jedna linia i ma limit', () => {
    expect(cleanChatName(' Ekipa\n z  serwera ')).toBe('Ekipa z serwera')
    expect(cleanChatName('x'.repeat(500))!.length).toBeLessThanOrEqual(60)
    expect(cleanChatName('   ')).toBeNull()
    expect(cleanChatName({})).toBeNull()
  })

  it('lista osob: bez siebie, bez powtorek, z limitem', () => {
    expect(cleanChatIds(['a', 'me', 'a', 3, null, ''], 'me')).toEqual(['a'])
    expect(cleanChatIds(Array.from({ length: 500 }, (_, i) => `u${i}`), 'me')).toHaveLength(MAX_CHAT_MEMBERS)
    expect(cleanChatIds('a', 'me')).toEqual([])
  })

  it('numer wiadomosci to dodatnia liczba calkowita', () => {
    expect(chatMessageId('12')).toBe(12)
    for (const bad of ['0', '-1', '1.5', 'x', '1; DROP TABLE chat', null, undefined, '9007199254740993']) {
      expect(chatMessageId(bad), String(bad)).toBeNull()
    }
  })

  it('reakcja to dokladnie jedno emoji', () => {
    for (const ok of ['👍', '❤️', '👨‍👩‍👧‍👦', '🇵🇱', '👍🏽', '1️⃣']) expect(cleanChatEmoji(ok), ok).toBe(ok)
    for (const bad of ['', 'a', '1', '👍👍', '👍 ', '<b>', '❤', null, 5, '👍'.repeat(50)]) {
      expect(cleanChatEmoji(bad), String(bad)).toBeNull()
    }
  })

  it('para ma jeden klucz niezaleznie od kolejnosci', () => {
    expect(dmKey('b', 'a')).toBe(dmKey('a', 'b'))
  })
})

describe('trasy czatu', () => {
  const routes: string[] = ['server/api/chats.get.ts', 'server/api/chats.post.ts']
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else routes.push(path)
    }
  }
  walk('server/api/chats')

  it('kazda wymaga zalogowania, zanim zrobi cokolwiek innego', () => {
    expect(routes.length).toBeGreaterThanOrEqual(10)
    for (const route of routes) {
      const body = readFileSync(route, 'utf8').split('defineEventHandler')[1]!
      expect(body.trim(), route).toMatch(/^\(async \(event\) => \{\s*const me = await requireUser\(event\)/)
    }
  })

  it('kazda zmieniajaca ma limit na konto, oprocz odczytania', () => {
    for (const route of routes) {
      if (/\.get\.ts$|read\.post\.ts$/.test(route)) continue
      expect(readFileSync(route, 'utf8'), route).toContain('rateLimit(event, { key: `chat-')
    }
  })

  it('kazda operacja na rozmowie pyta o czlonkostwo', () => {
    const source = readFileSync('server/utils/chat.ts', 'utf8')
    for (const name of ['chatMessages', 'sendChatMessage', 'deleteChatMessage', 'readChat']) {
      const body = source.split(`export async function ${name}(`)[1]!.split('\nexport ')[0]!
      expect(body, name).toContain('chatMembership(chatId,')
    }
  })

  it('zamkniecie i usuniecie konta sprzata rozmowy', () => {
    for (const file of ['account-closure', 'account']) {
      const source = readFileSync(`server/utils/${file}.ts`, 'utf8')
      expect(source.indexOf('await leaveAllChats('), file).toBeGreaterThan(-1)
      expect(source.indexOf('await leaveAllChats(')).toBeLessThan(source.indexOf('DELETE FROM "user"'))
    }
  })
})
