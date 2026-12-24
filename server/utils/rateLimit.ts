import { BlockList, isIP, SocketAddress } from 'node:net'
import type { H3Event } from 'h3'

interface Bucket {
  hits: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

const MAX_BUCKETS = 50_000
const SWEEP_INTERVAL_MS = 10_000
let nextSweep = 0

const trustedProxies = new BlockList()
const verifiedOrigin = Symbol.for('spectra.verifiedOrigin')
for (const entry of (process.env.RATE_LIMIT_TRUSTED_PROXIES ?? '').split(',')) {
  const [address = '', prefix, ...extra] = entry.trim().split('/')
  if (!address && prefix === undefined) continue
  const version = isIP(address)
  const family = version === 4 ? 'ipv4' : 'ipv6'
  if (!version || extra.length || (prefix !== undefined && !/^\d+$/.test(prefix))) {
    throw new Error('Invalid address in RATE_LIMIT_TRUSTED_PROXIES')
  }
  if (prefix === undefined) trustedProxies.addAddress(address, family)
  else trustedProxies.addSubnet(address, Number(prefix), family)
}

function sweep(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

function canonicalIp(address: string | undefined) {
  if (!address || address.includes('%')) return null
  const version = isIP(address)
  if (version === 4) return address
  if (version !== 6) return null
  const normalized = new SocketAddress({ address, family: 'ipv6' }).address
  return normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized
}

export function clientIp(event: H3Event): string {
  const peer = canonicalIp(event.node.req.socket.remoteAddress)
  if (!peer) return 'unknown'
  const isVerifiedOrigin = Reflect.get(event.node.req, verifiedOrigin) === true
  if (!isVerifiedOrigin && !trustedProxies.check(peer, isIP(peer) === 4 ? 'ipv4' : 'ipv6')) return peer

  const header = event.node.req.headers['cf-connecting-ip']
  return (typeof header === 'string' ? canonicalIp(header.trim()) : null) ?? peer
}

export interface RateLimitResult {
  allowed: boolean
  retryAfter: number
}

export function take(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  if (now >= nextSweep) {
    sweep(now)
    nextSweep = now + SWEEP_INTERVAL_MS
  }

  const bucket = buckets.get(key)

  if (!bucket || bucket.resetAt <= now) {
    if (!bucket && buckets.size >= MAX_BUCKETS) {
      return { allowed: false, retryAfter: Math.ceil((nextSweep - now) / 1000) }
    }
    buckets.set(key, { hits: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfter: 0 }
  }

  bucket.hits++

  if (bucket.hits > limit) {
    return { allowed: false, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) }
  }

  return { allowed: true, retryAfter: 0 }
}

export function rateLimit(event: H3Event, options: { key: string, limit: number, windowMs: number }) {
  const { allowed, retryAfter } = take(options.key, options.limit, options.windowMs)
  if (allowed) return

  setResponseHeader(event, 'retry-after', String(Math.max(1, retryAfter)))
  throw createError({ statusCode: 429, statusMessage: 'too many requests' })
}

// Per-IP limits for the endpoints anyone can reach without an account. The
// launcher used to send a shared `x-spectra-key`, but a constant compiled into
// a desktop binary is public by definition, so these limits — not a key — are
// what keeps the anonymous surface usable. Endpoints keyed by user id keep
// their own inline limits instead.
//
// in-process buckets, so this resets on deploy and is per-replica.
// Move to Cloudflare rate-limiting rules (or a shared store) before scaling out.

const SENSITIVE_AUTH = [
  '/api/auth/sign-in',
  '/api/auth/sign-up',
  '/api/auth/forget-password',
  '/api/auth/reset-password',
  '/api/auth/two-factor',
  '/api/auth/one-time-token',
]

// GET /api/share/ABC123 — a 6-character code is guessable if you may guess fast.
const SHARE_CODE = /^\/api\/share\/[^/]+$/

// The catalog and the Modrinth-compatible surface are the endpoints a launcher
// hits on every start, so they get their own budgets rather than sharing one.
const CATALOG_LIMITS: Array<[RegExp, string, number]> = [
  [/^\/api\/v2\/version_files$/, 'v2-hash-bulk', 20],
  [/^\/api\/v2\/version_file\//, 'v2-hash', 120],
  [/^\/api\/v2\//, 'v2', 120],
  [/^\/api\/catalog\/download\//, 'catalog-download', 120],
  [/^\/api\/catalog\/search$/, 'catalog-search', 60],
  [/^\/api\/catalog\/decorations\/(renders|files|assets)\//, 'catalog-decoration-files', 1200],
  [/^\/api\/catalog\//, 'catalog', 120],
]

export function limitFor(path: string, method: string): { name: string, limit: number } | null {
  for (const [pattern, name, limit] of CATALOG_LIMITS) {
    if (pattern.test(path)) return { name, limit }
  }

  // Account and organization routes are all authenticated, but an unlimited
  // authenticated endpoint is still an unlimited endpoint.
  if (path.startsWith('/api/org/')) return { name: 'org', limit: 60 }
  if (path.startsWith('/api/me/')) return { name: 'me', limit: 60 }
  // The launcher polls this every 30 seconds, so one signed-in person costs two
  // requests a minute. The budget is per address, and a whole dorm or an ISP
  // doing carrier-grade NAT arrives as one address — hence room for a few
  // hundred of them rather than the sixty a tighter number would allow.
  if (path === '/api/notifications' || path.startsWith('/api/notifications/')) {
    return { name: 'notifications', limit: 900 }
  }

  // Anybody may read the blog and anybody may post the subscribe form, so the
  // whole prefix is budgeted per address — a shared counter would let one
  // abuser lock the form for everyone.
  if (path.startsWith('/api/news/')) return { name: 'news', limit: 30 }

  if (path === '/api/telemetry') return { name: 'telemetry', limit: 30 }
  if (path === '/api/launcher/mod-sides') return { name: 'mod-sides', limit: 60 }
  if (path === '/api/crash-reports') return { name: 'crash-reports', limit: 5 }
  if (path.startsWith('/api/mc-')) return { name: 'mojang', limit: 60 }
  if (method === 'GET' && SHARE_CODE.test(path)) return { name: 'share-get', limit: 20 }

  if (path.startsWith('/api/auth/')) {
    return SENSITIVE_AUTH.some(p => path.startsWith(p))
      ? { name: 'auth-sensitive', limit: 10 }
      : { name: 'auth', limit: 120 }
  }

  return null
}

export function resetRateLimits() {
  buckets.clear()
  nextSweep = 0
}
