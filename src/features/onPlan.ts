// From a circuit to the drawing: to look at it, to put its items on it, or to run its cables. And from there to its tests.

import { useStore, type UI } from '../model/store'
import type { ID } from '../model/types'
import { storeyOf, templateOf } from '../model/ways'

/** Go to the drawing for something about a circuit, on a storey where some of it is. */
export function toCircuit(id: ID, patch: Partial<UI> = {}) {
  const { project: p, ui, jump } = useStore.getState()
  if (p) jump({ tab: 'model', activeCircuitId: id, ...storeyOf(p, id, ui.levelId), ...patch })
}

const BY_HAND: Partial<UI> = { mode: '2d', face: 'plan', chainFrom: undefined, solo: undefined, selection: null }

/** Put items on it by hand: whatever is placed next goes on this circuit. */
export function placeOn(id: ID) {
  const { project: p, ui } = useStore.getState()
  const c = p?.circuits.find((x) => x.id === id)
  toCircuit(id, { ...BY_HAND, tool: 'point', placeKind: ui.activeCircuitId === id ? ui.placeKind : ((c && templateOf(c)?.point) ?? 'socket2'), autoWire: false })
}

/** Run its cables by hand. */
export const wireOn = (id: ID) => toCircuit(id, { ...BY_HAND, tool: 'connect' })

/** Go to what a circuit reads: at each of its points, or on the schedule where it has none and only feeds another board. */
export function toTests(id: ID) {
  const { project: p, jump } = useStore.getState()
  jump({ tab: 'test', testView: p?.circuits.find((c) => c.id === id)?.kind === 'distribution' ? 'schedule' : 'points', activeCircuitId: id })
}
