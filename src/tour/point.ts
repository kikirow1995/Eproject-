// Pointing at something with the Explain tool, in the demos: on the plan at one of the things on it, and in 3D at what is in
// the middle of the view.

import { shoot } from '../features/explaining'
import type { About } from '../model/types'
import { GLIDE, pointTo, pressDown, type Hand } from './hand'

/** Take the picture as a tap there would, with a ring round it, and see it come up to have its words put to it. */
export async function pointOut(h: Hand, on: About): Promise<void> {
  const view = await h.find('.plan2d || .view3d')
  const box = view.getBoundingClientRect()
  const r = (view.querySelector(`[data-hit="${on.t}:${on.id}"]`) ?? view).getBoundingClientRect()
  const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  pointTo(at)
  await h.wait(GLIDE + 120)
  pressDown()
  await h.wait(170)
  await shoot({ on, x: at.x - box.left, y: at.y - box.top })
  await h.find('.step-sheet')
}
