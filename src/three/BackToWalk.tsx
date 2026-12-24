// Looking at one wall square-on, having walked up to it: how to get there, and how to get back.

import { Footprints } from 'lucide-react'
import { useEffect } from 'react'
import { faceAt } from '../model/faces'
import { pointKind } from '../model/catalog'
import { useStore, useUi } from '../model/store'
import type { ID, Vec2 } from '../model/types'

/** Where the walk was broken off. */
let from: { project: ID; buildingId: ID; levelId: ID } | undefined

/** Open the wall at a place as a drawing of its own, with everything that is on it and in it. */
export function openWall(w: { buildingId: ID; levelId: ID; at: Vec2; out?: Vec2 }): boolean {
  const { project: p, ui, setUi } = useStore.getState()
  const level = p?.buildings.find((b) => b.id === w.buildingId)?.levels.find((l) => l.id === w.levelId)
  const face = level && (faceAt(level, w.at, 1, w.out) ?? faceAt(level, w.at, 1))
  if (!p || !face) return false
  from = ui.mode === 'walk' ? { project: p.id, buildingId: ui.buildingId, levelId: ui.levelId } : undefined
  setUi({
    mode: '2d',
    face: 'wall',
    elev: face,
    buildingId: w.buildingId,
    levelId: w.levelId,
    pickWall: false,
    tool: 'select',
    selection: null,
    ...(pointKind(ui.placeKind).mount === 'wall' ? {} : { placeKind: 'socket2' }),
  })
  return true
}

/** On the wall view, when it was opened from the walk: back to where you stood. */
export function BackToWalk() {
  const ui = useUi()
  const id = useStore((s) => s.project?.id)
  const on = ui.mode === '2d' && ui.face === 'wall'
  // gone on to something else: the way back is closed
  useEffect(() => {
    if (!on) from = undefined
  }, [on])
  if (!on || !from || from.project !== id) return null
  return (
    <button
      className="btn primary float back-walk"
      onClick={() => {
        const { buildingId, levelId } = from!
        useStore.getState().setUi({ mode: 'walk', face: 'plan', buildingId, levelId, tool: 'select', selection: null })
      }}
    >
      <Footprints size={16} /> Back to walking
    </button>
  )
}
