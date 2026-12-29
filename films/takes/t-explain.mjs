// Electricians: two shots of the 3D marked and explained, then sent to the person doing the work.
import { start, showAt, take, way, ease } from './film.mjs'
import { paths } from './trade.mjs'
const quick = process.argv[2] === 'look'
const p = await start({ w: 1194, h: 834, scale: quick ? 1 : 1.9, touch: true, who: 'boss' })
await showAt(p, 'office', 'Every job')
await p.css('film', '.toast,.toasts,[class*=toast],.wish-bar{visibility:hidden!important}')
await p.wait(async () => { const { useStore } = await import('/src/model/store.ts'), s = useStore.getState(); await s.openProject(s.index.find((m) => m.name === '8 Orchard Road').id); useStore.getState().mutate((d) => { d.wishes = [] }) })
await p.ui({ screen: 'project', tab: 'model', mode: '3d', panel: 'none', explorer: false, tool: 'select' }); await p.come(() => !!window.__viewer); await p.sharp3d(); await p.run(1200, 50)
await p.layers({ labels: false, assets: false, obs: false, roof: false, allLevels: false, xray: true, structure: false, plain: false, ceilings: false, cables: true, wishes: false }); await p.run(600, 50)
const A = { from: [3.0, 2.05, 7.35], to: [3.75, 1.3, 4.0] }
if (quick) console.log('cooker', JSON.stringify(await paths(p, 'Cooker')).slice(0, 700), 'lens', await p.eval(() => window.__viewer.camera.fov))
await p.cam(A.from, A.to); await p.run(500, 50); await p.look('ex-0')
const r = take(p, quick ? 'x-explain' : 'trade-explain'); r.set(900, 700); r.show(0)
await r.hold(0.2); r.show(1); await r.tap('[data-tour="tool-explain"]', { sec: 0.35, press: 3, after: 0.1 }); r.mark('on'); await r.hold(0.4)
await p.cam(A.from, A.to)
const at = (x, y, z) => p.eval((x, y, z) => { const v = window.__viewer, q = v.camera.position.clone(); v.camera.updateMatrixWorld(); q.set(x, y, z).project(v.camera); const b = document.querySelector('.workspace canvas').getBoundingClientRect(); return [b.left + (q.x + 1) / 2 * b.width, b.top + (1 - q.y) / 2 * b.height] }, x, y, z)
if (quick) await p.look('ex-1')
r.mark('tap1'); await r.tap(await at(4.112, 1.42, 4.012), { sec: 0.45, press: 3, after: 0.1 }); await p.come(() => !!document.querySelector('.step-sheet')); await r.hold(0.45); if (quick) await p.look('ex-2')
await r.tap('.step-sheet textarea', { sec: 0.3, press: 2, after: 0 }); r.mark('type1'); await r.type('Replace this, board to kitchen. It is damaged.', 34); await r.hold(0.25); if (quick) await p.look('ex-3')
await r.tap('[data-tour="step-next"]', { sec: 0.3, press: 3, after: 0.1 }); r.mark('next'); await r.hold(0.45); await p.cam(A.from, A.to); if (quick) await p.look('ex-4')
r.mark('tap2'); const S2 = await p.S((S) => { const q = S.getState().project.points.find((x) => x.label === 'Kitchen worktop 2'); return [q.pos?.x ?? q.x, q.pos?.y ?? q.y, q.h ?? q.z] }); await r.tap(await at(S2[0], S2[2] ?? 1.1, S2[1]), { sec: 0.4, press: 3, after: 0.1 }); await p.come(() => !!document.querySelector('.step-sheet')); await r.hold(0.4)
await r.tap('.step-sheet textarea', { sec: 0.3, press: 2, after: 0 }); r.mark('type2'); await r.type('Move this one to the left of the window', 34); await r.hold(0.25); if (quick) await p.look('ex-5')
await r.tap('[data-tour="step-finish"]', { sec: 0.3, press: 3, after: 0.1 }); r.mark('finish'); await r.hold(0.8); if (quick) await p.look('ex-6')
await r.scroll('.explain-play .modal-body, .modal-body', 420, 0.35); await r.tap('[data-tour="explain-share"]', { sec: 0.35, press: 3, after: 0.1 }); r.mark('share'); r.finger = true; await r.hold(1.2); if (quick) await p.look('ex-7'); await p.come(() => !!document.querySelector('.pick-list'))
await r.tap('.pick-list button', { sec: 0.35, press: 3, after: 0.1, n: 2 }); r.mark('sent'); await p.come(() => !!document.querySelector('.who-line.has-it')); await r.hold(1.0); r.hide(); await r.hold(0.5); if (quick) await p.look('ex-8')
console.log(p.errors.slice(0, 3))
r.end(); await p.close()
