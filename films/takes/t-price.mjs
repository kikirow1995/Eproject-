// Electricians: the materials counted off the drawing, scrolled down; then the quote's price, on the job whose invoice comes later.
import { start, showAt, take } from './film.mjs'
import { COMPANY } from './trade.mjs'
const quick = process.argv[2] === 'look'
const p = await start({ w: 1200, h: 820, scale: quick ? 1 : 2.2, touch: false, who: 'boss' })
await showAt(p, 'office', 'Every job'); await p.css('film', '.toast,.toasts,[class*=toast]{visibility:hidden!important}')
await p.S((S, c) => S.setState((s) => ({ settings: { ...s.settings, company: { ...s.settings.company, ...c } } })), COMPANY)
await p.wait(async () => { const { useStore } = await import('/src/model/store.ts'), s = useStore.getState(); await s.openProject(s.index.find((m) => m.name === '8 Orchard Road').id) }); await p.run(800, 50)
console.log(await p.S((S) => S.getState().project?.name))
await p.ui({ screen: 'project', tab: 'more', moreView: 'prices', pricePage: 'materials', explorer: false, panel: 'none' }); await p.run(900, 50); await p.come(() => /Cost of materials/.test(document.body.innerText)); await p.run(500, 50); if (quick) await p.look('m-0')
const r = take(p, quick ? 'x-price' : 'trade-price'); r.log.mouse = true; r.set(760, 560); r.show(0)
await r.hold(0.4); r.mark('scroll')
await p.eval(() => { const e = [...document.querySelectorAll('*')].filter((x) => x.scrollHeight > x.clientHeight + 300 && getComputedStyle(x).overflowY !== 'visible').sort((a, b) => b.clientHeight - a.clientHeight)[0]; e.setAttribute('data-roll', '1') })
await r.scroll('[data-roll]', 1500, 1.7); r.mark('down'); if (quick) await p.look('m-1'); await r.hold(0.15)
await r.scroll('[data-roll]', -1500, 0.7); r.show(1)
await r.tap('=Quote', { sec: 0.4, press: 3, after: 0.05 }); r.mark('quote'); await r.hold(1.3); if (quick) await p.look('m-2')
console.log(p.errors.slice(0, 3)); r.end(); await p.close()
