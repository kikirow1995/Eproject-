// "Something's failed? Point to it, say what's wrong, and choose a day that keeps you open": the light that is out, on a tablet held up in the office itself.
import { readFileSync } from 'node:fs'
import { named, office, quick, take } from './work.mjs'
const PATH = JSON.parse(readFileSync(`${process.env.FILMS}/paths/fault.json`)), J = PATH.frames
const p = await office('tablet', { tab: 'model', mode: 'walk' }), see = async (n) => { if (quick) await p.look(`wo-${n}`) }
const pane = (i) => { const f = J[Math.max(0, Math.min(i, J.length - 1))]; return p.pane(f, PATH.F, 1920, 1080, f.up - 1.6) }
await p.S((S) => { const q = S.getState().project, b = q.buildings[0]; S.getState().setUi({ buildingId: b.id, levelId: b.levels[1].id, selection: null }) })
await p.css('film2', '.walk-hint,.look-at,.share-bar,.read-only-bar,[data-tour="offer-bar"],.minimap,.joystick{display:none!important}')
await p.layers({ plain: true, cables: false, labels: false, obs: false, ceilings: true, structure: false, xray: false }); await p.run(900, 50); await p.sharp3d(); await pane(60); await p.run(400, 50); await see(0)
const on = (x, y, z) => p.eval((x, y, z) => { const v = window.__viewer, q = v.camera.position.clone(); v.camera.updateMatrixWorld(); q.set(x, y, z).project(v.camera); const b = document.querySelector('.workspace canvas').getBoundingClientRect(); return [b.left + (q.x + 1) / 2 * b.width, b.top + (1 - q.y) / 2 * b.height] }, x, y, z)
await p.click('~Explain a job'); await p.run(500, 50); await see(1); await pane(0); await p.run(100, 50)
const r = take(p, named('work-fault')); r.set(1080, 760); r.show(0); let k = 0; r.each = async () => { await pane(k++) }
await r.hold(1.25); r.show(1); const at = await on(10.5, 6.38, 4.0); console.log('panel at', at.map(Math.round)); r.mark('tap'); await r.tap(at, { sec: 0.45, press: 3, after: 0.1 }); await p.come(() => !!document.querySelector('.step-sheet')); await r.hold(0.45); await see(2)
r.each = null; await r.tap('.step-sheet textarea', { sec: 0.3, press: 2, after: 0 }); r.mark('type'); r.hide(); await r.type('This light has failed.', 26); await r.hold(0.3); await see(3)
r.show(1); r.mark('finish'); await r.tap('[data-tour="step-finish"]', { sec: 0.3, press: 3, after: 0.1 }); await r.hold(0.3); await p.come(() => !!document.querySelector('[data-tour="explain-send"]')); r.mark('send'); await r.tap('[data-tour="explain-send"]', { sec: 0.3, press: 3, after: 0 }); await p.come(() => [...document.querySelectorAll('.modal button')].some((e) => e.textContent.trim() === 'Send it')); await r.hold(0.5); await see(4)
console.log(await p.eval(() => { const b = document.querySelector('.modal-body'); return [b.scrollHeight, b.clientHeight, b.innerText.slice(0, 900)] }))
const y0 = await p.eval(() => { const b = document.querySelector('.modal-body'), d = [...b.querySelectorAll('button')].find((e) => e.textContent.trim() === '10'); return d ? b.scrollTop + d.getBoundingClientRect().top - b.getBoundingClientRect().top - b.clientHeight * 0.6 : 0 })
r.mark('sheet'); if (y0 > 0) await r.scroll('.modal-body', y0, 0.5); r.mark('days'); await r.tap('=10', { sec: 0.35, press: 3, after: 0.6 }); await see(5)
r.mark('go'); await r.tap('=Send it', { sec: 0.4, press: 3, after: 0.1 }); r.mark('sent'); await r.hold(1.3); r.hide(); await see(6)
console.log(JSON.stringify(r.log.marks), p.errors.slice(0, 3)); r.end(); await p.close()
