// Homeowners: the quote, seen in place; and yes, with one tap.
import { start, show, take } from './film.mjs'
const p = await start({ w: 390, h: 797, scale: 3, who: 'pat', bars: true })
await show(p, 'customer', 0)
{ const r = take(p, 'home-yes'); r.set(300, 640); await r.hold(0.5); await r.tap('=Accept it', { sec: 0.6, press: 4, after: 3.2 }); r.end() }
await p.click('~Undo'); await p.some(20)
await p.click('=See it in 3D'); await p.come(() => !!window.__viewer); await p.run(3000, 50); await p.click('=Home'); await p.some(20)
await p.css('film', '.walk-hint{display:none!important}'); await p.layers({ plain: false, xray: false, cables: true, labels: false, structure: false, obs: false })
const r = take(p, 'home-quote'); r.set(330, 520); await r.hold(0.65); await r.tap('=See it in 3D', { sec: 0.5, press: 3, after: 0 }); await p.come(() => !!window.__viewer && !!document.querySelector('.workspace canvas')); r.mark('3d'); r.hide()
await r.hold(1.7); r.mark('next'); await r.tap('~Next', { sec: 0.4, press: 3, after: 1.9 }); r.end()
console.log(p.errors.slice(0, 5)); await p.close()
