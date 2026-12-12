// Putting electrical items down, from the plan or from the 3D view: the item
// lands, wires itself where it can, and the user is told what happened.

import { OUTSIDE_RUN, nodeItem, routeOf } from '../elec/routes'
import { fromSite, toSite, v } from '../geom/geom'
import { loosePoints, placeAuto, wireLoose, type AutoResult } from './auto'
import { kindName } from './catalog'
import { legFor } from './legs'
import { roleFor } from './lighting'
import { addBoard, addPoint, closeRing, connect, ringTail, sameNode } from './ops'
import { useStore } from './store'
import type { Board, ID, Leg, NodeRef, Placed, Project, Vec2 } from './types'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** Place an item of `kind`; it is wired automatically unless the user chose a circuit or no wiring. */
export function placeItem(kind: string, at: Placed): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  if (!p) return undefined
  const ui = st.ui
  if (ui.autoWire) {
    const waiting = loosePoints(p).length
    let res: (AutoResult & { pointId: ID }) | undefined
    st.mutate((d) => {
      const r = placeAuto(d, kind, at)
      res = { plan: { none: r.plan.none }, circuitId: r.circuitId, circuitName: r.circuitName, created: r.created, note: r.note, pointId: r.pointId }
    })
    if (!res) return undefined
    if (res.circuitId && res.circuitId !== ui.activeCircuitId) st.setUi({ activeCircuitId: res.circuitId })
    if (res.created) st.toast(`${kindName(kind)} added on a new circuit: ${res.circuitName}${res.note ? ` · ${res.note}` : ''}`)
    else if (res.note) st.toast(res.note, 3600)
    else if (res.plan.none === 'no-board' && waiting === 0) st.toast('Placed. Add the consumer unit whenever you like and everything is wired to it.', 5200)
    askOutside(res.pointId)
    return res.pointId
  }
  const circuitId = ui.activeCircuitId && p.circuits.some((c) => c.id === ui.activeCircuitId) ? ui.activeCircuitId : undefined
  let id: ID | undefined
  st.mutate((d) => {
    id = addPoint(d, kind, at, circuitId, ui.chainFrom).id
  })
  if (ui.chainFrom) st.setUi({ chainFrom: undefined })
  if (id) askOutside(id)
  return id
}

/** If wiring an item has taken a cable out of doors, ask how that cable is to be run. */
function askOutside(pointId: ID) {
  const p = useStore.getState().project
  if (!p) return
  for (const cb of p.cables) if ((cb.a.t === 'p' && cb.a.id === pointId) || (cb.b.t === 'p' && cb.b.id === pointId)) if (settleOutside(cb.id)) return
}

/**
 * A cable that has been taken out of doors with nothing said about how: run it
 * the way the rest of its circuit is run outside, or else ask. Returns whether it asked.
 */
export function settleOutside(cableId: ID): boolean {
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
    })
    st.toast(`Run outside the same way as the rest of this circuit: ${OUTSIDE_RUN[like.outside!].short.toLowerCase()}. Select the cable to change it.`, 4200)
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
    st.select({ t: 'board', id })
    st.setUi({ tool: 'select' })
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

export function startCable(from: NodeRef) {
  useStore.getState().setUi({ cableDraft: { from, pts: [] } })
}

export function cancelCable() {
  useStore.getState().setUi({ cableDraft: undefined })
}

/** Put corners on the end of the cable being drawn (site plan coordinates), run as the bar says. */
export function addCableCorners(at: Vec2[]) {
  const st = useStore.getState()
  const d = st.ui.cableDraft
  if (!d || !at.length) return
  const leg = nextLeg()
  st.setUi({ cableDraft: { from: d.from, pts: [...d.pts, ...at.map((q) => ({ at: q, leg }))] } })
}

/** Take the last corner back off the cable being drawn. */
export function undoCableCorner() {
  const st = useStore.getState()
  const d = st.ui.cableDraft
  if (!d) return
  if (!d.pts.length) return cancelCable()
  st.setUi({ cableDraft: { from: d.from, pts: d.pts.slice(0, -1) } })
}

/** The ring final that `n` is on, if it has not yet been brought back to its board. */
export function openRingAt(p: Project, n: NodeRef | undefined): ID | undefined {
  if (!n || n.t !== 'p') return undefined
  const pt = p.points.find((x) => x.id === n.id)
  const c = p.circuits.find((x) => x.id === pt?.circuitId)
  return c && c.kind === 'ring' && ringTail(p, c.id) ? c.id : undefined
}

/**
 * Finish the cable being drawn at `to`. The corners put down become its
 * route; with none, the app works the route out. Drawing carries on from
 * `to`, so a run of cables can be put in one after the other.
 */
export function finishCable(to: NodeRef, carryOn = true): ID | undefined {
  const st = useStore.getState()
  const p = st.project
  const ui = st.ui
  const draft = ui.cableDraft
  if (!p || !draft) return undefined
  const from = draft.from
  if (sameNode(from, to)) {
    cancelCable()
    return undefined
  }
  const pa = from.t === 'p' ? p.points.find((x) => x.id === from.id) : undefined
  const pb = to.t === 'p' ? p.points.find((x) => x.id === to.id) : undefined
  const circuitId = pa?.circuitId ?? pb?.circuitId ?? ui.activeCircuitId
  if (!circuitId || !p.circuits.some((c) => c.id === circuitId)) {
    st.toast('Choose a circuit first: neither of these is on one yet.')
    return undefined
  }
  const circuit = p.circuits.find((c) => c.id === circuitId)!
  const last = nextLeg()
  let drawn: ID | undefined
  let note = ''
  st.mutate((d) => {
    for (const id of [pa?.id, pb?.id]) {
      const pt = d.points.find((x) => x.id === id)
      if (pt && !pt.circuitId) pt.circuitId = circuitId
    }
    const between = d.cables.filter((k) => k.circuitId === circuitId && ((sameNode(k.a, from) && sameNode(k.b, to)) || (sameNode(k.a, to) && sameNode(k.b, from))))
    // the two legs of a ring with one socket on it both run between that socket and the board
    const twin = circuit.kind === 'ring' && between.length === 1 && (from.t === 'b' || to.t === 'b') && d.cables.filter((k) => k.circuitId === circuitId && k.role === 'feed').length === 1
    let c = twin ? undefined : between[0]
    const fresh = !c
    if (!c) {
      const job = roleFor(d, circuitId, from, to)
      c = connect(d, circuitId, from, to, job.role, twin)
      if (c && job.group) c.group = job.group
      if (c && !draft.pts.length && ui.cableRoute !== 'auto') c.route = ui.cableRoute
    } else note = draft.pts.length ? 'These two were already connected: the cable now follows the route you drew.' : 'Those two are already connected.'
    if (!c) return
    if (draft.pts.length) {
      // corners are kept in the plan of the building the cable's own first end is in
      const a = nodeItem(d, c.a)
      const home = d.buildings.find((x) => x.id === a?.buildingId)
      if (!home) return
      const fwd = sameNode(c.a, from)
      const via = draft.pts.map((q) => fromSite(home, q.at))
      const legs = [...draft.pts.map((q) => q.leg), last]
      c.manual = true
      c.via = fwd ? via : via.reverse()
      if (legs.some(Boolean)) c.legs = fwd ? legs : legs.reverse()
      else delete c.legs
      drawn = c.id
    } else if (fresh) drawn = c.id
  })
  if (drawn) {
    // say at once if it cannot be run where it was put
    const cur = useStore.getState().project
    const cb = cur?.cables.find((q) => q.id === drawn)
    const bad = cur && cb ? routeOf(cur, cb, cur.circuits.find((q) => q.id === cb.circuitId)).issues.find((i) => i.level === 'fail') : undefined
    if (bad) note = bad.text
    else if (circuit.kind === 'ring' && to.t === 'b' && cur && !ringTail(cur, circuitId)) note = `${circuit.name}: the ring is back at the board.`
  }
  if (note) st.toast(note, 4200)
  if (drawn) settleOutside(drawn)
  st.setUi({ cableDraft: carryOn && to.t === 'p' ? { from: to, pts: [] } : undefined })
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
  st.mutate((d) => {
    id = closeRing(d, circuitId)?.id
  })
  if (!id) {
    st.toast('There is nothing on this ring to bring back yet.')
    return false
  }
  st.toast(`${c.name}: the ring is back at the board.`)
  settleOutside(id)
  return true
}
