// "One shop, or fifty sites. Ready for the inspector, the insurer, and Monday morning": every place of theirs, each with its last test and its next.
import { biz, named, quick, take } from './work.mjs'
const p = await biz('laptop'), see = async (n) => { if (quick) await p.look(`ws-${n}`) }
await p.css('film', '.toast,.toasts,[class*=toast]{visibility:hidden!important}')
const top = await p.eval(() => { const h = [...document.querySelectorAll('h2')].find((e) => e.textContent.trim() === 'Your builds'); let e = h; while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; e.id = 'home'; return [h.getBoundingClientRect().top - e.getBoundingClientRect().top - 16, e.scrollHeight, e.clientHeight] }); console.log(top)
const r = take(p, named('work-sites')); r.log.mouse = true; r.set(760, 520); r.show(0); await r.hold(0.4); await see(0)
r.mark('down'); await r.scroll('#home', top[0], 0.9); r.mark('sites'); await r.hold(0.7); await see(1); await r.scroll('#home', 560, 1.2); await see(2); await r.scroll('#home', 560, 1.2); await see(3); await r.hold(0.8); r.end()
console.log(p.errors.slice(0, 5)); await p.close()
