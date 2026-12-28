// Homeowners, "want a socket here, and a light there": tapped onto the wall in Walk, at the very places where they turn up in the film's own room.
import { start, show, take } from './film.mjs'
import { readFileSync } from 'node:fs'
const J = JSON.parse(readFileSync(`${process.env.FILMS}/paths/propose.json`)).frames, only = process.argv[2] === 'look'
const p = await start({ w: 390, h: 797, scale: 3, who: 'pat', bars: true })
await show(p, 'customer', 0); await p.click('~Look round'); await p.come(() => !!window.__viewer); await p.run(1200, 50); await p.click('=Finish showing round').catch(() => {}); await p.run(300, 50)
await p.S((S) => S.setState((s) => ({ project: { ...s.project, wishes: [] } })))
await p.css('film', '.walk-hint,.wish-bar{display:none!important}'); await p.layers({ plain: false, xray: false, cables: true, labels: false, structure: false, obs: false }); await p.run(400, 50)
await p.eval(() => { const v = window.__viewer; v.full = () => 3; v.resize() })
await p.pane(J[0]); await p.run(200, 50); await p.click('=Propose work'); await p.run(400, 50); await p.click('[data-kind="socket2"]'); await p.pane(J[0]); await p.run(500, 50)
const at = (x, y, z) => p.eval((x, y, z) => { const v = window.__viewer, q = v.camera.position.clone(); v.camera.updateMatrixWorld(); q.set(x, y, z).project(v.camera); const r = document.querySelector('.workspace canvas').getBoundingClientRect(); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height] }, x, y, z)
const r = take(p, only ? 'x-propose' : 'home-propose')
const pane = (i) => p.pane(J[Math.min(i, J.length - 1)])
await p.eval(() => { document.querySelector('.tray-items').scrollLeft += 480 }); await p.run(200, 50)
r.each = async (i) => { await pane(i) }
r.set(330, 760); await r.hold(0.4)
await pane(28); await p.step(1); const a = await at(3.3, 0.45, 3.95); await r.tap(a, { sec: 0.5, press: 3, after: 0.12 })
r.mark('socket'); await r.tap('[data-kind="wall-light"]', { sec: 0.36, press: 2, after: 0.1 })
await r.to(300, 420, 0.4)
await pane(r.n + 9); await p.step(1); const b = await at(1.3, 1.8, 3.95); console.log('light', b, r.n); await r.tap(b, { sec: 0.26, press: 3, after: 0.75 })
r.mark('light'); await r.tap('[data-tour="propose-send"]', { sec: 0.5, press: 3, after: 0 })
await p.come(() => [...document.querySelectorAll('.modal button')].some((e) => e.textContent.trim() === 'Send it')); r.mark('sheet'); await r.hold(0.9)
await r.tap('=Send it', { sec: 0.45, press: 3, after: 1.6 }); r.mark('sent'); r.end()
console.log(p.errors.slice(0, 5)); await p.close()
