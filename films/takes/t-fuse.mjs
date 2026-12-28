// Homeowners, "press a fuse, and see exactly what it looks after".
import { start, show, take } from './film.mjs'
const p = await start({ w: 390, h: 797, scale: 3, who: 'pat', bars: true })
await show(p, 'customer', 0); await p.click('~Look round'); await p.come(() => !!window.__viewer); await p.some(20); await p.click('=Finish showing round').catch(() => {}); await p.some(5)
await p.S((S) => S.setState((s) => ({ project: { ...s.project, wishes: [] } }))); await p.css('film', '.walk-hint,.wish-bar{display:none!important}')
await p.click('=Fuses'); await p.some(30)
// the board itself at the top of the screen
await p.eval(() => { const b = document.querySelector('[data-tour="fuse-board"]'); const s = (e) => { while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; return e ?? document.scrollingElement }; const e = s(b); e.scrollTop += b.getBoundingClientRect().top - 190 }); await p.some(6)
const r = take(p, 'home-fuse'); r.set(250, 600); await r.hold(0.2)
await r.tap('=1', { sec: 0.42, press: 3, after: 0.95 }); r.mark('sheet')
await r.tap('=Show me where', { sec: 0.42, press: 3, after: 0 }); r.mark('where'); await p.come(() => !document.querySelector('.modal')); await r.hold(2.2); r.end()
console.log(p.errors.slice(0, 5)); await p.close()
