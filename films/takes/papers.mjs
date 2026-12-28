// the paperwork of the made-up company as files
import { start, show } from './film.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
const S0 = process.env.FILMS, p = await start({ w: 1200, h: 750, scale: 1, touch: false }); mkdirSync(`${S0}/pdf`, { recursive: true })
await show(p, 'office', 0); await p.run(300, 50)
const got = await p.wait(async () => {
  const { useStore } = await import('/src/model/store.ts'), st = useStore.getState(), a = await import('/src/certs/actions.ts'), q = await import('/src/features/papers.ts'), out = {}
  const b64 = async (f) => { const u = new Uint8Array(await f.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }
  await st.openProject(st.index.find((m) => m.name === '8 Orchard Road').id); const P = useStore.getState().project; const facts = { certs: P.certificates.map((c) => [c.number, c.formId, c.status, c.id]), keys: Object.keys(P).join(), quotes: [P.quote, ...(P.quotes ?? [])].filter(Boolean).map((x) => [x.number, x.title, x.invoice?.number, x.id, x.lines?.length]), points: P.points.length, cables: P.cables.length }
  for (const c of P.certificates) { const f = await a.makePdf(c, P); if (f) out['cert-' + c.number] = await b64(f) }
  for (const x of [P.quote, ...(P.quotes ?? [])].filter(Boolean)) { const f = await q.makePaper(P, x, 'quote'); if (f) out['quote-' + x.number] = await b64(f); if (x.invoice) { const g = await q.makePaper(P, x, 'invoice'); if (g) out['invoice-' + x.invoice.number] = await b64(g) } }
  return { facts, out }
})
const { boardSvg } = await p.wait(async () => { const m = await import('/src/tour/aBoard.ts'); return { boardSvg: m.boardSvg() } }); writeFileSync(`${S0}/pdf/board.svg`, boardSvg)
console.log(JSON.stringify(got.facts)); for (const [k, v] of Object.entries(got.out)) { writeFileSync(`${S0}/pdf/${k}.pdf`, Buffer.from(v, 'base64')); console.log(k, v.length) }
await p.close()
