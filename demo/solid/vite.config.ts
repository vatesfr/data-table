import { defineConfig } from 'vite'
import { resolve } from 'path'
import solid from 'vite-plugin-solid'
import { DEV_PORTS } from '../../scripts/dev-ports.mjs'

export default defineConfig({
  base: process.env.VITE_BASE_URL ?? '/',
  server: { port: DEV_PORTS.solid, strictPort: true },
  plugins: [solid()],
  resolve: {
    alias: {
      '@vates/data-table-core': resolve(import.meta.dirname, '../../packages/core/src'),
      '@vates/data-table-solid': resolve(import.meta.dirname, '../../packages/solid/src/index.ts'),
    },
  },
})
