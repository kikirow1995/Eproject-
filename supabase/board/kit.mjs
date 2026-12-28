// The official kit for talking to Claude, made into one small file for the server function "board". The whole of it is 35 MB, most of it
// of no use there, and there is a limit on how big a function can be. Run it before the functions are sent, or served on a computer:
//   node supabase/board/kit.mjs
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const at = (path) => fileURLToPath(new URL(path, import.meta.url))
const to = at('../functions/_shared/claude.js')
await build({
  configFile: false,
  root: at('../..'),
  logLevel: 'warn',
  publicDir: false,
  ssr: { noExternal: true, target: 'webworker' },
  build: { ssr: at('./claude.mjs'), outDir: at('../functions/_shared'), emptyOutDir: false, target: 'es2022', minify: true, rolldownOptions: { external: /^node:/, output: { format: 'es', entryFileNames: 'claude.js', codeSplitting: false } } },
})
console.log(`The kit for talking to Claude: ${Math.round(statSync(to).size / 1024)} KB`)
