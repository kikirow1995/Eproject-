// Electricians: upstairs, walking; once with the floor down and once with it see-through, on exactly the same path.
import { laptop, watched } from './trade.mjs'
import { take, way, ease } from './film.mjs'
const which = process.argv[2] ?? 'a', quick = process.argv[3] === 'look'
const p = await laptop({ w: 1200, h: 675, scale: quick ? 1 : 1.8 })
await p.S(async (S) => { await S.getState().createProject('8 Orchard Road', true, 'house') }); await p.run(800, 50)
await p.css('film', '.toast,.toasts,[class*=toast],.walk-hint{visibility:hidden!important}')
await p.ui({ screen: 'project', tab: 'model', mode: 'walk', panel: 'none', explorer: false, tool: 'select' }); await p.come(() => !!window.__viewer); await p.run(900, 50)
await p.layers({ structure: which === 'b', xray: which === 'b', cables: which === 'b', ceilings: true, plain: which === 'a', labels: false, dims: false }); await p.run(900, 50)
await p.eval((n) => { const v = window.__viewer; v.full = () => n; v.resize() }, quick ? 1 : 1.8)
// put the tools away, as the Hide button does
await p.click('=Hide').catch(() => {}); await p.run(500, 50)
const P = Math.PI, keys = [[0, [2.75, 6.35, P + 0.22, -0.24]], [0.9, [2.68, 6.0, P + 0.12, -0.30]], [2.2, [2.45, 5.3, P - 0.02, -0.46]], [3.6, [2.3, 4.55, P - 0.10, -0.60]]]
const at = async (t) => { const [x, z, yaw, pitch] = way(keys, t); await p.eye(x, z, 2.7, yaw, pitch + Math.sin(t * 7.2) * 0.004, 72) }
await p.S((S) => { const s = S.getState(), b = s.project.buildings[0]; s.setUi({ buildingId: b.id, levelId: b.levels[1].id }) }); await p.run(600, 50); await at(0); await p.run(700, 50)
const name = `trade-walk-${which}`, r = take(p, quick ? 'x-walk-' + which : name); r.log.mouse = true; r.show(0); watched(p, r)
await r.run(3.6, async (u, t) => at(t))
console.log(p.errors.slice(0, 3)); r.end(); await p.close()
