import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // Parallel lanes each run their own Vite and Rails, so both ports can be overridden.
    port: Number(process.env.VITE_PORT ?? 5173),
    strictPort: true,
    // Rails serves /api itself, so the path passes through unchanged.
    proxy: { '/api': `http://127.0.0.1:${process.env.API_PORT ?? '3000'}` },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Times render in the local timezone; pinning it keeps assertions the same locally and in CI.
    env: { TZ: 'UTC' },
    // A test with several 3 s waits (asyncUtilTimeout in setup.ts) outlasts the 5 s default under load.
    testTimeout: 10000,
    // e2e/ is Playwright's: the post-deploy smoke, run by `npm run smoke`.
    exclude: [...configDefaults.exclude, 'e2e/**'],
    // A dependency bump can break any test, so `vitest --changed` runs them all.
    forceRerunTriggers: [
      ...configDefaults.forceRerunTriggers,
      '**/package-lock.json',
    ],
  },
})
