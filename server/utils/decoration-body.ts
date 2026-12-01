import type { H3Event } from 'h3'

export async function decorationBody(event: H3Event, limit = 2_500_000): Promise<Record<string, unknown>> {
  if (Number(getHeader(event, 'content-length') || 0) > limit) throw createError({ statusCode: 413, statusMessage: 'The decoration upload exceeds 2.5 MB' })
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of event.node.req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    length += bytes.length
    if (length > limit) throw createError({ statusCode: 413, statusMessage: 'The decoration upload exceeds 2.5 MB' })
    chunks.push(bytes)
  }
  try { const body = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (body && typeof body === 'object' && !Array.isArray(body)) return body } catch {}
  throw createError({ statusCode: 400, statusMessage: 'Upload a valid decoration definition' })
}
