import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Tests live in test/ rather than next to their sources because Nitro scans
// server/utils/**.ts for auto-imports and autoimport-check.mjs walks the same
// tree — a *.test.ts file would be picked up by both.
//
// Deliberately plain vitest rather than defineVitestConfig from @nuxt/test-utils:
// that one installs Nuxt aliases, which makes `useRuntimeConfig` resolve to the
// app-side version and throw outside a Nuxt context. Component tests get their
// own project with the 'nuxt' environment once there is a first component worth
// testing — see stage 6.
export default defineConfig({
  // Only the root alias: app code imports shared/ through ~~ so that Vite never rewrites it into a broken relative path.
  resolve: { alias: { '~~': fileURLToPath(new URL('.', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/setup/globals.ts'],
  },
})
