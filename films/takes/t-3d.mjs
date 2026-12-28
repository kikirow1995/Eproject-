// Homeowners: the glass house of the opening, in the app, from the very same place.
import { start, show, take } from './film.mjs'
import { readFileSync } from 'node:fs'
const J = JSON.parse(readFileSync(`${process.env.FILMS}/paths/glass.json`)).frames.filter((f) => f.f >= 294 && f.f <= 424), K = 5
const p = await start({ w: 390, h: 797, scale: K, who: 'pat', bars: true })
await show(p, 'customer', 0); await p.click('~Look round'); await p.come(() => !!window.__viewer); await p.run(1200, 50); await p.click('=Finish showing round').catch(() => {}); await p.run(300, 50)
await p.S((S) => S.setState((s) => ({ project: { ...s.project, wishes: [] } }))); await p.click('=3D'); await p.run(600, 50)
await p.css('film', '.walk-hint,.wish-bar{display:none!important}')
await p.layers({ allLevels: true, roof: true, labels: false, obs: false, structure: false, cables: true, plain: false, xray: true }, { operate: true }); await p.run(900, 50); await p.click('=All on'); await p.run(500, 50); await p.css('hud', '.op-hud{display:none!important}')
await p.eval((k) => { const v = window.__viewer; v.full = () => k; v.resize() }, K); await p.orb(J[0]); await p.run(300, 50)
const r = take(p, 'home-3d'); // the picture draws nearer as the phone grows smaller, so that the house still fills it
const io = (u) => (u = Math.min(1, Math.max(0, u)), u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2), mix = (a, b, k) => a + (b - a) * k
r.each = async (i) => { const t = (294 + i) / 30, k = io((t - 10.25) / 1.9); await p.orb(J[Math.min(i, J.length - 1)], mix(1920, 1120, k), mix(960, 1130, k), mix(540, 640, k)) }
await r.hold(J.length / 30); r.end(); console.log(p.errors.slice(0, 5)); await p.close()
