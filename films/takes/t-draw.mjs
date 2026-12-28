// Electricians: the job drawn in a few seconds. Two rooms on a bare grid, then the architect's drawing laid under and the rest traced over it, doors and windows, then everything electrical, circuit by circuit out from the board.
import { laptop, sheet } from './trade.mjs'
import { take, ease } from './film.mjs'
import { readFileSync } from 'node:fs'
const S0 = process.env.FILMS, J = JSON.parse(readFileSync(`${S0}/world/plan-ground.json`)), only = process.argv[2] === 'look'
const p = await laptop({ scale: 2.2 })
await p.S(async (S) => { await S.getState().createProject('8 Orchard Road', true, 'house') }); await p.run(800, 50)
await p.ui({ screen: 'project', tab: 'model', mode: '2d', panel: 'none', explorer: false, tool: 'select' }); await p.layers({ labels: false, assets: false, dims: false }); await p.run(400, 50)
// everything put by, then the storey emptied
await p.S((S) => {
  const P = S.getState().project, b = P.buildings[0], l = b.levels[0]; window.__full = P
  const on = new Set(P.points.filter((x) => x.levelId === l.id && x.buildingId === b.id).map((x) => x.id)), board = P.boards[0].id, order = [], seen = new Set([board])
  // out from the board, a step at a time, every circuit at once
  let edge = [board]; while (edge.length) { const next = []; for (const c of P.cables) { if (order.includes(c.id)) continue; const a = c.a.id, z = c.b.id; if (edge.includes(a) && (on.has(z) || seen.has(z))) { order.push(c.id); if (!seen.has(z)) { seen.add(z); next.push(z) } } else if (edge.includes(z) && (on.has(a) || seen.has(a))) { order.push(c.id); if (!seen.has(a)) { seen.add(a); next.push(a) } } } edge = next }
  window.__order = order
  window.__show = (o) => S.setState((s) => {
    const F = window.__full, ids = new Set(window.__order.slice(0, o.wires ?? 0)), pts = new Set(); for (const c of F.cables) if (ids.has(c.id)) { pts.add(c.a.id); pts.add(c.b.id) }
    const lv = s.project.buildings[0].levels[0], keep = o.fresh ? [] : lv.rooms
    const L = { ...F.buildings[0].levels[0], rooms: o.rooms ? F.buildings[0].levels[0].rooms : keep, openings: F.buildings[0].levels[0].openings.slice(0, o.openings ?? 0), stairs: o.stairs ? F.buildings[0].levels[0].stairs : [], underlay: lv.underlay }
    return { project: { ...s.project, ground: [], assets: [], points: F.points.filter((x) => pts.has(x.id)), cables: F.cables.filter((c) => ids.has(c.id)), boards: o.board ? F.boards : [], switching: F.switching, buildings: [{ ...F.buildings[0], levels: [L, ...F.buildings[0].levels.slice(1).map((x) => ({ ...x, rooms: [], openings: [] }))] }] } }
  })
  window.__show({ fresh: true })
  console.log(order.length)
})
await p.run(400, 50); await sheet(p, S0)
await p.S((S, J) => S.getState().mutate((d) => { const u = d.buildings[0].levels[0].underlay; u.scale = 1 / J.k; u.x = (J.w / 2 - J.ox) / J.k; u.y = (J.h / 2 - J.oy) / J.k; u.scaled = true; u.opacity = 0; window.__u = u }), J)
const paper = (a) => p.S((S, a) => S.setState((s) => { const b = s.project.buildings[0], l = b.levels[0]; return { project: { ...s.project, buildings: [{ ...b, levels: [{ ...l, underlay: { ...l.underlay, opacity: a } }, ...b.levels.slice(1)] }] } } }), a)
await p.css('film', '.plan-hint,.float.hint,[class*="room-type"]{display:none!important}')
const say = (o) => p.eval((o) => window.__show(o), o)
await p.ui({ tool: 'room', roomType: 'living' }); await p.plan(4.35, 3.45, 78); await p.run(500, 50)
console.log(await p.eval(() => [...document.querySelectorAll('.workspace .float, .workspace [class*=hint]')].map((e) => e.className + ': ' + e.innerText.slice(0, 60)).join(' | ')))
const r = take(p, only ? 'x-draw' : 'trade-draw')
r.log.mouse = true
const room = async (kind, a, b, n) => { await p.ui({ tool: 'room', roomType: kind }); const A = await p.at(...a), B = await p.at(...b); await r.to(A[0], A[1], r.n < 3 ? 0.2 : 0.13); r.mark('r' + kind); await p.mouse('mousePressed', ...A); await r.run(n / 30, async (u) => { const k = ease(u), x = A[0] + (B[0] - A[0]) * k, y = A[1] + (B[1] - A[1]) * k; r.set(x, y); await p.mouse('mouseMoved', x, y, { button: 'left', buttons: 1 }) }); await p.mouse('mouseReleased', ...B) }
const [sx, sy] = await p.at(-0.6, -0.5); r.set(sx, sy); r.show(1); await r.hold(0.1)
await room('living', [0, 0], [4.5, 4], 11); await room('hall', [4.5, 0], [6.3, 4], 9)
r.mark('paper'); { const [x, y] = await p.at(3.2, 5.4); const N = 14; for (let i = 1; i <= N; i++) { await paper(0.62 * ease(i / N)); if (i === 4) await p.mouse('mouseMoved', x, y); await r.frame() } }
await room('kitchen', [0, 4], [6.3, 7], 10); await room('office', [6.3, 0], [9, 2.4], 7); await room('wc', [6.3, 2.4], [9, 4], 7); await room('utility', [6.3, 4], [9, 7], 8)
r.mark('openings')
const O = await p.eval(() => window.__full.buildings[0].levels[0].openings.map((o) => [o.x, o.y, o.kind]))
for (let i = 0; i < O.length; i++) { const [x, y] = await p.at(O[i][0], O[i][1]); if (i === 0 || O[i][2] !== O[i - 1][2]) await p.ui({ tool: O[i][2] === 'window' ? 'window' : 'door' }); r.set(x, y); await say({ openings: i + 1, stairs: i > 6 }); await r.frame(); if (i % 3 !== 2) await r.frame() }
r.mark('wires'); await p.ui({ tool: 'select' }); const N = await p.eval(() => window.__order.length); { const [x, y] = await p.at(7.2, 4.35); r.set(x, y) }
for (let i = 1, n = 0; n < N; i++) { n = Math.min(N, Math.round(N * Math.pow(i / 38, 1.15))); await say({ openings: 99, stairs: true, board: true, wires: n }); await paper(0.62 * Math.max(0, 1 - i / 16)); if (i === 2) r.hide(); await r.frame() }
r.mark('done'); await r.hold(0.8); r.end(); await p.close()
