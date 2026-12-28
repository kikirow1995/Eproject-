// Electricians: three readings typed on the phone, and the certificate's own page before and after them.
import { start, take } from './film.mjs'
import { COMPANY } from './trade.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
const quick = process.argv[2] === 'look', S0 = process.env.FILMS
const p = await start({ w: 390, h: 797, bars: true, scale: quick ? 1.5 : 3 })
await p.S((S, c) => S.setState((s) => ({ settings: { ...s.settings, company: { ...s.settings.company, ...c } } })), COMPANY)
await p.S(async (S) => { await S.getState().createProject('8 Orchard Road', true, 'house') }); await p.run(800, 50); await p.css('film', '.toast,.toasts,[class*=toast]{visibility:hidden!important}')
const was = await p.S((S) => JSON.stringify(S.getState().project.circuits.find((x) => x.name === 'Cooker').test)); console.log(was)
// all but three of the cooker's readings are in
await p.S((S) => S.getState().mutate((d) => { const c = d.circuits.find((x) => x.name === 'Cooker'); delete c.test.r1r2; delete c.test.zs; delete c.test.rcdMs; delete c.test.rcd1; for (const o of d.circuits) if (o.name === 'Garage sub-main') o.test.r1r2 = 0.07 }))
console.log(await p.S((S) => JSON.stringify(S.getState().project.circuits.find((x) => x.name === 'Cooker').test)))
const paper = async (name) => { const b = await p.wait(async () => { const { useStore } = await import('/src/model/store.ts'), s = useStore.getState(), { newCertificate } = await import('/src/certs/autofill.ts'), { pdfFile } = await import('/src/certs/pdf.ts'), forms = await import('/src/certs/forms.ts').catch(() => ({})), P = s.project; const c = newCertificate('eic', P, s.settings, {}); const a = await import('/src/certs/actions.ts'); const f = await a.makePdf(c, P); const u = new Uint8Array(await f.blob.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t) }); writeFileSync(`${S0}/pdf/${name}.pdf`, Buffer.from(b, 'base64')) }
await paper('eic-before')
await p.ui({ screen: 'project', tab: 'test', testView: 'schedule', panel: 'none', explorer: false }); await p.run(500, 50)
await p.ui({ guideBoard: await p.S((S) => S.getState().project.boards[0].id) }); await p.run(900, 50); await p.click('.modal .modal-foot button', -1); await p.run(700, 50); if (quick) await p.look('g-1')
const r = take(p, quick ? 'x-test' : 'trade-test'); r.set(300, 600); r.show(0)
await r.hold(0.25); r.show(1)
const next = async (k, wait = 0.22) => { await r.tap('.modal .modal-foot button', { sec: 0.28, press: 3, after: 0.05, n: -1 }); r.mark(k); await r.hold(wait) }
await r.tap('.modal input:not([type=checkbox])', { sec: 0.3, press: 2, after: 0 })
await r.type('0.12', 13); r.mark('typed1'); await r.hold(0.3); if (quick) await p.look('g-2')
await next('next1'); await next('live', 0.3); r.mark('zs'); await r.type('0.49', 13); r.mark('typed2'); await r.hold(0.3); if (quick) await p.look('g-3')
await next('next2'); r.mark('rcd'); await r.type('26', 11); r.mark('typed3'); await r.hold(0.3); if (quick) await p.look('g-4')
await next('next3', 0.5)
r.hide(); await r.hold(0.7); if (quick) await p.look('g-5')
console.log(await p.S((S) => JSON.stringify(S.getState().project.circuits.find((x) => x.name === 'Cooker').test)))
await paper('eic-after')
console.log(p.errors.slice(0, 3)); r.end(); await p.close()
