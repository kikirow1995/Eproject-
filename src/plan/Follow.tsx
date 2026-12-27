// What follows the mouse over the drawing: the item in hand, the next stretch of a wall or a cable. Where the mouse is
// is kept out of the drawing's own state, so that moving it draws only these small parts again and not every room, item and cable.

import { useSyncExternalStore, type ReactNode } from 'react'
import type { Hit3D } from '../model/place'
import type { Vec2 } from '../model/types'

/** Where the mouse is, in the plan coordinates of the building being drawn in. Nowhere once it leaves the view, and with a finger. */
export class Mouse {
  at: Vec2 | null = null
  /** In 3D, the surface it is over. */
  on: Hit3D | null = null
  private told = new Set<() => void>()

  move = (at: Vec2 | null, on: Hit3D | null = null) => {
    if (at === this.at) return
    this.at = at
    this.on = on
    for (const tell of this.told) tell()
  }

  watch = (tell: () => void) => {
    this.told.add(tell)
    return () => void this.told.delete(tell)
  }
}

/** Draws what is inside it again each time the mouse moves. */
export function Follow({ mouse, children }: { mouse: Mouse; children: (at: Vec2 | null) => ReactNode }) {
  return children(useSyncExternalStore(mouse.watch, () => mouse.at))
}
