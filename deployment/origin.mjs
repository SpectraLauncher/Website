import { timingSafeEqual } from 'node:crypto'

const originHeader = 'x-spectra-origin-proof'
const verifiedOrigin = Symbol.for('spectra.verifiedOrigin')
const secretFormat = /^[0-9a-f]{64}$/

export function protectOrigin(listener, secret) {
  if (secret === undefined) return listener
  if (!secretFormat.test(secret)) {
    throw new Error('SPECTRA_ORIGIN_SECRET must be a 32-byte lowercase hex value')
  }

  const expected = Buffer.from(secret, 'hex')
  return (request, response) => {
    const proof = request.headers[originHeader]
    if (typeof proof !== 'string' || !secretFormat.test(proof)
      || !timingSafeEqual(expected, Buffer.from(proof, 'hex'))) {
      response.writeHead(403, { 'cache-control': 'no-store' }).end()
      return
    }

    delete request.headers[originHeader]
    request[verifiedOrigin] = true
    listener(request, response)
  }
}
