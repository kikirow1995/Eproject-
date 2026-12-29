// Electricians: the plan stands up into 3D, a socket is dropped on the kitchen wall, and its cable is followed back to the board. The cable itself is left out: the film draws it as light.
import { laptop, paths, watched, at3, clearing } from './trade.mjs'
import { take, ease, way, mix } from './film.mjs'
import { writeFileSync } from 'node:fs'
const quick = process.argv[2] === 'look', S0 = process.env.FILMS
const p = await laptop({ h: 675, scale: quick ? 0.8 : 1.8 })
await p.S(async (S) => { await S.getState().createProject('8 Orchard Road', true, 'house') }); await p.run(800, 50)
await p.S((S) => S.getState().mutate((d) => { const c = d.circuits[0]; d.circuits.push({ ...JSON.parse(JSON.stringify(c)), id: 'new', way: 10, name: 'Kitchen appliances', kind: 'radial', color: '#ffb224', ocpd: { ...c.ocpd, rating: 20 }, csa: 2.5, cpc: 1.5, test: {} }) }))
await p.ui({ screen: 'project', tab: 'model', mode: '3d', panel: 'none', explorer: false, tool: 'select' }); await p.come(() => !!window.__viewer); await p.run(900, 50)
await p.layers({ labels: false, assets: false, obs: false, roof: false, allLevels: false, xray: false, structure: false, plain: false, ceilings: false }); await p.run(300, 50)
await p.eval((n) => { const v = window.__viewer; v.full = () => n; v.resize(); v.orbit.enableDamping = false; v.orbit.minPolarAngle = 0; v.orbit.maxDistance = 200; window.__hide = 'new' }, quick ? 1 : 1.8)
await p.css('film', '.float.hint{display:none!important}'); console.log(await clearing(p), 'paints clear the lens')
const F = (H) => (f) => 2 * Math.atan(H / 2 / f) * 180 / Math.PI
const tall = await p.eval(() => document.querySelector('.workspace canvas').getBoundingClientRect().height), fov = F(tall)
// what the camera looks at, from which side, how high up and how far off: from right over the plan, down to the kitchen wall, along with the cable to the board, then up over all of it
const over = [4.35, 0, 3.45, 0, 89.4, 12.6, 800]
const cam = [
  [0.0, [1.95, 1.1, 4.0, 22.4, 15.6, 2.86, 760]],
  [1.15, [1.98, 1.16, 4.0, 21, 17, 2.75, 760]],
  [1.8, [2.02, 1.24, 4.0, 19, 19, 2.62, 760]],
  [2.75, [4.7, 1.78, 4.05, 15, 27, 3.2, 720]],
  [3.55, [7.02, 1.72, 4.0, 9, 21, 2.45, 720]],
  [4.15, [7.02, 1.7, 4.0, 5, 20, 2.3, 720]],
  [5.6, [4.6, 0.3, 3.5, -12, 50, 11.4, 760]],
  [6.8, [4.6, 0.3, 3.5, -17, 50, 11.7, 760]],
]
/** On the way down it comes near first and only then lower, so that it goes over the top of the outside wall and not through it; and it never tips past straight down, which would turn the plan round. */
const shot = (t) => { const w = ease((t - 0.06) / 1.22), low = 1 - Math.pow(1 - w, 0.65), to = way(cam, t); return to.map((v, i) => i === 5 ? Math.exp(mix(Math.log(over[5]), Math.log(v), w)) : mix(over[i], v, i === 4 ? low : w)) }
const look = (c) => { const [x, y, z, a, e, d] = c, A = a * Math.PI / 180, E = e * Math.PI / 180; return [[x + d * Math.sin(A) * Math.cos(E), y + d * Math.sin(E), z + d * Math.cos(A) * Math.cos(E)], [x, y, z]] }
const r = take(p, quick ? 'x-wire' : 'trade-wire'); r.log.mouse = true; watched(p, r)
r.each = async (n) => { const c = shot(n / 30), [f, to] = look(c); await p.cam(f, to, fov(c[6])); if (n > 48) await p.css('ui', `.workspace .float,.workspace .toolbox,.workspace [class*=rail],.workspace [class*=tools]{opacity:${Math.max(0, 1 - (n - 48) / 10)}!important}`) }
const spot = [1.95, 1.18, 4.05]
console.log(await p.eval(() => [...document.querySelectorAll('.workspace > *, .workspace > * > *')].map((e) => e.tagName + '.' + e.className).join(' ').slice(0, 900)))
await r.each(0); await p.run(100, 50); r.set(700, 560); await r.hold(0.7)
await p.ui({ tool: 'point', placeKind: 'socket2', autoWire: false, activeCircuitId: 'new' }); r.show(1); await r.hold(0.25)
{ await r.each(39); await p.step(1); const [x, y] = await at3(p, ...spot); await r.to(x, y, 0.35) }
{ await r.each(r.n); await p.step(1); const a = await at3(p, ...spot); r.mark('tap'); await r.tap(a, { sec: 0, press: 3, after: 0.1 }) }
await p.ui({ selection: null, panel: 'none' }); console.log(await p.S((S) => JSON.stringify(S.getState().project.points.at(-1))))
r.log.path = await paths(p, 'new'); r.hide(); await r.hold(0.4); await p.ui({ tool: 'select' }); await r.hold(6.8 - r.n / 30); r.end()
console.log(JSON.stringify(r.log.path)); console.log(p.errors.slice(0, 3)); await p.close()
