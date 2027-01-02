// Opening the menu of finishes for something, from its panel or by pressing the thing itself, and shutting it again.

import { findRoom } from '../model/ops'
import { fabricOf } from '../model/fabric'
import { keyOf, usedFor, type FinishOn } from '../model/finishing'
import { useStore } from '../model/store'
import type { Selection } from '../model/types'

/** Whether something with a finish is a part of what is selected, so that its panel is what there is to go back to. */
const isOf = (sel: Selection, on: FinishOn): boolean => {
  if (!sel || !('id' in sel)) return false
  if (on.t === 'side') return sel.t === 'building' ? sel.id === on.buildingId : sel.t === 'wall' || sel.t === 'room'
  if (sel.t === 'wall') return on.t === 'wall' || on.t === 'room'
  return sel.id === on.id && (sel.t === on.t || (sel.t === 'building' && on.t === 'roof'))
}

export function dress(on: FinishOn) {
  const { ui, setUi } = useStore.getState()
  setUi({ panel: 'finishes', finishing: on, tool: 'select', ...(isOf(ui.selection, on) ? {} : { selection: null }) })
}
export const undress = () => useStore.getState().setUi({ panel: 'none', finishing: undefined, selection: null })
/** Back to the panel that it was opened from. */
export const dressed = () => useStore.getState().setUi({ panel: 'none', finishing: undefined })

/** Look at it in 3D, with the menu still there: the whole of the building for what is on the outside of it, and the storey cut open for a room. */
export function seeDressed(on: FinishOn) {
  const { ui, project, setUi } = useStore.getState()
  const f = on.t === 'room' && project ? findRoom(project, on.id) : undefined
  const at = on.t === 'side' ? { buildingId: on.buildingId, levelId: on.levelId } : f ? { buildingId: f.b.id, levelId: f.l.id } : {}
  const a = on.t === 'asset' ? project?.assets.find((x) => x.id === on.id) : undefined
  if (a) Object.assign(at, { buildingId: a.buildingId, levelId: a.levelId })
  // what is in a room is seen as the room is
  const cut = !!f || (!!a && !!project && usedFor(project, on) === 'inside')
  setUi({ mode: '3d', face: 'plan', tool: 'select', ...at, layers: { ...ui.layers, allLevels: !cut, ...(cut ? {} : { roof: true }) } })
}

/** The place that the menu goes on to, when something else of the same sort is selected while it is open. */
export function goesTo(on: FinishOn, sel: NonNullable<Selection>): FinishOn | undefined {
  if (!('id' in sel)) return undefined
  if (sel.t === 'room') return on.t === 'room' ? { ...on, id: sel.id } : undefined
  if (sel.t === 'wall') return on.t === 'wall' || on.t === 'side' ? { t: 'wall', id: sel.id } : undefined
  if (sel.t === 'roof') return on.t === 'roof' ? { t: 'roof', id: sel.id, part: sel.part } : undefined
  if (sel.t === 'asset') return on.t === 'asset' && fabricOf(useStore.getState().project?.assets.find((a) => a.id === sel.id)) ? { t: 'asset', id: sel.id } : undefined
  if (sel.t === 'building' || sel.t === 'ground' || sel.t === 'road') return on.t === sel.t ? { t: sel.t, id: sel.id } : undefined
  return undefined
}
export const isSame = (a: FinishOn | undefined, b: FinishOn | undefined) => a === b || (!!a && !!b && keyOf(a) === keyOf(b))
