// Putting electrical items down, from the plan or from the 3D view: the item
// lands, wires itself where it can, and the user is told what happened.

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
      res = { plan: { none: r.plan.none }, circuitId: r.circuitId, circuitName: r.circuitName, created: r.created, pointId: r.pointId }
    })
    if (!res) return undefined
    if (res.circuitId && res.circuitId !== ui.activeCircuitId) st.setUi({ activeCircuitId: res.circuitId })
    if (res.created) st.toast(`${kindName(kind)} added on a new circuit: ${res.circuitName}`)
    else if (res.plan.none === 'no-board' && waiting === 0) st.toast('Placed. Add the consumer unit whenever you like and everything is wired to it.', 5200)
    return res.pointId
  }
  const circuitId = ui.activeCircuitId && p.circuits.some((c) => c.id === ui.activeCircuitId) ? ui.activeCircuitId : undefined
  let id: ID | undefined
  st.mutate((d) => {
    id = addPoint(d, kind, at, circuitId, ui.chainFrom).id
  })
  if (ui.chainFrom) st.setUi({ chainFrom: undefined })
  return id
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
