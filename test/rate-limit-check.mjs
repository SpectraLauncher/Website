// node --experimental-strip-types test/rate-limit-check.mjs
import assert from 'node:assert/strict'
import { protectOrigin } from '../deployment/origin.mjs'
process.env.RATE_LIMIT_TRUSTED_PROXIES = '192.0.2.0/24,2001:db8:1::1'
const { clientIp, take, resetRateLimits, limitFor } = await import('../server/utils/rateLimit.ts')

resetRateLimits()

const now = 1_000_000

const request = (remoteAddress, headers) => ({ node: { req: { socket: { remoteAddress }, headers } } })
const headers = { 'cf-connecting-ip': '203.0.113.2', 'x-forwarded-for': '203.0.113.3' }
assert.equal(clientIp(request('198.51.100.10', headers)), '198.51.100.10')
assert.equal(clientIp(request('::ffff:192.0.2.10', headers)), '203.0.113.2')
assert.equal(clientIp(request('2001:0db8:1::1', headers)), '203.0.113.2')
assert.equal(clientIp(request('192.0.2.10', { ...headers, 'cf-connecting-ip': '203.0.113.2, 203.0.113.3' })), '192.0.2.10')

const originSecret = 'a'.repeat(64)
const protectedIp = protectOrigin(req => {
  assert.equal(req.headers['x-spectra-origin-proof'], undefined)
  assert.equal(clientIp({ node: { req } }), '203.0.113.2')
}, originSecret)
const verifyRequest = (proof, expectedStatus) => {
  let status
  const { node: { req } } = request('198.51.100.10', { ...headers, 'x-spectra-origin-proof': proof })
  protectedIp(req, { writeHead(code) { status = code; return this }, end() {} })
  assert.equal(status, expectedStatus)
}
verifyRequest(undefined, 403)
verifyRequest('b'.repeat(64), 403)
verifyRequest(`${originSecret}, ${originSecret}`, 403)
verifyRequest(originSecret, undefined)
assert.throws(() => protectOrigin(() => {}, ''), /SPECTRA_ORIGIN_SECRET/)

// Kod na odznake: jedna proba na minute.
assert.equal(take('secret:a', 1, 60_000, now).allowed, true, 'pierwsza proba przechodzi')
assert.equal(take('secret:a', 1, 60_000, now + 1).allowed, false, 'druga w tym samym oknie odpada')
assert.equal(take('secret:a', 1, 60_000, now + 59_999).allowed, false, 'tuz przed koncem okna nadal odpada')
assert.equal(take('secret:a', 1, 60_000, now + 60_001).allowed, true, 'po oknie znowu wolno')

// Konta sa liczone osobno.
assert.equal(take('secret:b', 1, 60_000, now + 1).allowed, true, 'inne konto ma wlasny licznik')

// Rendery: hojny limit, ale skonczony.
resetRateLimits()
for (let i = 1; i <= 300; i++) {
  assert.equal(take('render:1.2.3.4', 300, 60_000, now).allowed, true, `render ${i} w limicie`)
}
const over = take('render:1.2.3.4', 300, 60_000, now)
assert.equal(over.allowed, false, '301. render odrzucony')
assert.ok(over.retryAfter > 0 && over.retryAfter <= 60, `retry-after w sekundach: ${over.retryAfter}`)

// Inny adres nie dziedziczy cudzego licznika.
assert.equal(take('render:5.6.7.8', 300, 60_000, now).allowed, true, 'inny adres ma wlasny licznik')

resetRateLimits()
for (let i = 0; i < 50_000; i++) {
  assert.equal(take(`bucket:${i}`, 2, 60_000, now).allowed, true)
}
assert.equal(take('overflow', 2, 60_000, now).allowed, false)
assert.equal(take('bucket:0', 2, 60_000, now).allowed, true)
assert.equal(take('bucket:0', 2, 60_000, now).allowed, false)
assert.equal(take('overflow', 2, 60_000, now + 60_000).allowed, true)

// Publiczne wejscia: ktora regula lapie ktora sciezke.
const rule = (path, method = 'GET') => limitFor(path, method)?.name ?? null

assert.equal(rule('/api/telemetry', 'POST'), 'telemetry', 'telemetria ma wlasny limit')
assert.equal(rule('/api/crash-reports', 'POST'), 'crash-reports', 'raporty awarii maja wlasny limit')
assert.equal(rule('/api/mc-skin'), 'mojang', 'proxy do Mojanga limitowane')
assert.equal(rule('/api/mc-capes'), 'mojang', 'kazde mc-* limitowane')

assert.equal(rule('/api/share/ABC123'), 'share-get', 'odbior paczki po kodzie limitowany')
assert.equal(rule('/api/shares'), null, 'lista wlasnych paczek to nie kod')
assert.equal(rule('/api/share/upload-url', 'POST'), null, 'upload ma limit per konto, nie per IP')
assert.equal(rule('/api/share/ABC123/extend', 'POST'), null, 'podsciezki wymagaja sesji')
assert.equal(rule('/api/share/ABC123', 'DELETE'), null, 'kasowanie wymaga sesji')

assert.equal(rule('/api/auth/sign-in/email', 'POST'), 'auth-sensitive', 'logowanie ostro limitowane')
assert.equal(rule('/api/auth/forget-password', 'POST'), 'auth-sensitive', 'reset hasla ostro limitowany')
assert.equal(rule('/api/auth/get-session'), 'auth', 'odpytywanie sesji ma hojny limit')
assert.ok(limitFor('/api/auth/sign-up/email', 'POST').limit
  < limitFor('/api/auth/get-session', 'GET').limit, 'rejestracja ciasniejsza niz odczyt sesji')

assert.equal(rule('/api/friends'), null, 'reszta API broni sie sesja')

const hash = 'a'.repeat(128)
assert.equal(rule(`/api/catalog/decorations/renders/${hash}/primary.png`), 'catalog-decoration-files', 'rendery dekoracji nie zjadaja limitu katalogu')
assert.equal(rule(`/api/catalog/decorations/files/${hash}/texture.png`), 'catalog-decoration-files', 'pliki dekoracji maja wlasny licznik')
assert.equal(rule('/api/catalog/decorations/gate'), 'catalog', 'bramka zostaje w limicie katalogu')
assert.ok(limitFor(`/api/catalog/decorations/renders/${hash}/primary.png`, 'GET').limit >= 1000, 'jedna strona katalogu miesci sie w limicie plikow')

console.log('✓ limity: 1/min na kod odznaki, 300/min na rendery, liczniki rozdzielne')
console.log('✓ reguly per-IP: telemetria, mojang, kod paczki i logowanie; reszta nietknieta')
