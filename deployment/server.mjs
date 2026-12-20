import { createServer } from 'node:http'
import { handler } from '../.output/server/index.mjs'
import { protectOrigin } from './origin.mjs'

const server = createServer(protectOrigin(handler, process.env.SPECTRA_ORIGIN_SECRET))
const port = Number(process.env.NITRO_PORT || process.env.PORT || 3000)
const host = process.env.NITRO_HOST || process.env.HOST

server.listen(port, host, () => console.info(`Listening on ${host ?? '*'}:${port}`))

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(() => process.exit(0))
  })
}
