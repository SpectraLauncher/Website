// https://nuxt.com/docs/api/configuration/nuxt-config
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { TOOLS } from './app/utils/tools'
import { docPages } from './shared/utils/docs'
import { LAUNCHER_REPO_URL } from './shared/utils/launcher-links'

// Named NUXT_PUBLIC_CATALOG_PUBLIC because the value has to survive two
// different moments, and only that prefix works for the later one.
//
// At build time it shapes robots.txt and the sitemap's exclude list below, which
// are module options and are fixed when the bundle is made. At run time Nuxt
// overrides runtimeConfig.public.catalogPublic from the env var named after the
// key path - which is this name, and nothing else. Read under any other name the
// flag bakes as false and no deployment setting can ever move it.
//
// The image is built without the deployment's environment, so setting this only
// in the deployment opens the gate while leaving robots.txt and the sitemap shut.
// That mismatch is deliberate and one-directional: the catalog becomes reachable
// but not indexed. Opening it to crawlers as well needs a rebuild with this
// variable set.
const CATALOG_PUBLIC = process.env.NUXT_PUBLIC_CATALOG_PUBLIC === 'true'

const toolArtworkHash = createHash('sha256')
for (const { bg } of TOOLS) {
  if (bg) toolArtworkHash.update(readFileSync(new URL(`./public${bg}`, import.meta.url)))
}
const TOOL_ARTWORK_VERSION = toolArtworkHash.digest('hex').slice(0, 12)

// Every URL prefix the catalog owns. While CATALOG_PUBLIC is off these join
// PRIVATE_PATHS, which is what keeps them out of robots.txt and the sitemap.
// They are never prerendered, which is what keeps them out of llms.txt and the
// markdown mirrors nuxt-ai-ready writes for prerendered pages.
const CATALOG_PATHS = [
  '/mod', '/plugin', '/pack', '/shader', '/resourcepack', '/datapack', '/schematic', '/server', '/addon', '/org', '/project',
  '/collection', '/decorations', '/search'
]

// One person's own pages. These never belong in a sitemap, whatever the catalog
// flag says, so they are listed apart from the paths that open with it.
const ACCOUNT_PATHS = [
  // Everything behind the account panel now lives under one prefix, and both
  // consumers of this list - robots.disallow and sitemap.exclude - match by
  // prefix, so the eleven pages under it need naming once.
  '/dashboard',
  '/account', '/oauth',
]

const PRIVATE_PATHS = [
  '/admin',
  '/auth/login',
  '/auth/reset-password',
  '/secret',
  '/pay',
  '/news/unsubscribe',
  '/news/confirm',
  '/launcher/auth',
  '/s/',
  ...ACCOUNT_PATHS,
  ...(CATALOG_PUBLIC ? [] : CATALOG_PATHS)
]

const PRERENDER = [
  '/tools',
  '/docs',
  '/docs/api',
  ...docPages(CATALOG_PUBLIC).map(slug => `/docs/${slug}`),
  ...TOOLS.filter(tool => tool.page).map(tool => `/tools/${tool.id}`),
  // Legal pages are rendered per request: they show the contact address, the
  // controller and the decoration sections, all of which come from the
  // deployment's environment, which the image build never sees.
]

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },


  // Nuxt scans app/utils one level deep. The Minecraft tool helpers live in
  // app/utils/mc, and everything that uses them does so unqualified — without
  // this they are undefined at runtime and every /tools page answers 500, while
  // the build itself stays green.
  imports: {
    dirs: ['utils/**'],
  },

  runtimeConfig: {
    adminEmails: process.env.ADMIN_EMAILS || '',
    cosmeticsPublic: false,
    // Paddle sells decorations. Set at run time with NUXT_PADDLE_API_KEY and
    // NUXT_PADDLE_WEBHOOK_SECRET; purchases stay off while either is empty.
    paddleApiKey: '',
    paddleWebhookSecret: '',

    public: {

      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://usespectra.app',
      toolArtworkVersion: TOOL_ARTWORK_VERSION,
      // One flag for the whole catalog, and it lives in the public config so the
      // navigation can avoid linking at routes that would answer 404. It is not a
      // secret: what protects the catalog is the server guard, not the absence
      // of a link. See server/utils/catalog-gate.ts.
      catalogPublic: CATALOG_PUBLIC,
      // The board shown on /roadmap. Empty hides the page and every link to it.
      roadmapUrl: process.env.NUXT_PUBLIC_ROADMAP_URL ?? 'https://kanban.denalify.com/embed/da3b3a2fe6749668ee0904002d2ee095c13930037afb2559a21c187e775875d8',
      umamiSrc: process.env.NUXT_PUBLIC_UMAMI_SRC || '',
      umamiId: process.env.NUXT_PUBLIC_UMAMI_ID || '',
      // Google Tag Manager, loaded only after a visitor accepts analytics cookies. Empty turns it off.
      gtmId: process.env.NUXT_PUBLIC_GTM_ID ?? 'GTM-ND7N4PDZ',
      controller: process.env.NUXT_PUBLIC_CONTROLLER || '',
      contactEmail: process.env.NUXT_PUBLIC_CONTACT_EMAIL || '',
      // NUXT_PUBLIC_DECORATION_SALES=true puts priced decorations on sale. Off, every
      // decoration shows as free and the checkout stays closed.
      decorationSales: false,
      // NUXT_PUBLIC_PADDLE_CLIENT_TOKEN and NUXT_PUBLIC_PADDLE_ENV ('sandbox' or 'production').
      paddleClientToken: '',
      paddleEnv: 'sandbox',
    },
  },

  fonts: {
    providers: {
      google: false,
      bunny: false,
      fontshare: false,
      fontsource: false,
      adobe: false,
    },
    families: [
      { name: 'Inter', src: '/fonts/Inter-400.ttf', weight: 400 },
      { name: 'Inter', src: '/fonts/Inter-600.ttf', weight: 600 },
    ],
  },

  css: ['~/assets/css/main.css', '~/assets/css/aero.css'],
  modules: [
    '@nuxt/ui',
    '@nuxtjs/i18n',
    '@nuxtjs/seo',
    'nuxt-ai-ready'
  ],

  nitro: {
    // The Docker entrypoint uses node-listener, which has no static handler by default.
    serveStatic: true,
    serverAssets: [{ baseName: 'cosmetics', dir: './assets/cosmetics' }, { baseName: 'skins', dir: '../public/skins' }],
    // Nitro compiles the server down to es2019 by default, which predates
    // BigInt. Schematic unpacking is built on 64-bit literals (1n, 63n) because
    // that is the shape Minecraft stores block states in, and esbuild cannot
    // lower those - it passes them through and warns on every build that they
    // "may crash at run-time".
    //
    // They do not: the Dockerfile runs node:22, which has had BigInt since 10.4.
    // The target was simply older than the runtime. This affects the server
    // bundle only - the browser build is Vite's and keeps its own target.
    esbuild: {
      options: { target: 'es2022' },
    },

    hooks: {
      async compiled(nitro) {
        if (nitro.options.dev) return
        const { copyFile, mkdir } = await import('node:fs/promises')
        const { dirname, join } = await import('node:path')
        const { createRequire } = await import('node:module')

        const from = join(dirname(createRequire(import.meta.url).resolve('harfbuzzjs')), 'hb.wasm')
        const to = join(nitro.options.output.serverDir, 'node_modules/harfbuzzjs/hb.wasm')

        await mkdir(dirname(to), { recursive: true })
        await copyFile(from, to)
      },
    },
    prerender: {
      crawlLinks: false,
      failOnError: true,
      routes: PRERENDER.flatMap(path => [path, `/pl${path}`])
    }
  },

  site: {
    url: process.env.NUXT_PUBLIC_SITE_URL || 'https://usespectra.app',
    name: 'Spectra',
    description: 'The modern desktop launcher for modded Minecraft, plus free browser tools for players and server owners.',
    defaultLocale: 'en'
  },

  // /login and /reset-password moved under /auth. They are linked from
  // password-reset e-mails and from outside this site, so the old addresses keep
  // answering. A route rule rather than a stub page, so the redirect does not put
  // files back into app/pages that this move exists to clear out — and the
  // non-default locale is prefixed, so each address needs its twin named too.
  routeRules: {
    '/login': { redirect: { to: '/auth/login', statusCode: 301 } },
    '/pl/login': { redirect: { to: '/pl/auth/login', statusCode: 301 } },
    '/reset-password': { redirect: { to: '/auth/reset-password', statusCode: 301 } },
    '/pl/reset-password': { redirect: { to: '/pl/auth/reset-password', statusCode: 301 } },
  },

  robots: {
    disallow: [...PRIVATE_PATHS, '/api/']
  },

  sitemap: {
    exclude: PRIVATE_PATHS.map(path => `${path}**`),
    sources: ['/api/__sitemap__/urls']
  },

  ogImage: {
    // The build prerenders every tool and docs card one after another, and the
    // timeout counts the wait in that queue: at 15 s the last cards failed.
    security: { renderTimeout: 60_000 }
  },

  linkChecker: {
    skipInspections: ['no-error-response']
  },

  schemaOrg: {
    identity: {
      type: 'Organization',
      name: 'Spectra Launcher',
      url: process.env.NUXT_PUBLIC_SITE_URL || 'https://usespectra.app',
      logo: '/logo.png',
      sameAs: [LAUNCHER_REPO_URL]
    }
  },


  colorMode: {
    preference: 'dark',
    fallback: 'dark'
  },

  i18n: {
    strategy: 'prefix_except_default',
    defaultLocale: 'en',
    baseUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://usespectra.app',
    bundle: { optimizeTranslationDirective: false },
    locales: [
      { code: 'en', name: 'English', language: 'en-US', file: 'en.json' },
      { code: 'pl', name: 'Polski', language: 'pl-PL', file: 'pl.json' }
    ],
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'spectra_lang',
      redirectOn: 'root'
    }
  },

  app: {
    layoutTransition: { name: 'layout', mode: 'out-in' },
    head: {
      templateParams: { titleSeparator: '—' },
      htmlAttrs: { class: 'dark' },
      meta: [
        { name: 'theme-color', content: '#05080f' }
      ],
      link: [
        // Keyed so a page can replace it rather than add a second one: a project
        // page wears the project's icon and a profile wears the player's head.
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico', key: 'favicon' }
      ]
    }
  }
})

