import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    // preview.html imports the visor from the sibling app: one React for both, or its hooks break.
    dedupe: ['react', 'react-dom'],
    alias: {
      // The visor's map ground (satellite / render), reused by the geo
      // calibration map. Lives in the visor, not in a shared package, because
      // the visor deploys on its own from apps/visor (own lockfile) and the
      // editor only runs locally, where the monorepo's node_modules exist.
      '@map3d': fileURLToPath(new URL('../visor/src/map3d', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('index.html', import.meta.url)),
        preview: fileURLToPath(new URL('preview.html', import.meta.url)),
      },
    },
  },
})
