// Site developers: up the path to Plot 1's front door, in through the hall and into its kitchen, at the pace of somebody walking;
// once as it will look and once with the cables showing. In the second, a socket is moved along the wall.
import { start, take, way, ease } from './film.mjs'
import { watched, at3 } from './trade.mjs'
const which = process.argv[2] ?? 'a', quick = process.argv[3] === 'look', SC = quick ? 1 : 1.8
// when; across the plan, down the plan, eye above the ground, which way, how far up, how long a lens
const KEYS = [[9.5, [4.35, 1.1, 1.72, 0.30, 0.012, 1240]], [10.2, [4.80, 3.6, 1.72, 0.22, 0.01, 1230]], [10.9, [5.30, 6.2, 1.70, 0.12, 0.005, 1190]], [11.55, [5.58, 8.7, 1.68, 0.05, 0.0, 1130]], [12.15, [5.64, 11.0, 1.65, 0.0, -0.02, 1050]], [12.7, [5.52, 13.1, 1.63, -0.10, -0.04, 975]], [13.2, [5.46, 14.8, 1.62, -0.56, -0.058, 910]], [13.8, [5.56, 15.95, 1.62, -1.34, -0.068, 868]], [14.5, [5.66, 16.34, 1.62, -1.84, -0.075, 846]], [15.3, [5.67, 16.42, 1.62, -1.98, -0.078, 840]], [16.75, [5.60, 16.42, 1.62, -2.04, -0.08, 840]],
  [17.72, [2.55, 16.05, 1.60, -3.02, -0.10, 860]], [18.2, [2.42, 16.02, 1.60, -3.08, -0.10, 865]], [20.4, [2.40, 16.0, 1.60, -3.09, -0.10, 875]]]
const [T0, T1] = which === 'a' ? [9.8, 16.8] : [13.6, 20.3]
const p = await start({ w: 1200, h: 675, scale: SC, touch: false, film: 'site' })
await p.S(async (S) => { await S.getState().createProject('Orchard Rise', 'site') }); await p.run(800, 50)
// the study's and the cloakroom's doors open into their own rooms: standing open across the hall, they would be walked straight through
await p.S((S) => S.setState((s) => { const [b, ...bs] = s.project.buildings, [l, ...ls] = b.levels; return { project: { ...s.project, buildings: [{ ...b, levels: [{ ...l, openings: l.openings.map((o) => o.kind === 'door' && Math.abs(o.x - 6.3) < 0.05 && o.y < 4 ? { ...o, swing: 'other' } : o) }, ...ls] }, ...bs] } } })); await p.run(400, 50)
await p.css('film', '.toast,.toasts,[class*=toast],.joystick,.walk-hint,.look-at,.panel.float,[class*=inspector]{visibility:hidden!important}.workspace .minimap{right:10px!important;display:block!important}')
await p.ui({ screen: 'project', tab: 'model', mode: 'walk', panel: 'none', explorer: false, tool: 'select' }); await p.come(() => !!window.__viewer); await p.run(1200, 50)
await p.layers({ plain: which === 'a', cables: which === 'b', labels: false, obs: false, ceilings: true, structure: false, xray: false }); await p.run(600, 50)
await p.eval((n) => { const v = window.__viewer; v.full = () => n; v.resize() }, SC); await p.click('=Hide').catch(() => {}); await p.run(500, 50)
const look = async (t) => { const [x, z, h, yaw, pitch, F] = way(KEYS, t); await p.pane({ wide: 1920, cx: 960, cy: 540, x, z, yaw, pitch }, F, 1920, 1080, h - 1.6) }
await look(T0); await p.run(700, 50); await look(T0); await p.run(200, 50)
if (quick) process.env.EVERY ??= '9'
const r = take(p, `${quick ? 'x-' : ''}site-walk-${which}`); r.log.mouse = true; r.log.t0 = T0; watched(p, r); r.set(1010, 560)
const TAP = 17.86, MOVE = [18.12, 19.0], from = [2.6, 1.1, 14.05], to = [1.82, 1.1, 14.05]; let step = 0
await r.on(Math.round((T1 - T0) * 30) + 1, async (_, q) => {
  const t = T0 + q / 30; await look(t); if (which !== 'b' || t <= 17.2) return
  const q0 = await at3(p, ...from), q1 = await at3(p, ...to), k = ease((t - 17.25) / (TAP - 17.3)), d = ease((t - MOVE[0]) / (MOVE[1] - MOVE[0])); r.show(1)
  const at = d > 0 ? [q0[0] + (q1[0] - q0[0]) * d, q0[1] + (q1[1] - q0[1]) * d] : [1010 + (q0[0] - 1010) * k, 560 + (q0[1] - 560) * k]; r.set(...at)
  if (step === 0 && t >= TAP) { step = 1; r.log.marks.tap = q; r.log.taps.push([q, ...at]); await p.mouse('mouseMoved', ...at); await p.mouse('mousePressed', ...at); await p.mouse('mouseReleased', ...at) }
  else if (step === 1 && t >= MOVE[0]) { step = 2; r.log.marks.hold = q; await p.mouse('mouseMoved', ...at); await p.mouse('mousePressed', ...at) }
  else if (step === 2) { await p.mouse('mouseMoved', ...at, { button: 'left', buttons: 1 }); if (t > MOVE[1] + 0.05) { step = 3; r.log.marks.drop = q; await p.mouse('mouseReleased', ...at) } }
  else await p.mouse('mouseMoved', ...at)
})
console.log(JSON.stringify(await p.S((S) => { const q = S.getState().project, b = q.buildings[0]; return q.points.filter((x) => x.buildingId === b.id && x.levelId === b.levels[0].id && x.kind === 'socket2' && Math.abs(x.y - 4) < 0.2).map((x) => [x.x, x.y, x.h]) })), p.errors.slice(0, 3)); r.end(); await p.close()
