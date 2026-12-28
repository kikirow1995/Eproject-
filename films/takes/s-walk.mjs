// Site developers: along the finished street exactly as the film's own camera goes, in at Plot 1's front door and into its kitchen;
// once as it will look and once with the cables showing. In the second, a socket is moved along the wall.
import { start, take, way, ease } from './film.mjs'
import { watched, at3 } from './trade.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const which = process.argv[2] ?? 'a', quick = process.argv[3] === 'look', P = Math.PI, SC = quick ? 1 : 1.8
const OPEN = [[0.0, [-31.0, -7.5, 5.6, 12, 1.5, 3.4, 26]], [2.857, [-29.5, -5.2, 8.8, 12, 0.6, 1.2, 26]], [5.2, [-25.5, -2.6, 9.2, 14, 0.0, 0.8, 26.5]], [7.4, [-16.5, -1.0, 4.6, 18, 0.0, 1.0, 27]], [9.2, [-8.0, -0.9, 2.05, 24, 0.0, 2.1, 27]], [11.6, [1.2, -0.9, 1.75, 30, -0.2, 2.3, 27]]]
// the film's camera, said the app's way: across the plan, down the plan, eye above the ground, which way, how far up, how long a lens
const mine = (t) => { const [x, y, z, a, b, c, lens] = way(OPEN, t), dx = a - x, dz = -(b - y), dy = c - z; return [x, -y, z, Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz)), (lens / 36) * 1920] }
const KEYS = [...[9.7, 9.95, 10.2, 10.45].map((t) => [t, mine(t)]),
  [10.95, [1.3, 1.3, 1.72, 1.22, 0.005, 1330]], [11.38, [4.35, 4.1, 1.70, 0.52, 0.0, 1180]], [11.76, [5.75, 7.7, 1.68, 0.05, 0.0, 1060]], [12.16, [5.86, 10.9, 1.64, 0.0, -0.02, 980]], [12.66, [5.86, 13.6, 1.62, -0.12, -0.04, 920]], [13.12, [5.84, 15.35, 1.62, -0.86, -0.06, 880]], [13.75, [5.74, 16.2, 1.62, -1.72, -0.07, 850]], [14.8, [5.70, 16.38, 1.62, -1.98, -0.075, 840]], [16.75, [5.60, 16.42, 1.62, -2.04, -0.08, 840]],
  [17.72, [2.55, 16.05, 1.60, -3.02, -0.10, 860]], [18.2, [2.42, 16.02, 1.60, -3.08, -0.10, 865]], [20.4, [2.40, 16.0, 1.60, -3.09, -0.10, 875]]]
const [T0, T1] = which === 'a' ? [9.8, 16.8] : [13.6, 20.3]
const p = await start({ w: 1200, h: 675, scale: SC, touch: false, film: 'site' })
await p.S(async (S) => { await S.getState().createProject('Orchard Rise', 'site') }); await p.run(800, 50)
await p.css('film', '.toast,.toasts,[class*=toast],.joystick,.walk-hint,.look-at,.panel.float,[class*=inspector]{visibility:hidden!important}.workspace .minimap{right:10px!important;display:block!important}')
await p.ui({ screen: 'project', tab: 'model', mode: 'walk', panel: 'none', explorer: false, tool: 'select' }); await p.come(() => !!window.__viewer); await p.run(1200, 50)
await p.layers({ plain: which === 'a', cables: which === 'b', labels: false, obs: false, ceilings: true, structure: false, xray: false }); await p.run(600, 50)
await p.eval((n) => { const v = window.__viewer; v.full = () => n; v.resize() }, SC); await p.click('=Hide').catch(() => {}); await p.run(500, 50)
const look = async (t) => { const [x, z, h, yaw, pitch, F] = way(KEYS, t); await p.pane({ wide: 1920, cx: 960, cy: 540, x, z, yaw, pitch }, F, 1920, 1080, h - 1.6) }
await look(T0); await p.run(700, 50); await look(T0); await p.run(200, 50)
const name = `site-walk-${which}`, r = take(p, quick ? 'x-' + name : name), dir = `${process.env.FILMS}/clips/${quick ? 'x-' + name : name}`; r.log.mouse = true; r.log.t0 = T0; watched(p, r); mkdirSync(`${dir}/raw`, { recursive: true })
r.set(1010, 560)
const TAP = 17.86, MOVE = [18.12, 19.0], from = [2.6, 1.1, 14.05], to = [1.82, 1.1, 14.05]; let a = null, b = null, step = 0
for (let i = 0; i <= Math.round((T1 - T0) * 30); i++) {
  const t = T0 + i / 30, N = !quick && t > 10.45 && t < 13.95 ? 5 : t > 16.8 && t < 17.8 ? 3 : 1
  for (let k = 0; k < N - 1; k++) { await look(t - ((N - 1 - k) / N) * (0.55 / 30)); writeFileSync(`${dir}/raw/${String(r.n).padStart(4, '0')}_${k}.jpg`, await p.step(1, { format: 'jpeg', quality: 92 })) }
  await look(t)
  if (which === 'b' && t > 17.2) {
    if (!a) a = [1010, 560]
    const q0 = await at3(p, ...from), q1 = await at3(p, ...to), k = ease((t - 17.25) / (TAP - 17.3)), d = ease((t - MOVE[0]) / (MOVE[1] - MOVE[0])); r.show(1)
    const at = d > 0 ? [q0[0] + (q1[0] - q0[0]) * d, q0[1] + (q1[1] - q0[1]) * d] : [a[0] + (q0[0] - a[0]) * k, a[1] + (q0[1] - a[1]) * k]; r.set(...at)
    if (step === 0 && t >= TAP) { step = 1; r.mark('tap'); r.log.taps.push([r.n, ...at]); await p.mouse('mouseMoved', ...at); await p.mouse('mousePressed', ...at); await p.mouse('mouseReleased', ...at) }
    else if (step === 1 && t >= MOVE[0]) { step = 2; r.mark('hold'); await p.mouse('mouseMoved', ...at); await p.mouse('mousePressed', ...at) }
    else if (step === 2) { await p.mouse('mouseMoved', ...at, { button: 'left', buttons: 1 }); if (t > MOVE[1] + 0.05) { step = 3; r.mark('drop'); await p.mouse('mouseReleased', ...at) } }
    else await p.mouse('mouseMoved', ...at)
  }
  await r.frame()
  if (quick && i % 12 === 0) await p.look(`sw-${which}-${String(i).padStart(3, '0')}`)
}
console.log(JSON.stringify(await p.S((S) => { const q = S.getState().project, b = q.buildings[0]; return q.points.filter((x) => x.buildingId === b.id && x.levelId === b.levels[0].id && x.kind === 'socket2' && Math.abs(x.y - 4) < 0.2).map((x) => [x.x, x.y, x.h]) })), p.errors.slice(0, 3)); r.end(); await p.close()
