// Putting electrical items down, from the plan or from the 3D view: the item
// lands, wires itself where it can, and the user is told what happened.

import { OUTSIDE_RUN, routeOf } from '../elec/routes'
import { loosePoints, placeAuto, wireLoose, type AutoResult } from './auto'
import { kindName } from './catalog'
import { addBoard, addPoint } from './ops'
import { useStore } from './store'
import type { ID, Placed } from './types'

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
export function placeBoard(at: Placed): ID {
  const st = useStore.getState()
  const first = (st.project?.boards.length ?? 0) === 0
  let id = ''
  let res = { wired: 0, circuits: 0 }
  st.mutate((d) => {
    id = addBoard(d, at).id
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
