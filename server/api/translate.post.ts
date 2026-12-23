// Descriptions of projects, for the launcher. Anonymous: the text is public, and nothing is kept.
const TRANSLATE_MAX = 30_000

export default defineEventHandler(async (event) => {
  rateLimit(event, { key: `translate:${clientIp(event)}`, limit: 20, windowMs: 60_000 })

  const url = process.env.LIBRETRANSLATE_URL
  if (!url) throw createError({ statusCode: 501, statusMessage: 'translation is not configured' })
  if (Number(getHeader(event, 'content-length') ?? 0) > TRANSLATE_MAX * 6) {
    throw createError({ statusCode: 413, statusMessage: 'the text is too long' })
  }

  const { html, to } = await readBody<{ html?: unknown, to?: unknown }>(event) ?? {}
  if (typeof html !== 'string' || !html.trim() || typeof to !== 'string' || !/^[a-z]{2}$/.test(to)) {
    throw createError({ statusCode: 400, statusMessage: 'html and to are required' })
  }
  if (html.length > TRANSLATE_MAX) throw createError({ statusCode: 413, statusMessage: 'the text is too long' })

  const answer = await $fetch<{ translatedText?: string }>('/translate', {
    baseURL: url,
    method: 'POST',
    body: { q: html, source: 'auto', target: to, format: 'html', api_key: process.env.LIBRETRANSLATE_API_KEY || undefined },
    timeout: 50_000,
    retry: 0,
  }).catch(() => null)
  if (typeof answer?.translatedText !== 'string') throw createError({ statusCode: 502, statusMessage: 'the translation failed' })

  return { html: answer.translatedText }
})
