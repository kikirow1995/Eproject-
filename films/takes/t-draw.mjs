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
  // the doors, and then the windows, each going round the house
  const mid = [4.5, 3.5], turn = (o) => Math.atan2(o.y - mid[1], o.x - mid[0]); window.__open = [...l.openings].sort((a, b) => (a.kind === 'window') - (b.kind === 'window') || turn(a) - turn(b))
  window.__show = (o) => S.setState((s) => {
    const F = window.__full, ids = new Set(window.__order.slice(0, o.wires ?? 0)), pts = new Set(); for (const c of F.cables) if (ids.has(c.id)) { pts.add(c.a.id); pts.add(c.b.id) }
    const lv = s.project.buildings[0].levels[0], keep = o.fresh ? [] : lv.rooms
    const L = { ...F.buildings[0].levels[0], rooms: o.rooms ? F.buildings[0].levels[0].rooms : keep, openings: window.__open.slice(0, o.openings ?? 0), stairs: o.stairs ? F.buildings[0].levels[0].stairs : [], underlay: lv.underlay }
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
r.mark('paper'); { const [x, y] = await p.at(3.2, 5.4); let over = false; await r.run(14 / 30, async (u) => { await paper(0.62 * ease(u)); if (!over && u > 0.28) { over = true; await p.mouse('mouseMoved', x, y) } }) }
await room('kitchen', [0, 4], [6.3, 7], 10); await room('office', [6.3, 0], [9, 2.4], 7); await room('wc', [6.3, 2.4], [9, 4], 7); await room('utility', [6.3, 4], [9, 7], 8)
r.mark('openings'); r.hide()
{
  const O = await p.eval(() => window.__open.map((o) => o.kind)); let i = 0, d = 0; const when = O.map((_, i) => (d += i % 3 !== 2 ? 2 : 1) - (i % 3 !== 2 ? 2 : 1))
  await r.on(d, async (u) => { while (i < O.length && when[i] < u * d) { if (i === 0 || O[i] !== O[i - 1]) await p.ui({ tool: O[i] === 'window' ? 'window' : 'door' }); i++; await say({ openings: i, stairs: i > 7 }) } })
}
r.mark('wires'); await p.ui({ tool: 'select' }); { const N = await p.eval(() => window.__order.length); await r.run(38 / 30, async (u) => { await say({ openings: 99, stairs: true, board: true, wires: Math.min(N, Math.round(N * u ** 1.15)) }); await paper(0.62 * Math.max(0, 1 - u * 2.4)) }) }
r.mark('done'); await r.hold(0.8); r.end(); await p.close()
