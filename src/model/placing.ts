// Putting electrical items down, from the plan or from the 3D view: the item
// lands, wires itself where it can, and the user is told what happened.

import { cableSize } from '../elec/cables'
import { OUTSIDE_RUN, nodeItem, nodeName, routeIssues, routeOf } from '../elec/routes'
import { fromSite, toSite, v } from '../geom/geom'
import { assignCircuit, loosePoints, placeAuto, planFor, wireLoose, type AutoResult } from './auto'
import { kindName } from './catalog'
import { legFor } from './legs'
import { canSwitch, isSwitch, groupsOfSwitch, isLighting, rewireLighting, setSize, unCut } from './lighting'
import { addBoard, addCircuit, addPoint, closeRing, drawCable, feedBoard, isRingClosed, nextSlot, ringTail, sameNode, uid } from './ops'
import { dropPens, useStore } from './store'
import type { Board, CableTail, ID, Leg, NodeRef, Placed, Project, Vec2 } from './types'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** A key for one tap: whatever comes of it is taken back with one Undo. */
const oneTap = () => `tap:${uid()}`

/** Place an item of `kind`; it is wired automatically unless the user chose a circuit or no wiring. */
export function placeItem(kind: string, at: Placed): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  if (!p) return undefined
  const ui = st.ui
  const key = oneTap()
  if (ui.autoWire) {
    const waiting = loosePoints(p).length
    let res: (AutoResult & { pointId: ID }) | undefined
    st.mutate((d) => {
      const r = placeAuto(d, kind, at)
      res = { plan: { none: r.plan.none }, circuitId: r.circuitId, circuitName: r.circuitName, created: r.created, note: r.note, pointId: r.pointId }
    }, key)
    if (!res) return undefined
    if (res.circuitId && res.circuitId !== ui.activeCircuitId) st.setUi({ activeCircuitId: res.circuitId })
    if (res.created) st.toast(`${kindName(kind)} added on a new circuit: ${res.circuitName}${res.note ? ` · ${res.note}` : ''}`)
    else if (res.note) st.toast(res.note, 3600)
    else if (res.plan.none === 'no-board' && waiting === 0) st.toast('Placed. Add the consumer unit whenever you like and everything is wired to it.', 5200)
    askOutside(res.pointId, key)
    return res.pointId
  }
  const circuitId = ui.activeCircuitId && p.circuits.some((c) => c.id === ui.activeCircuitId) ? ui.activeCircuitId : undefined
  let id: ID | undefined
  st.mutate((d) => {
    id = addPoint(d, kind, at, circuitId, ui.chainFrom).id
  }, key)
  if (ui.chainFrom) st.setUi({ chainFrom: undefined })
  if (id) askOutside(id, key)
  return id
}

/** If wiring an item has taken a cable out of doors, ask how that cable is to be run. */
function askOutside(pointId: ID, key: string) {
  const p = useStore.getState().project
  if (!p) return
  for (const cb of p.cables) if ((cb.a.t === 'p' && cb.a.id === pointId) || (cb.b.t === 'p' && cb.b.id === pointId)) if (settleOutside(cb.id, key)) return
}

/**
 * A cable that has been taken out of doors with nothing said about how: run it
 * the way the rest of its circuit is run outside, or else ask. Returns whether it asked.
 * `key` is that of the change that took it there, so that Undo takes back the two together.
 */
export function settleOutside(cableId: ID, key?: string): boolean {
  const st = useStore.getState()
  const p = st.project
  const cb = p?.cables.find((x) => x.id === cableId)
  if (!p || !cb || cb.outside) return false
  const r = routeOf(p, cb, p.circuits.find((c) => c.id === cb.circuitId))
  if (!r.issues.some((i) => i.code === 'ask-outside')) return false
  const like = p.cables.find((x) => x.circuitId === cb.circuitId && x.outside)
  if (like) {
    st.mutate((d) => {
      const x = d.cables.find((q) => q.id === cableId)
      if (!x) return
      x.outside = like.outside
      x.outsideAt = like.outsideAt
    }, key)
    st.toast(`Run outside the same way as the rest of this circuit: ${OUTSIDE_RUN[like.outside!].short.toLowerCase()}. Select the cable to change it.`, 4200)
    return false
  }
  const circuit = p.circuits.find((c) => c.id === cb.circuitId)
  if (circuit && cableSize(circuit, cb).type.startsWith('swa')) {
    // armoured cable out of doors goes in the ground unless something else is said: no need to stop and ask
    const run = OUTSIDE_RUN.buried
    st.mutate((d) => {
      const x = d.cables.find((q) => q.id === cableId)
      if (!x) return
      x.outside = 'buried'
      x.outsideAt = run.at
    }, key)
    st.toast(`Armoured cable out of doors: taken as buried, ${Math.round(run.at * 1000)} mm down. Select the cable to change it.`, 4200)
    return false
  }
  st.setUi({ askOutside: cableId })
  return true
}

/** Mount a board. The first one picks up every item that was waiting for it. */
export function placeBoard(at: Placed, opts: Partial<Board> = {}): ID {
  const st = useStore.getState()
  const first = (st.project?.boards.length ?? 0) === 0
  let id = ''
  let res = { wired: 0, circuits: 0 }
  st.mutate((d) => {
    id = addBoard(d, at, opts).id
    if (first && st.ui.autoWire) res = wireLoose(d)
  })
  if (first) {
    st.setUi({ tool: 'point', chainFrom: undefined })
    st.toast(res.wired ? `Consumer unit placed — ${plural(res.wired, 'item')} wired to it on ${plural(res.circuits, 'circuit')}` : 'Consumer unit placed — now tap to add sockets, lights and anything else', 4200)
  } else {
    // its panel opens when it is tapped: nothing covers the drawing just for having put it there
    st.setUi({ tool: 'select', selection: null })
    st.toast('Board placed — tap it to name it and set it up')
  }
  return id
}

/** Wire whatever is still loose, from a button. */
export function wireLooseNow() {
  const st = useStore.getState()
  let res = { wired: 0, circuits: 0 }
  st.mutate((d) => {
    res = wireLoose(d)
  })
  st.toast(res.wired ? `${plural(res.wired, 'item')} wired${res.circuits ? `, ${plural(res.circuits, 'new circuit')}` : ''}` : 'Nothing needed wiring')
}

// ───────────────────────── Drawing a cable ─────────────────────────

/** Where on the site an item is, on plan. */
export function siteOf(p: Project, n: NodeRef): Vec2 | undefined {
  const it = nodeItem(p, n)
  const b = p.buildings.find((x) => x.id === it?.buildingId)
  return it && b ? toSite(b, v(it.x, it.y)) : undefined
}

/** The stretch the Cable tool draws next, from what is chosen on its bar. */
export function nextLeg(): Leg | null {
  const { ui, project } = useStore.getState()
  const from = project && ui.cableDraft ? nodeItem(project, ui.cableDraft.from) : undefined
  return legFor(ui.cableRoute, ui.levelId, ui.cableH ?? from?.h ?? 0.45)
}

/** Whether the cable being drawn has set off with no corner yet: looking at a wall, straight up to the ceiling or down under the floor. */
export function leavesItem(): boolean {
  const { ui } = useStore.getState()
  return ui.face === 'wall' && (ui.cableRoute === 'ceiling' || ui.cableRoute === 'floor')
}

export function startCable(from: NodeRef) {
  useStore.getState().setUi({ cableDraft: { from, pts: [] } })
}

/** Where the loose end of a run lies, in site plan coordinates. */
export function tailEnd(p: Project, t: CableTail): Vec2 | undefined {
  const it = nodeItem(p, t.from)
  const b = p.buildings.find((x) => x.id === it?.buildingId)
  if (!it || !b) return undefined
  const last = t.pts[t.pts.length - 1]
  return toSite(b, last ? last.at : v(it.x, it.y))
}

/**
 * Leave the cable being drawn where it has got to, as a loose end. It stays
 * on the drawing — in the wall, at the ceiling, under the floor — until it is
 * carried on or joined to another. Straight after a cable has been taken to
 * an item, with nothing drawn since, there is nothing to leave: that cable is in.
 */
export function leaveCable(): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  const draft = st.ui.cableDraft
  if (!p || !draft) return undefined
  const it = nodeItem(p, draft.from)
  const home = p.buildings.find((x) => x.id === it?.buildingId)
  if (!it || !home) return undefined
  const end = nextLeg()
  let id = draft.tailId
  if (!draft.pts.length && !leavesItem()) {
    if (id) removeTail(id)
    cancelCable()
    return undefined
  }
  st.mutate((d) => {
    d.tails ??= []
    let t = d.tails.find((x) => x.id === id)
    if (!t) {
      t = { id: uid(), from: draft.from, pts: [], end: null }
      d.tails.push(t)
      id = t.id
    }
    t.pts = draft.pts.map((q) => ({ at: fromSite(home, q.at), leg: q.leg }))
    t.end = end
  })
  st.setUi({ cableDraft: undefined })
  st.toast('Left as a loose end. With the Cable tool, tap it to carry on — or tap one loose end and then another to join them.', 5200)
  return id
}

/** Pick a loose end up again: the Cable tool carries on from where it was left, run the way it was being run. */
export function resumeTail(id: ID): boolean {
  const st = useStore.getState()
  const p = st.project
  const t = p?.tails?.find((x) => x.id === id)
  const it = p && t ? nodeItem(p, t.from) : undefined
  const home = p?.buildings.find((x) => x.id === it?.buildingId)
  if (!p || !t || !home) return false
  st.setUi({
    tool: 'connect',
    selection: null,
    cableDraft: { from: t.from, pts: t.pts.map((q) => ({ at: toSite(home, q.at), leg: q.leg })), tailId: t.id },
    cableRoute: t.end?.in ?? 'auto',
    cableH: t.end?.h,
  })
  return true
}

/** The item a loose end stops at or right beside, if it could be connected to it. */
export function tailNear(p: Project, id: ID): NodeRef | undefined {
  const t = p.tails?.find((x) => x.id === id)
  const end = t && tailEnd(p, t)
  if (!t || !end) return undefined
  const from = nodeItem(p, t.from)
  const level = t.end?.levelId ?? from?.levelId
  const here: { n: NodeRef; d: number }[] = []
  const offer = (n: NodeRef, levelId: ID) => {
    const at = levelId === level && !sameNode(n, t.from) ? siteOf(p, n) : undefined
    if (at) here.push({ n, d: Math.hypot(at.x - end.x, at.y - end.y) })
  }
  for (const x of p.points) offer({ t: 'p', id: x.id }, x.levelId)
  for (const x of p.boards) offer({ t: 'b', id: x.id }, x.levelId)
  const best = here.sort((a, b) => a.d - b.d)[0]
  return best && best.d < 0.8 ? best.n : undefined
}

/** Connect a loose end to the item it stops at. A last corner put down right beside the item was meant for the item. */
export function landTail(id: ID, to: NodeRef): ID | undefined {
  if (!resumeTail(id)) return undefined
  const { ui, project, setUi } = useStore.getState()
  const d = ui.cableDraft
  const at = project && siteOf(project, to)
  const last = d?.pts[d.pts.length - 1]
  if (d && at && last && Math.hypot(at.x - last.at.x, at.y - last.at.y) < 0.3) setUi({ cableDraft: { ...d, pts: d.pts.slice(0, -1) } })
  const made = finishCable(to, false)
  setUi({ tool: 'select' })
  if (made) useStore.getState().select({ t: 'cable', id: made })
  return made
}

export function removeTail(id: ID) {
  const st = useStore.getState()
  st.mutate((d) => {
    d.tails = (d.tails ?? []).filter((x) => x.id !== id)
  })
  if (st.ui.selection?.t === 'tail' && st.ui.selection.id === id) st.select(null)
}

/**
 * The cable being drawn meets another loose end: the two runs become one
 * cable, from the item this one started at to the item that one started at,
 * by every corner of both.
 */
export function joinTail(id: ID): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  const draft = st.ui.cableDraft
  const t = p?.tails?.find((x) => x.id === id)
  if (!p || !draft || !t || draft.tailId === id) return undefined
  if (sameNode(draft.from, t.from)) {
    st.toast('Both of these runs start at the same item. Join it to a run from somewhere else, or carry this one on.')
    return undefined
  }
  const it = nodeItem(p, t.from)
  const home = p.buildings.find((x) => x.id === it?.buildingId)
  if (!home) return undefined
  // the other run walked backwards, from its loose end to the item it came from
  const back = [...t.pts].reverse()
  const pen = nextLeg()
  const extra = back.map((q, i) => ({ at: toSite(home, q.at), leg: i === 0 ? pen : back[i - 1].leg }))
  st.toast(`Joined: one cable now runs from ${nodeName(p, draft.from)} to ${nodeName(p, t.from)}.`, 3600)
  return finishCable(t.from, false, { extra, last: back.length ? back[back.length - 1].leg : pen, drop: [id] })
}

export function cancelCable() {
  dropPens()
  useStore.getState().setUi({ cableDraft: undefined })
}

/**
 * Put corners on the end of the cable being drawn (site plan coordinates).
 * The stretch to each is run as the bar says, unless `leg` says otherwise —
 * the wall view gives each stretch the height it was drawn at.
 */
export function addCableCorners(at: Vec2[], leg?: Leg | null) {
  const st = useStore.getState()
  const d = st.ui.cableDraft
  if (!d || !at.length) return
  const how = leg === undefined ? nextLeg() : leg
  st.setUi({ cableDraft: { ...d, pts: [...d.pts, ...at.map((q) => ({ at: q, leg: how }))] } })
}

/** Take the last corner back off the cable being drawn, and go back to running it the way it was being run. */
export function undoCableCorner() {
  const st = useStore.getState()
  const d = st.ui.cableDraft
  if (!d) return
  if (!d.pts.length) return cancelCable()
  const gone = d.pts[d.pts.length - 1].leg
  const before = d.pts[d.pts.length - 2]?.leg
  // a stretch drawn on a wall goes back to the height the one before it was at
  const pen = gone?.in === 'wall' ? (before?.in === 'wall' ? before : { ...gone, h: undefined }) : gone
  st.setUi({ cableDraft: { ...d, pts: d.pts.slice(0, -1) }, cableRoute: pen?.in ?? 'auto', cableH: pen?.h })
}

/**
 * A cable of a circuit is being taken to a board. Where that is not the board
 * the circuit starts from: a sub-main now feeds it; a circuit with nothing back
 * to its own board yet moves over to it. Says what was done.
 */
function meetBoard(d: Project, circuitId: ID, boardId: ID): string {
  const c = d.circuits.find((x) => x.id === circuitId)
  const b = d.boards.find((x) => x.id === boardId)
  if (!c || !b || c.boardId === boardId || b.fedBy === circuitId) return ''
  if (c.kind === 'distribution') return feedBoard(d, boardId, circuitId) ? `${b.name} is now supplied by ${c.name}` : ''
  const own = d.boards.find((x) => x.id === c.boardId)
  if (own && d.cables.some((k) => k.circuitId === circuitId && [k.a, k.b].some((n) => n.t === 'b' && n.id === own.id))) return `${c.name} starts from ${own.name}, so this cable to ${b.name} does not count as its supply.`
  Object.assign(c, nextSlot(d, boardId, c.phase === '3P' ? '3P' : undefined))
  c.boardId = boardId
  return `${c.name} is now on ${b.name}, way ${c.way}`
}

/** The ring final that `n` is on, if it has not yet been brought back to its board. */
export function openRingAt(p: Project, n: NodeRef | undefined): ID | undefined {
  if (!n || n.t !== 'p') return undefined
  const pt = p.points.find((x) => x.id === n.id)
  const c = p.circuits.find((x) => x.id === pt?.circuitId)
  return c && c.kind === 'ring' && ringTail(p, c.id) ? c.id : undefined
}

/**
 * Between two boards, which one feeds the other: as it is set already, or else
 * the one that is fed from somewhere itself, or has nothing on it yet, is the far end.
 */
function whichFeeds(p: Project, a: ID, b: ID): { up: ID; down: ID; circuit?: ID } {
  const board = (id: ID) => p.boards.find((x) => x.id === id)!
  const link = (up: ID, down: ID) => p.circuits.find((c) => c.id === board(down).fedBy && c.boardId === up)?.id
  const there = link(a, b)
  if (there) return { up: a, down: b, circuit: there }
  const back = link(b, a)
  if (back) return { up: b, down: a, circuit: back }
  const count = (id: ID) => p.circuits.filter((c) => c.boardId === id).length
  const fed = (id: ID) => board(id).fedBy !== 'origin'
  const turn = fed(a) !== fed(b) ? fed(a) : !count(a) && count(b) > 0
  return turn ? { up: b, down: a } : { up: a, down: b }
}

/**
 * Finish the cable being drawn at `to`. The corners put down become its
 * route; with none, the app works the route out. Drawing carries on from
 * `to`, so a run of cables can be put in one after the other.
 */
export function finishCable(to: NodeRef, carryOn = true, join?: { extra: { at: Vec2; leg: Leg | null }[]; last: Leg | null; drop: ID[] }): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  const ui = st.ui
  const draft = ui.cableDraft
  if (!p || !draft) return undefined
  const from = draft.from
  const pts = join ? [...draft.pts, ...join.extra] : draft.pts
  const gone = [...(draft.tailId ? [draft.tailId] : []), ...(join?.drop ?? [])]
  if (sameNode(from, to)) {
    cancelCable()
    return undefined
  }
  const pa = from.t === 'p' ? p.points.find((x) => x.id === from.id) : undefined
  const pb = to.t === 'p' ? p.points.find((x) => x.id === to.id) : undefined
  let circuitId = pa?.circuitId ?? pb?.circuitId ?? ui.activeCircuitId
  // a switch joined to something on another circuit: one of the two comes over, whichever has less to lose by it
  let move: { id: ID; to: ID } | undefined
  if (pa?.circuitId && pb?.circuitId && pa.circuitId !== pb.circuitId) {
    const sw = isSwitch(pa.kind) ? pa : isSwitch(pb.kind) ? pb : undefined
    const load = sw === pa ? pb : pa
    if (sw && canSwitch(load.kind)) {
      circuitId = groupsOfSwitch(p, sw.id).some(setSize) ? sw.circuitId : load.circuitId
      move = circuitId === sw.circuitId ? { id: load.id, to: circuitId! } : { id: sw.id, to: circuitId! }
    }
  }
  const key = oneTap()
  // board to board: a sub-main, whatever circuit happens to be chosen
  const feed = from.t === 'b' && to.t === 'b' ? whichFeeds(p, from.id, to.id) : undefined
  if (feed) {
    const spare = (c: { id: ID; boardId: ID; kind: string }) => c.kind === 'distribution' && c.boardId === feed.up && !p.boards.some((b) => b.fedBy === c.id) && !p.cables.some((k) => k.circuitId === c.id && (k.b.t === 'b' || k.a.t === 'b'))
    circuitId = feed.circuit ?? (p.circuits.find((c) => c.id === ui.activeCircuitId && spare(c)) ?? p.circuits.find(spare))?.id
    if (!circuitId) {
      const name = p.boards.find((b) => b.id === feed.down)?.name
      st.mutate((d) => {
        circuitId = addCircuit(d, feed.up, 'submain', { name: `Sub-main to ${name || 'board'}`, ib: undefined }).id
      }, key)
    }
  }
  // neither is on a circuit yet: the one either of them would have been put on, made if there is none
  if (!circuitId || (ui.autoWire && !pa?.circuitId && !pb?.circuitId && !feed && from.t !== 'b' && to.t !== 'b')) {
    const plan = [pa, pb].map((x) => x && planFor(p, x.kind, x, x.id)).find((x) => x?.circuitId || x?.create)
    if (plan?.circuitId) circuitId = plan.circuitId
    else if (plan?.create) {
      const { boardId, template, name } = plan.create
      st.mutate((d) => {
        circuitId = addCircuit(d, boardId, template, { name }).id
      }, key)
    }
  }
  const circuit = useStore.getState().project!.circuits.find((c) => c.id === circuitId)
  if (!circuitId || !circuit) {
    st.toast(p.boards.length ? 'Choose a circuit first: neither of these is on one yet.' : 'Put a consumer unit in first: a cable has to belong to a circuit, and there is nothing yet to start one from.', 4600)
    return undefined
  }
  const last = join ? join.last : nextLeg()
  let drawn: ID | undefined
  let note = ''
  st.mutate((d) => {
    if (gone.length && d.tails) d.tails = d.tails.filter((x) => !gone.includes(x.id))
    for (const id of [pa?.id, pb?.id]) {
      const pt = d.points.find((x) => x.id === id)
      if (pt && !pt.circuitId) pt.circuitId = circuitId
    }
    if (move) {
      // it is wired by what is being drawn, not by what would have been put in for it
      assignCircuit(d, move.id, move.to, false)
      note = `${nodeName(d, { t: 'p', id: move.id })} is now on ${d.circuits.find((x) => x.id === move!.to)?.name ?? 'the same circuit'}`
    } else if (pa?.circuitId && pb?.circuitId && pa.circuitId !== pb.circuitId) {
      note = `These two are on different circuits. The cable is part of ${circuit.name}.`
    }
    if (feed) {
      const down = d.boards.find((b) => b.id === feed.down)
      if (down && down.fedBy !== circuitId && feedBoard(d, down.id, circuitId!)) note = `${down.name} is now supplied from ${d.boards.find((b) => b.id === feed.up)?.name ?? 'here'} by ${circuit.name}`
    } else if (from.t === 'b' || to.t === 'b') note = meetBoard(d, circuitId!, from.t === 'b' ? from.id : to.id) || note
    const between = d.cables.filter((k) => k.circuitId === circuitId && ((sameNode(k.a, from) && sameNode(k.b, to)) || (sameNode(k.a, to) && sameNode(k.b, from))))
    // the two legs of a ring with one socket on it both run between that socket and the board
    const twin = circuit.kind === 'ring' && between.length === 1 && (from.t === 'b' || to.t === 'b') && d.cables.filter((k) => k.circuitId === circuitId && k.role === 'feed').length === 1
    let c = twin ? undefined : between[0]
    const fresh = !c
    if (!c) {
      const done = drawCable(d, circuitId!, from, to, { spec: ui.cablePen, twin })
      c = done.cable
      if (done.note) note = note ? `${note} · ${done.note}` : done.note
      if (c && !pts.length && ui.cableRoute !== 'auto') c.route = ui.cableRoute
    } else if (!c.drawn) {
      // it was put in automatically; drawn over, it is there to stay
      c.drawn = true
      unCut(d, c)
      if (isLighting(circuit)) rewireLighting(d, circuitId!)
      note = pts.length ? 'These two were already connected: the cable now follows the route you drew.' : ''
      c = d.cables.find((k) => k.id === c!.id)
    } else note = pts.length ? 'These two were already connected: the cable now follows the route you drew.' : ''
    if (!c) return
    if (pts.length) {
      // corners are kept in the plan of the building the cable's own first end is in
      const a = nodeItem(d, c.a)
      const home = d.buildings.find((x) => x.id === a?.buildingId)
      if (!home) return
      const fwd = sameNode(c.a, from)
      const via = pts.map((q) => fromSite(home, q.at))
      const legs = [...pts.map((q) => q.leg), last]
      c.manual = true
      c.via = fwd ? via : via.reverse()
      if (legs.some(Boolean)) c.legs = fwd ? legs : legs.reverse()
      else delete c.legs
      drawn = c.id
    } else if (fresh) drawn = c.id
  }, key)
  if (drawn) {
    // say at once if it cannot be run where it was put
    const cur = useStore.getState().project
    const cb = cur?.cables.find((q) => q.id === drawn)
    const bad = cur && cb && st.settings.hints ? routeIssues(cur, cb.id, routeOf(cur, cb, cur.circuits.find((q) => q.id === cb.circuitId)).issues).find((i) => i.level === 'fail') : undefined
    if (bad) note = bad.text
    else if (circuit.kind === 'ring' && to.t === 'b' && cur && !note && isRingClosed(cur, circuitId)) note = `${circuit.name}: the ring is back at the board.`
  }
  if (note) st.toast(note, 4200)
  if (drawn) settleOutside(drawn, key)
  st.setUi({ cableDraft: carryOn && to.t === 'p' ? { from: to, pts: [], joined: true } : undefined })
  return drawn
}

/**
 * Bring a ring final back to its board. While a cable is being drawn from the
 * ring's last socket, that cable (with its corners) is the one taken back;
 * otherwise the last socket is joined to the board by the usual route.
 */
export function ringToBoard(circuitId: ID): boolean {
  const st = useStore.getState()
  const p = st.project
  const c = p?.circuits.find((x) => x.id === circuitId)
  if (!p || !c) return false
  const draft = st.ui.cableDraft
  if (draft && openRingAt(p, draft.from) === circuitId) return !!finishCable({ t: 'b', id: c.boardId }, false)
  let id: ID | undefined
  const key = oneTap()
  st.mutate((d) => {
    id = closeRing(d, circuitId)?.id
  }, key)
  if (!id) {
    st.toast('There is nothing on this ring to bring back yet.')
    return false
  }
  st.toast(`${c.name}: the ring is back at the board.`)
  settleOutside(id, key)
  return true
}
