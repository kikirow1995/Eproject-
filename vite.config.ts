import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Relative base so the build runs from any path (GitHub Pages sub-folder, a
// file server, or an embedded viewer) without rebuilding.
//
// `--mode embed` builds the copy that runs inside a hosted viewer frame: no
// service worker or web manifest (frames cannot use them), output in dist-embed.
//
// VITE_SUPABASE_URL and VITE_SUPABASE_KEY switch on signing in (see ACCOUNTS.md). Without them none of
// that is in the app at all.
const accounts = (mode: string) => {
  const env = loadEnv(mode, '.', 'VITE_')
  return mode !== 'embed' && !!env.VITE_SUPABASE_URL && !!env.VITE_SUPABASE_KEY
}

// Asked for by the website that serves the copy with accounts: no other site may show it inside its own
// page, and the address of a page is not passed on to anybody else.
const headers = {
  name: 'headers',
  generateBundle(this: { emitFile(f: { type: 'asset'; fileName: string; source: string }): void }) {
    this.emitFile({ type: 'asset', fileName: '_headers', source: '/*\n  X-Frame-Options: DENY\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n' })
  },
}

export default defineConfig((({ mode }: { mode: string }) => ({
  base: './',
  define: {
    __ACCOUNTS__: JSON.stringify(accounts(mode)),
    // which copy of the app somebody has, for when they say that something is wrong with it
    __BUILD__: JSON.stringify(new Date().toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })),
  },
  plugins: [
    react(),
    accounts(mode) && headers,
    mode !== 'embed' && VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'EProject — Build, Wire, Certify',
        short_name: 'EProject',
        description:
          'Electrical building modelling, wiring, testing and BS 7671 certification.',
        theme_color: '#0d1117',
        background_color: '#0d1117',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,ttf}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 1500,
    outDir: mode === 'embed' ? 'dist-embed' : 'dist',
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // a slow machine with everything running at once is not a fault
    testTimeout: 20000,
  },
})) as never)
