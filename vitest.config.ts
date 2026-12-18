import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Tests live in test/ rather than next to their sources because Nitro scans
// server/utils/**.ts for auto-imports and autoimport-check.mjs walks the same
// tree — a *.test.ts file would be picked up by both.
//
// Deliberately plain vitest rather than defineVitestConfig from @nuxt/test-utils:
// that one installs Nuxt aliases, which makes `useRuntimeConfig` resolve to the
// app-side version and throw outside a Nuxt context.
export default defineConfig({
  // Compile the actual SFC for isolated Vue tests. Loading Nuxt's full Vite
  // plugins here would replace the Nitro globals used by the server tests.
  plugins: [{
    name: 'test-vue-sfc',
    async transform(source, filename) {
      if (!filename.endsWith('.vue')) return
      const { parse, compileScript } = await import('vue/compiler-sfc')
      const { transpileModule, ModuleKind, ScriptTarget } = await import('typescript')
      const { descriptor, errors } = parse(source, { filename })
      if (errors.length) throw errors[0]
      const { content } = compileScript(descriptor, { id: 'test', inlineTemplate: true })
      return transpileModule(content, {
        compilerOptions: { module: ModuleKind.ESNext, target: ScriptTarget.ESNext },
      }).outputText
    },
  }],
  resolve: { alias: {
    '~~': fileURLToPath(new URL('.', import.meta.url)),
    '~': fileURLToPath(new URL('./app', import.meta.url)),
  } },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/setup/globals.ts'],
  },
})
