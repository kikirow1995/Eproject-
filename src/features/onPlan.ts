// From a circuit to the drawing: to look at it, to put its items on it, or to run its cables. And from there to its tests.

import { useStore, type UI } from '../model/store'
import type { ID } from '../model/types'
import { storeyOf, templateOf } from '../model/ways'

/** Go to the drawing for something about a circuit, on a storey where some of it is. */
export function toCircuit(id: ID, patch: Partial<UI> = {}) {
  const { project: p, ui, jump } = useStore.getState()
  if (p) jump({ tab: 'model', activeCircuitId: id, ...storeyOf(p, id, ui.levelId), ...patch })
}
/** It by itself on the drawing, with all of it in view. What was picked there before, such as its board, is let go of: the panel for that would lie over it. */
export const showCircuit = (id: ID, patch: Partial<UI> = {}) => toCircuit(id, { solo: id, selection: null, fitNonce: (useStore.getState().ui.fitNonce ?? 0) + 1, ...patch })

/** Which view the drawing is gone on with in: for somebody who is at it already the one they are in, and for somebody from another page the plan. */
export const atDrawing = (): Partial<UI> => (useStore.getState().ui.tab === 'model' ? {} : { mode: '2d' })

const byHand = (): Partial<UI> => ({ ...atDrawing(), face: 'plan', chainFrom: undefined, solo: undefined, selection: null })

/** Open a storey to work on, in whichever view is open: in 3D the building is cut away to it. */
export function openStorey(buildingId: ID, levelId: ID) {
  const { ui, setUi, setLayers } = useStore.getState()
  if (ui.mode === '3d' && ui.layers.allLevels) setLayers({ allLevels: false })
  setUi({ buildingId, levelId, face: 'plan', panel: 'none', tool: 'select', selection: null })
}

/** Put items on it by hand: whatever is placed next goes on this circuit. */
export function placeOn(id: ID) {
  const { project: p, ui } = useStore.getState()
  const c = p?.circuits.find((x) => x.id === id)
  toCircuit(id, { ...byHand(), tool: 'point', placeKind: ui.activeCircuitId === id ? ui.placeKind : ((c && templateOf(c)?.point) ?? 'socket2'), autoWire: false })
}

/** Run its cables by hand. */
export const wireOn = (id: ID) => toCircuit(id, { ...byHand(), tool: 'connect' })

/** Go to what a circuit reads: at each of its points, or on the schedule where it has none and only feeds another board. */
export function toTests(id: ID) {
  const { project: p, jump } = useStore.getState()
  jump({ tab: 'test', testView: p?.circuits.find((c) => c.id === id)?.kind === 'distribution' ? 'schedule' : 'points', activeCircuitId: id })
}
