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
      // a newer version takes over once it is on the device, so that loading the app again always gives the newest. The files
      // of the one that is open are kept for it by public/older.js, and it says that there is a newer one: src/platform/newer.ts
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png', 'certiphase-192.png', 'certiphase-512.png', 'certiphase-180.png', 'certiphase-maskable.png'],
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
        // held down on a home screen, it can be opened on that side straight away. That side can be put there on its own as well: see public/certiphase.webmanifest
        ...(accounts(mode) ? { shortcuts: [{ name: 'Certiphase', url: './#certiphase', icons: [{ src: 'certiphase-192.png', sizes: '192x192', type: 'image/png' }] }] } : {}),
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,ttf}'],
        // come with jsPDF for putting web pages into a PDF, which this app never does
        globIgnores: ['**/html2canvas*', '**/purify*', '**/index.es-*', 'older.js'],
        importScripts: ['older.js'],
        skipWaiting: true,
        // the very first visit is kept on the device too, without the page being opened again
        clientsClaim: true,
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        // what comes from elsewhere hardly ever changes: in files of its own it is not fetched again with every new version of the app
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|zustand|immer|use-sync-external-store)[\\/]/, priority: 3 },
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 2 },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 2 },
          ],
        },
      },
    },
    outDir: mode === 'embed' ? 'dist-embed' : 'dist',
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // the styles are read as they are written by the tests that go over them: left out, they would be read as empty
    css: { include: [/\?raw$/] },
    // a slow machine with everything running at once is not a fault
    testTimeout: 20000,
  },
})) as never)
