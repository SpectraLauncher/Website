import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

// AES-256-GCM at rest. `bound` goes in as additional data, so a stored value
// only opens for the chat and author it was written for: copying a row into
// another conversation makes it unreadable rather than a forged message.
const VERSION = 1
const IV_BYTES = 12
const TAG_BYTES = 16
const HEAD_BYTES = 1 + IV_BYTES + TAG_BYTES

function chatKey(): Buffer {
  const key = Buffer.from(process.env.CHAT_KEY ?? '', 'base64')
  if (key.length !== 32) throw createError({ statusCode: 503, statusMessage: 'chat is not available' })
  return key
}

/** Refuses early, before anything is written that could not be read back. */
export function requireChatKey() {
  chatKey()
}

export function sealChat(text: string, bound: string): Buffer {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', chatKey(), iv)
  cipher.setAAD(Buffer.from(bound))
  const sealed = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), sealed])
}

/** Null for anything that does not open: a wrong key, or a row moved or edited. */
export function openChat(stored: Buffer, bound: string): string | null {
  const key = chatKey()
  if (stored[0] !== VERSION || stored.length < HEAD_BYTES) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, stored.subarray(1, 1 + IV_BYTES), { authTagLength: TAG_BYTES })
    decipher.setAAD(Buffer.from(bound))
    decipher.setAuthTag(stored.subarray(1 + IV_BYTES, HEAD_BYTES))
    return Buffer.concat([decipher.update(stored.subarray(HEAD_BYTES)), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
