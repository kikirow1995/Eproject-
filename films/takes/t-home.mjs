// Homeowners, "walk from room to room": the walking view as a window on the film's own room, its cables showing.
import { start, show, take, part } from './film.mjs'
import { readFileSync } from 'node:fs'
const J = JSON.parse(readFileSync(`${process.env.FILMS}/paths/walk.json`)).frames
const p = await start({ w: 390, h: 797, scale: 3, who: 'pat', bars: true })
await show(p, 'customer', 0); await p.click('~Look round'); await p.come(() => !!window.__viewer); await p.run(1200, 50); await p.click('=Finish showing round').catch(() => {}); await p.run(300, 50)
await p.S((S) => S.setState((s) => ({ project: { ...s.project, wishes: [] } })))
await p.css('film', '.walk-hint,.wish-bar{display:none!important}'); await p.layers({ plain: false, xray: false, cables: true, labels: false, structure: false, obs: false }); await p.run(600, 50)
await p.eval(() => { const v = window.__viewer; v.full = () => 3; v.resize() }); await p.pane(J[0]); await p.run(200, 50)
// the thumb on the stick, pushing it forward as the camera goes
const [x, y] = await p.where('.joystick'); await p.mouse('mouseMoved', x, y); await p.mouse('mousePressed', x, y); await p.step(33)
const r = take(p, 'home-walk')
await r.on(J.length, async (u, i) => { const push = Math.min(1, i / 12) * (i > 128 ? Math.max(0, (146 - i) / 18) : 1), a = [x + Math.sin(i / 23) * 5, y - 34 * push]; r.set(...a); await p.mouse('mouseMoved', ...a, { button: 'left', buttons: 1 }); await p.pane(part(J, i)) })
r.end(); console.log(p.errors.slice(0, 5)); await p.close()
