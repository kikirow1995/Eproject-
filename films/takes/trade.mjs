// What the electricians' takes share: a laptop, the made-up company, and the plan moved about exactly.
import { start } from './film.mjs'
export const W = 1200, H = 750
export const COMPANY = { name: 'Carter Electrical', address: '2 Market Place\nWestbury', postcode: 'BA13 3ZZ', phone: '01632 960 100', email: 'office@carter.example', website: 'carter.example', scheme: '', registration: 'EX 10442', logo: '' }
export async function laptop(o = {}) {
  const p = await start({ w: W, h: H, scale: 2, touch: false, ...o })
  await p.S((S, c) => S.setState((s) => ({ settings: { ...s.settings, company: { ...s.settings.company, ...c } } })), COMPANY)
  /** The plan: the middle of what shows, and how many dots to a metre. */
  p.plan = (cx, cy, k) => p.eval((v) => window.__plan.set(v), { cx, cy, k })
  /** Where a place on the plan is on the page. */
  p.at = (x, y) => p.eval((x, y) => { const v = window.__plan.get(), z = window.__plan.size(), r = document.querySelector('.workspace svg')?.getBoundingClientRect(); return [r.left + z.w / 2 + (x - v.cx) * v.k, r.top + z.h / 2 + (y - v.cy) * v.k] }, x, y)
  return p
}
/** The architect's drawing laid under the ground floor, exactly to its scale, the way the Trace tool leaves it. */
export async function sheet(p, S0) {
  await p.ui({ tool: 'trace' }); await p.run(300, 50)
  await p.file('input[accept="image/*,application/pdf,.pdf"]', `${S0}/world/plan-ground.png`)
  await p.come(() => !!document.querySelector('[data-tracing] image'))
}

/** The runs of one circuit as the 3D draws them, in the app's own places. */
export const paths = (p, circuit) => p.eval((circuit) => { const was = globalThis.__hide; globalThis.__hide = undefined; const v = window.__viewer, sc = v.scenery ?? v.sc ?? v; const q = sc.p, out = []; q.circuits.forEach((ci, i) => { if (ci.id === circuit || ci.name === circuit) for (const c of q.cables) if (c.circuitId === ci.id) { const r = sc.cableRun(c, ci, i); if (r) out.push(r.filter(Boolean).map((x) => [x.x, x.y, x.z])) } }); globalThis.__hide = was; return out }, circuit)
/** Keeps with every picture what the 3D's camera saw, so that light can be drawn into it afterwards. */
export function watched(p, r) { r.log.cams = []; r.also = async () => { r.log.cams.push(await p.eval(() => { const v = window.__viewer, c = v?.camera, e = document.querySelector('.workspace canvas'); if (!c || !e) return null; c.updateMatrixWorld(); const b = e.getBoundingClientRect(), m = c.projectionMatrix.clone().multiply(c.matrixWorldInverse).elements; return { m: Array.from(m), r: [b.left, b.top, b.width, b.height], at: c.position.toArray() } })) } }
/** Cables and fittings melt away as they come right up to the lens, so that none of them sweeps across the whole picture as it goes by. */
export const clearing = (p, from = 0.32, to = 0.95) => p.eval(({ from, to }) => { const v = window.__viewer, all = new Set(); v.scene.traverse((o) => o.isMesh && o.geometry.attributes.glow && all.add(o.material)); for (const m of all) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(), solid = !m.transparent; m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.a ${solid ? '=' : '*='} smoothstep(${from.toFixed(3)}, ${to.toFixed(3)}, 1.0 / gl_FragCoord.w);`) }; m.customProgramCacheKey = () => key + ' clearing'; m.transparent = true; m.needsUpdate = true } return all.size }, { from, to })
export const at3 = (p, x, y, z) => p.eval((x, y, z) => { const v = window.__viewer, q = v.camera.position.clone(); v.camera.updateMatrixWorld(); q.set(x, y, z).project(v.camera); const r = document.querySelector('.workspace canvas').getBoundingClientRect(); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height] }, x, y, z)
