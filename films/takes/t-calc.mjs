// Electricians: a circuit that is over on volt drop, its working, and one press that sizes the cable.
import { laptop } from './trade.mjs'
import { take } from './film.mjs'
const quick = process.argv[2] === 'look'
const p = await laptop({ h: 1420, scale: quick ? 0.8 : 2.3 })
await p.S(async (S) => { await S.getState().createProject('8 Orchard Road', true, 'house') }); await p.run(800, 50)
await p.ui({ screen: 'project', tab: 'circuits', panel: 'none', explorer: false }); await p.run(700, 50)
await p.click('[aria-label="Get rid of this"]').catch(() => {}); await p.run(400, 50); await p.css('film', '.toast,.toasts,[class*=toast]{visibility:hidden}'); await p.eval(() => { for (const e of document.querySelectorAll('span,div')) if (!e.children.length && e.textContent.startsWith('Demand about')) e.style.visibility = 'hidden' }); await p.run(2500, 100)
const row = () => p.eval(() => { const e = [...document.querySelectorAll('tr,[role=row]')].find((r) => r.innerText.includes('Garage sockets')); const b = e.getBoundingClientRect(); return [b.x + 260, b.y + b.height / 2] })
const r = take(p, quick ? 'x-calc' : 'trade-calc'); r.log.mouse = true; r.set(720, 700); r.show(1)
await r.hold(0.35); await r.tap(await row(), { sec: 0.45, press: 3, after: 0.1 }); r.mark('open'); await r.hold(1.5)
await r.to(560, 900, 0.5); await r.tap('=Auto-size cable', { sec: 0.45, press: 3, after: 0.1 }); r.mark('sized'); await r.hold(0.5); await r.to(760, 1130, 0.6); r.hide(); await r.hold(1.3)
r.mark('close'); await r.tap('=Close', { sec: 0.35, press: 2, after: 0.1 }); r.mark('list'); r.hide(); await r.hold(1.6)
console.log(await p.eval(() => { const at = (t) => [...document.querySelectorAll('tr,[role=row]')].filter((r) => r.innerText.includes(t)).map((r) => Object.values(r.getBoundingClientRect().toJSON()).slice(0, 4).map(Math.round)); return JSON.stringify([at('Garage sockets')]) }))
r.end(); await p.close()
