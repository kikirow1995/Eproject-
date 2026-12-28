// Site developers: how far every plot has got, and what they are handed at the end. All as the developer sees it, on a laptop.
//   node s-pages.mjs progress|certs|board|assets [look]
import { take } from './film.mjs'
import { site } from './site.mjs'
const which = process.argv[2], quick = process.argv[3] === 'look', p = await site({ scale: quick ? 1 : 2 }, { done: which !== 'progress' })
await p.css('film', '.toast,.toasts,[class*=toast]{visibility:hidden!important}')
await p.ui({ tab: { progress: 'progress', certs: 'certs', board: 'circuits', assets: 'assets' }[which] }); await p.run(900, 50)
const r = take(p, `${quick ? 'x-' : ''}site-${which}`); r.log.mouse = true; r.set(900, 640); r.show(0)
const page = '.tab-body, .page-body, .screen-body, .view-body'
const main = await p.eval(() => { const e = [...document.querySelectorAll('.workspace *, main *')].filter((x) => x.scrollHeight > x.clientHeight + 60 && /auto|scroll/.test(getComputedStyle(x).overflowY)).sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0]; if (e) e.dataset.film = 'main'; return e ? [e.className, e.scrollHeight, e.clientHeight] : null })
const see = async (n) => { if (quick) await p.look(`sp-${which}-${n}`) }
if (which === 'progress') {
  await r.hold(1.0); await see(0); const to = await p.eval(() => { const h = [...document.querySelectorAll('h2, h3, .section-title, b')].find((e) => e.textContent.trim() === 'By building'), m = document.querySelector('[data-film=main]'); return h.getBoundingClientRect().top - m.getBoundingClientRect().top - 14 })
  r.mark('down'); await r.scroll('[data-film=main]', to, 0.75); r.mark('plots'); r.show(1); await r.hold(0.5); await see(1); await r.tap('~Plot 5', { sec: 0.45, press: 3, after: 0.1, n: -1 }); r.mark('open'); await r.hold(1.8); await see(2); await r.hold(0.8)
} else {
  await r.hold(0.8); await see(0); r.mark('down'); if (main) await r.scroll('[data-film=main]', which === 'assets' ? 560 : which === 'certs' ? 60 : 90, which === 'assets' ? 2.0 : 1.4); else await r.hold(1.4); await r.hold(0.8); await see(1)
}
console.log(which, JSON.stringify(main), JSON.stringify(r.log.marks), p.errors.slice(0, 3)); r.end(); await p.close()
