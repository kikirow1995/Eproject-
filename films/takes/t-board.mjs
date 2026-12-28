// Electricians: a photo of a board, read in, checked against the photo, and put on the certificate.
import { start, showAt, take } from './film.mjs'
const S0 = process.env.FILMS, quick = process.argv[2] === 'look'
const p = await start({ w: 1200, h: 980, scale: quick ? 1 : 2.2, touch: false, who: 'boss' })
await showAt(p, 'office', 'Take a photo of the board')
await p.come(() => !!document.querySelector('.modal .bp-shots img')).catch(async () => { await p.click('[data-tour="board-photo"]'); await p.run(600, 50) })
await p.file('.modal .bp-add input', `${S0}/pdf/board2000.jpg`); await p.come(() => document.querySelectorAll('.modal .bp-shots img').length > 1); await p.run(500, 50)
await p.click('=Take off photo 1'); await p.run(500, 50); await p.css('film', '.toast,.toasts,[class*=toast]{visibility:hidden} .bp-list > p.tiny.faint{display:none}')
await p.click('=Read it'); await p.come(() => !!document.querySelector('.modal .bp-check')); await p.run(1200, 50)
// everything folded, the whole photo
await p.eval(() => document.querySelector('.bp-item.open .bp-name')?.click()); await p.run(1200, 50)
await p.eval(() => { const b = [...document.querySelectorAll('.bp-tools button')].find((x) => /whole/i.test(x.getAttribute('aria-label') ?? '')); if (b && !b.classList.contains('on')) b.click() }); await p.run(1200, 50)
if (quick) await p.look('bd-0')
const r = take(p, quick ? 'x-board' : 'trade-board'); r.log.mouse = true; r.set(900, 820); r.show(0)
await r.hold(0.4); r.show(1)
r.mark('list'); await r.hold(0.5); if (quick) await p.look('bd-1')
await r.tap('.bp-item[data-line="8"] .bp-name', { sec: 0.4, press: 2, after: 0.05 }); r.mark('doubt'); await r.hold(1.5); if (quick) await p.look('bd-9')
await r.tap('~These are right', { sec: 0.45, press: 3, after: 0.05 }); r.mark('right'); await r.hold(1.1); if (quick) await p.look('bd-10')
await r.tap('~These are right', { sec: 0.45, press: 3, after: 0.05 }); r.mark('right2'); await r.hold(1.0); if (quick) await p.look('bd-12')
await r.tap('.modal .modal-foot .btn.primary', { sec: 0.5, press: 3, after: 0.05 }); r.mark('put'); await r.hold(0.3); r.hide(); await r.hold(0.4); await p.eval(() => { const e = document.querySelector('.cx-rowhead'); (e.closest('table') ?? e).scrollIntoView({ block: 'start' }); const s = e.closest('.scroll, main, .page') ; for (let q = e; q; q = q.parentElement) if (q.scrollHeight > q.clientHeight + 40 && getComputedStyle(q).overflowY !== 'visible') { q.scrollTop -= 150; break } }); await p.run(400, 50); r.mark('table'); await r.hold(1.6); if (quick) await p.look('bd-11')
console.log(p.errors.slice(0, 3)); r.end(); await p.close()
