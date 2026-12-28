// Homeowners: the certificates, all in one place, and when the next test is due.
import { start, show, take } from './film.mjs'
const p = await start({ w: 390, h: 797, scale: 3, who: 'pat', bars: true })
await show(p, 'customer', 0)
await p.click('=Accept it'); await p.some(20); await p.run(12000, 100)
const down = async () => { await p.eval(() => { const b = [...document.querySelectorAll('button')].filter((e) => e.textContent.trim() === 'Certificates')[0]; const s = (e) => { while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; return e ?? document.scrollingElement }; s(b).scrollTop += b.getBoundingClientRect().bottom - 560 }); await p.some(10) }
await down(); await p.click('=Certificates'); await p.some(40); await p.click('=PDF'); await p.some(80); await p.click('=Close'); await p.some(10); await p.click('=Home'); await p.some(20)
await down()
const r = take(p, 'home-certs'); r.set(310, 700); await r.hold(0.3)
await r.tap('=Certificates', { sec: 0.45, press: 3, after: 0 }); await p.come(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'PDF')); r.mark('list'); await r.hold(0.8)
await r.tap('=PDF', { sec: 0.4, press: 3, after: 0 }); await p.come(() => /\d+ pages?/.test(document.body.innerText) && !!window.__find('=Save')); await p.some(25); r.mark('pdf'); await r.hold(0.7); r.hide()
const sc = await p.eval(() => { const c = [...document.querySelectorAll('img, canvas')].sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0]; if (!c) return 'none'; let e = c; while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; e.id = 'pdfs'; return [e.scrollHeight, e.clientHeight, e.className] }); console.log(sc)
await r.scroll('#pdfs', 560, 1.1); r.mark('p2'); await r.hold(0.3); await r.scroll('#pdfs', 560, 1.1); await r.hold(1.0); r.end()
console.log(p.errors.slice(0, 5)); await p.close()
