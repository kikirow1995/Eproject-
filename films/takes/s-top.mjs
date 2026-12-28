// Site developers: the whole street from above, the camera drifting; once as it will look, once with the houses see-through and the cables in them.
import { start, take, way, ease } from './film.mjs'
import { watched } from './trade.mjs'
const which = process.argv[2] ?? 'a', quick = process.argv[3] === 'look', SC = quick ? 1 : 1.8
const p = await start({ w: 1200, h: 675, scale: SC, touch: false, film: 'site' })
await p.S(async (S) => { await S.getState().createProject('Orchard Rise', 'site') }); await p.run(800, 50)
await p.css('film', '.toast,.toasts,[class*=toast],.walk-hint,.look-at{visibility:hidden!important}')
await p.ui({ screen: 'project', tab: 'model', mode: '3d', panel: 'none', explorer: false, tool: 'select' }); await p.come(() => !!window.__viewer); await p.run(1500, 50)
await p.layers({ plain: which === 'a', cables: which === 'b', labels: false, obs: false, assets: false, ceilings: false, roof: which === 'a', allLevels: true, structure: false, xray: which === 'b' }); await p.run(900, 50)
await p.eval((n) => { const v = window.__viewer; v.full = () => n; v.resize() }, SC); await p.click('=Hide').catch(() => {}); await p.run(500, 50)
// from beyond the far end of the street, looking back down it
const KEYS = [[0, [-19.5, 21.5, 25.0, 22.0, -1.0, 0.0, 1180]], [4.6, [-16.0, 19.6, 26.0, 23.0, -0.6, 0.0, 1180]]]
const at = async (t) => { const [x, h, z, a, b, c, F] = way(KEYS, t); await p.orb({ at: [x, h, z], to: [a, c, b], F }, 1920, 960, 540) }
await at(0); await p.run(900, 50); await at(0); await p.run(300, 50)
if (quick) { for (const t of [0, 2.3, 4.6]) { await at(t); await p.run(120, 50); await p.look(`st-${which}-${t}`) } }
else { const r = take(p, `site-top-${which}`); r.log.mouse = true; r.show(0); watched(p, r); for (let i = 0; i <= 138; i++) { await at(i / 30); await r.frame() } r.end() }
console.log(p.errors.slice(0, 3)); await p.close()
