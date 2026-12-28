// Site developers, "spotted something?": the developer's own look round Plot 3 on a tablet. A socket behind a door is pointed at, said in a line and sent.
import { start, show, take, ease } from './film.mjs'
const quick = process.argv[2] === 'look'
const p = await start({ w: 1194, h: 834, scale: quick ? 1 : 1.9, touch: true, who: 'pat' })
await show(p, 'customer', 0); await p.click('~Look round'); await p.come(() => !!window.__viewer); await p.run(1000, 50); await p.click('=Finish showing round').catch(() => {}); await p.run(300, 50)
await p.wait(async () => {
  const { useStore: S } = await import('/src/model/store.ts'), { buildSiteDemo } = await import('/src/model/demo.ts'), q = buildSiteDemo(), was = S.getState().project
  Object.assign(q, { id: was.id, name: 'Orchard Rise', shared: was.shared, wishes: [], explains: [], quotes: [], quote: undefined, certificates: [] })
  S.setState({ project: q }); const b = q.buildings.find((x) => x.name === 'Plot 3'); S.getState().setUi({ buildingId: b.id, levelId: b.levels[0].id, selection: null })
})
await p.css('film', '.toast,.toasts,[class*=toast],.walk-hint,.look-at,.wish-bar,.share-bar,.read-only-bar{visibility:hidden!important}')
await p.ui({ screen: 'project', tab: 'model', mode: 'walk', panel: 'none', explorer: false, tool: 'select' }); await p.run(1200, 50)
await p.layers({ plain: true, cables: false, labels: false, obs: false, ceilings: true, structure: false, xray: false }); await p.run(500, 50); await p.sharp3d()
const X = 14.5, at = (u) => [X + 2.35 + 0.35 * u, 13.55 - 0.3 * u, 0, Math.PI + 0.05 - 0.05 * u, -0.10 - 0.05 * u, 72 - 4 * u]
await p.eye(...at(0)); await p.run(500, 50)
const on = (x, y, z) => p.eval((x, y, z) => { const v = window.__viewer, q = v.camera.position.clone(); v.camera.updateMatrixWorld(); q.set(x, y, z).project(v.camera); const b = document.querySelector('.workspace canvas').getBoundingClientRect(); return [b.left + (q.x + 1) / 2 * b.width, b.top + (1 - q.y) / 2 * b.height] }, x, y, z)
const r = take(p, quick ? 'x-s-explain' : 'site-explain'); r.set(1000, 720); r.show(0)
await r.run(1.0, async (u) => { await p.eye(...at(ease(u))) }); await p.eye(...at(1))
r.show(1); await r.tap('~Explain a job', { sec: 0.35, press: 3, after: 0.1 }); r.mark('on'); await r.hold(0.4); if (quick) await p.look('se-0')
r.mark('tap'); await r.tap(await on(X + 3.6, 0.45, 10.02), { sec: 0.45, press: 3, after: 0.1 }); await p.come(() => !!document.querySelector('.step-sheet')); await r.hold(0.5); if (quick) await p.look('se-1')
await r.tap('.step-sheet textarea', { sec: 0.3, press: 2, after: 0 }); r.mark('type'); r.hide(); await r.type('This socket is behind the door. Please move it under the window.', 40); await r.hold(0.35); if (quick) await p.look('se-2')
r.show(1); r.mark('finish'); await r.tap('[data-tour="step-finish"]', { sec: 0.35, press: 3, after: 0.1 }); await r.hold(0.7); if (quick) await p.look('se-3')
await p.come(() => !!document.querySelector('[data-tour="explain-send"]')); r.mark('send'); await r.tap('[data-tour="explain-send"]', { sec: 0.4, press: 3, after: 0 }); await p.come(() => [...document.querySelectorAll('.modal button')].some((e) => e.textContent.trim() === 'Send it')); await r.hold(0.9); if (quick) await p.look('se-4')
r.mark('sheet'); await p.css('film', '.walk-hint,.look-at,.wish-bar,.share-bar,.read-only-bar{visibility:hidden!important}'); await r.tap('=Send it', { sec: 0.45, press: 3, after: 0.1 }); r.mark('sent'); await r.hold(1.6); r.hide(); await r.hold(0.8); if (quick) await p.look('se-5')
console.log(JSON.stringify(r.log.marks), p.errors.slice(0, 3)); r.end(); await p.close()
