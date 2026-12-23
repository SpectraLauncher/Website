// All security headers in one place. They used to sit in `routeRules`, but the
// CSP has to name the analytics origin, which is only known at run time.
//
// `script-src` still needs 'unsafe-inline': Nuxt emits inline bootstrap and
// colour-mode scripts, and there is no nonce support without pulling in
// nuxt-security. The directive is still worth having — it stops a script from
// being loaded off an attacker-chosen host, which is the common case — but it
// is weaker than the launcher's CSP in tauri.conf.json.
//
// 'unsafe-inline' is the ceiling here. Add nuxt-security for nonces
// if inline-script injection ever becomes a realistic risk.

import { decorationSalesOpen } from '../utils/decoration-catalog'

const TURNSTILE = 'https://challenges.cloudflare.com'
// Paddle.js and its checkout frame, only while decorations are on sale and a client token is configured.
const PADDLE_SCRIPT = 'https://cdn.paddle.com'
const PADDLE_FRAMES = 'https://buy.paddle.com https://sandbox-buy.paddle.com'
// Google Tag Manager and the Google Analytics it loads; the script runs only after consent.
const GOOGLE_SCRIPT = 'https://www.googletagmanager.com'
const GOOGLE_CONNECT = 'https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com'

const paddleOn = () => Boolean(useRuntimeConfig().public.paddleClientToken) && decorationSalesOpen()

function originOf(url: string): string | null {
  try {
    return url ? new URL(url).origin : null
  } catch {
    return null
  }
}

let cached: string | null = null

function policy(): string {
  if (cached) return cached

  const umami = originOf(String(useRuntimeConfig().public.umamiSrc || ''))
  const extra = umami ? ` ${umami}` : ''
  const paddle = paddleOn() ? ` ${PADDLE_SCRIPT}` : ''
  const paddleFrames = paddle ? ` ${PADDLE_FRAMES}` : ''
  const board = originOf(String(useRuntimeConfig().public.roadmapUrl || ''))
  const gtm = useRuntimeConfig().public.gtmId ? ` ${GOOGLE_SCRIPT}` : ''
  const gtmConnect = gtm ? ` ${GOOGLE_CONNECT}` : ''

  cached = [
    `default-src 'self'`,
    `base-uri 'self'`,
    `object-src 'none'`,
    `frame-ancestors 'self'`,
    `form-action 'self'`,
    `script-src 'self' 'unsafe-inline' ${TURNSTILE}${extra}${paddle}${gtm}`,
    `style-src 'self' 'unsafe-inline'${paddle}`,
    // Avatars come from R2, Discord, Google, GitHub and Mojang; skins and heads
    // from textures.minecraft.net and mc-heads.net. Enumerating them would break
    // on the next OAuth provider, so images are allowed from any https origin.
    `img-src 'self' data: blob: https:`,
    `font-src 'self' data:`,
    `connect-src 'self' ${TURNSTILE}${extra}${paddle}${gtmConnect}`,
    // YouTube players in project descriptions; app/utils/markdown.ts builds only this host.
    // The board on /roadmap, when its address is set.
    `frame-src ${TURNSTILE} https://www.youtube-nocookie.com${paddleFrames}${board ? ` ${board}` : ''}`,
    `worker-src 'self' blob:`,
    `manifest-src 'self'`,
  ].join('; ')

  return cached
}

export default defineEventHandler((event) => {
  setResponseHeaders(event, {
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy':
      `camera=(), microphone=(), geolocation=(), payment=(${paddleOn() ? PADDLE_FRAMES.split(' ').map(origin => `"${origin}"`).join(' ') : ''})`,
    'content-security-policy': policy(),
  })
})
