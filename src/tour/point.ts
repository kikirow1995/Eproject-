// Pointing something out in the scene of a job, in the demos: on the plan at one of the things on it, and in 3D at what is in
// the middle of the view.

import { shoot } from '../features/explaining'
import type { About, Note } from '../model/types'
import { T } from './step'
import { GLIDE, pointTo, pressDown, type Hand } from './hand'

/** Point it out as a tap there would, to have its words put to it. `at`: a spot with nothing there yet. */
export async function pointOut(h: Hand, on: About, at3?: Note['at']): Promise<void> {
  // the view goes to where the scene is first
  await h.find(T('scene-words'))
  await h.wait(900)
  const view = await h.find('.plan2d || .view3d')
  const box = view.getBoundingClientRect()
  const r = (view.querySelector(`[data-hit="${on.t}:${on.id}"]`) ?? view).getBoundingClientRect()
  const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  pointTo(at)
  await h.wait(GLIDE + 120)
  pressDown()
  await h.wait(170)
  shoot({ on, at: at3, x: at.x - box.left, y: at.y - box.top })
  await h.find('.scene-panel .lit-chip')
}
