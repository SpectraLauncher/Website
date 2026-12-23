import { lookup, resolveSrv } from 'node:dns/promises'
import { BlockList, connect, isIP } from 'node:net'
import { SERVER_PORT, parseServerAddress } from '../../shared/utils/server-project'

export interface PingAnswer {
  players: number
  max: number
  version: string
  motd: string
}

const TIMEOUT_MS = 5_000
// A favicon travels inside the answer, so it is bigger than the text needs.
const MAX_ANSWER = 512 * 1024
// Authors write these addresses, and the site would knock wherever they point.
const LOWEST_PORT = 1024

const closed = new BlockList()
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) closed.addSubnet(net, prefix, 'ipv4')
// Teredo, documentation and 6to4: public on paper, able to carry any IPv4 address inside.
for (const [net, prefix] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) closed.addSubnet(net, prefix, 'ipv6')
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')

export function isPublicAddress(ip: string): boolean {
  const kind = isIP(ip)
  if (kind === 4) return !closed.check(ip, 'ipv4')
  return kind === 6 && globalV6.check(ip, 'ipv6') && !closed.check(ip, 'ipv6')
}

async function locate(address: string): Promise<{ ip: string, port: number, host: string }> {
  const parsed = parseServerAddress(address)
  if (!parsed) throw new Error('not an address')
  let { host } = parsed
  let port = parsed.port ?? SERVER_PORT

  if (parsed.port === null && !isIP(host)) {
    const [record] = await resolveSrv(`_minecraft._tcp.${host}`).catch(() => [])
    if (record) { host = record.name; port = record.port }
  }
  if (port < LOWEST_PORT) throw new Error('port not allowed')

  // The checked address is the one connected to, so a name cannot answer with a
  // public one here and a private one a moment later.
  const found = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  const ip = found.find(entry => isPublicAddress(entry.address))?.address
  if (!ip) throw new Error('not a public address')
  return { ip, port, host }
}

function varint(value: number): Buffer {
  const bytes: number[] = []
  let left = value >>> 0
  do {
    bytes.push((left & 0x7F) | (left > 0x7F ? 0x80 : 0))
    left >>>= 7
  } while (left)
  return Buffer.from(bytes)
}

/** Null while the number is not all here yet. */
function readVarint(data: Buffer, at: number): { value: number, next: number } | null {
  let value = 0
  for (let i = 0; i < 5; i++) {
    const byte = data[at + i]
    if (byte === undefined) return null
    value |= (byte & 0x7F) << (7 * i)
    if (!(byte & 0x80)) return { value: value >>> 0, next: at + i + 1 }
  }
  throw new Error('bad answer')
}

const packet = (...parts: Buffer[]) => {
  const body = Buffer.concat(parts)
  return Buffer.concat([varint(body.length), body])
}

export function statusRequest(host: string, port: number): Buffer {
  const name = Buffer.from(host)
  const portBytes = Buffer.alloc(2)
  portBytes.writeUInt16BE(port)
  return Buffer.concat([
    packet(varint(0), varint(-1), varint(name.length), name, portBytes, varint(1)),
    packet(varint(0)),
  ])
}

export function readStatus(data: Buffer): string | null {
  const length = readVarint(data, 0)
  if (!length) return null
  if (length.value > MAX_ANSWER) throw new Error('answer too long')
  if (data.length < length.next + length.value) return null
  const id = readVarint(data, length.next)
  const text = id && readVarint(data, id.next)
  if (!text || id.value !== 0) throw new Error('bad answer')
  return data.toString('utf8', text.next, text.next + text.value)
}

function plain(part: unknown, depth = 0): string {
  if (typeof part === 'string') return part
  if (depth > 8 || !part || typeof part !== 'object') return ''
  if (Array.isArray(part)) return part.map(entry => plain(entry, depth + 1)).join('')
  const { text, extra } = part as { text?: unknown, extra?: unknown }
  return (typeof text === 'string' ? text : '') + plain(extra, depth + 1)
}

const clean = (value: string, max: number) =>
  // eslint-disable-next-line no-control-regex
  value.replace(/§./gu, '').replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, max)
const amount = (value: unknown) => Math.min(Math.max(Math.trunc(Number(value)) || 0, 0), 1_000_000)

export function readAnswer(json: string): PingAnswer {
  const answer = JSON.parse(json) as { players?: { online?: unknown, max?: unknown }, version?: { name?: unknown }, description?: unknown }
  if (!answer || typeof answer !== 'object') throw new Error('bad answer')
  return {
    players: amount(answer.players?.online),
    max: amount(answer.players?.max),
    version: clean(plain(answer.version?.name), 60),
    motd: clean(plain(answer.description), 300),
  }
}

export async function ask(ip: string, port: number, host: string): Promise<PingAnswer> {
  return await new Promise((resolve, reject) => {
    const socket = connect({ host: ip, port })
    let data = Buffer.alloc(0)
    const finish = (error: Error | null, answer?: PingAnswer) => {
      clearTimeout(timer)
      socket.destroy()
      if (error) reject(error)
      else resolve(answer!)
    }
    // Over the whole exchange: a server that sends a byte a second never goes idle.
    const timer = setTimeout(() => finish(new Error('timeout')), TIMEOUT_MS)
    socket.on('error', finish)
    socket.on('close', () => finish(new Error('closed')))
    socket.on('connect', () => socket.write(statusRequest(host, port)))
    socket.on('data', (chunk) => {
      try {
        data = Buffer.concat([data, chunk])
        const json = readStatus(data)
        if (json !== null) finish(null, readAnswer(json))
        else if (data.length > MAX_ANSWER) finish(new Error('answer too long'))
      }
      catch (e) { finish(e as Error) }
    })
  })
}

export async function pingServer(address: string): Promise<PingAnswer> {
  const { ip, port, host } = await locate(address)
  return await ask(ip, port, host)
}
