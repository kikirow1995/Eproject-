import { readFileSync, rmSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type ViteDevServer } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { type Film, FILMS } from './src/films/films.ts'
import { filmPage, saidIn } from './src/films/page.ts'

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

type Emit = { emitFile(f: { type: 'asset'; fileName: string; source: string }): void }

// Each of the creator's films has a page of its own, for whoever is sent a link to it. The films themselves are in public/films.
const films = (mode: string) => {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key } = loadEnv(mode, '.', 'VITE_')
  const page = (f: Film) => filmPage(f, saidIn(readFileSync(`public/films/${f.id}/captions.vtt`, 'utf8')), accounts(mode) ? { url, key } : undefined)
  return {
    name: 'films',
    generateBundle(this: Emit) {
      if (mode !== 'embed') for (const f of FILMS) this.emitFile({ type: 'asset', fileName: `films/${f.id}/index.html`, source: page(f) })
    },
    // nobody signs in to the copy inside a frame, so nobody has any use for them there
    closeBundle() {
      if (mode === 'embed') rmSync('dist-embed/films', { recursive: true, force: true })
    },
    configureServer(server: ViteDevServer) {
      server.middlewares.use((ask, answer, next) => {
        const f = FILMS.find((x) => ask.url?.split('?')[0].endsWith(`/films/${x.id}/`))
        if (!f) return next()
        answer.setHeader('content-type', 'text/html; charset=utf-8')
        answer.end(page(f))
      })
    },
  }
}

// Asked for by the website that serves the copy with accounts: no other site may show it inside its own
// page, and the address of a page is not passed on to anybody else.
const headers = {
  name: 'headers',
  generateBundle(this: Emit) {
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
    films(mode),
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
        // the first three come with jsPDF for putting web pages into a PDF, which this app never does. The two after them open scans that few people
        // ever have: they are fetched with the first PDF somebody opens (src/platform/pdf.ts), and kept by public/older.js from then on
        globIgnores: ['**/html2canvas*', '**/purify*', '**/index.es-*', '**/jbig2-*', '**/openjpeg-*', 'older.js', 'films/**'],
        // the page of a film is one of its own, and not somewhere in the app
        navigateFallbackDenylist: [/\/films\//],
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
            // left to itself each icon is a file of its own, a hundred of them, every one to be asked for and kept on the device. The ones a page or two use stay with those pages
            { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/, priority: 2, minShareCount: 3 },
            // each lesson is written in a file of its own, and they are all fetched together or not at all. What they take their figures from stays where it
            // is: left to itself a group takes that in as well, and whatever else uses any of it, the first page among them, then waits for every lesson
            { name: 'lesson-words', test: /src[\\/]model[\\/]lessons[\\/]/, includeDependenciesRecursively: false },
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
    // the first of them brings in all that the tests of its file go over
    hookTimeout: 30000,
  },
})) as never)
