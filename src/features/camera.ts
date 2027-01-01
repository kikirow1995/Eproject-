// Whichever view of a build is on the screen can be asked where it is looked at from, and for a picture of itself.

import type { Box } from '../plan/clear'
import type { ID, Looked } from '../model/types'
import { readPicture, type Picture } from '../platform/pictures'

/** Each view, for as long as it is on the screen. */
export interface Camera {
  view: 'plan' | 'wall' | '3d' | 'walk'
  size(): { w: number; h: number }
  take(): Promise<Blob | null> | Blob | null
  /** Be where it is on its way to, where it goes there and is not there at once. */
  arrive?(): void
  /** It has been asked to be somewhere, and is not there yet. */
  going?(): boolean
  from(): Looked | undefined
  /** How far in from each edge it is clear of what is said of a job. */
  spare(): Box
}
let camera: Camera | undefined
export function beCamera(c: Camera): () => void {
  camera = c
  return () => {
    if (camera === c) camera = undefined
  }
}
export const cameraNow = (): Camera | undefined => camera

/** Where the view that is on the screen is looked at from now. */
export const lookingFrom = (): Looked | undefined => camera?.from()

export const drawn = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** Once a view that has been asked for is on the screen and is where it was going. False: it did not come up in time, as when the app has been put away. */
export async function viewReady(view: Camera['view'], most = 12000): Promise<boolean> {
  const until = Date.now() + most
  while (camera?.view !== view || document.hidden) {
    if (Date.now() > until) return false
    await wait(60)
  }
  // what has only just been put on the drawing, or asked for of the view, is there from the next time it is drawn
  await drawn()
  await wait(view === 'plan' || view === 'wall' ? 60 : 350)
  camera?.arrive?.()
  await drawn()
  return true
}

/** A picture of a view that has been asked for, once it is there. `side`: the longest side of the picture. */
export async function pictureOf(view: Camera['view'], side = 1280, most = 12000): Promise<Picture | undefined> {
  if (!(await viewReady(view, most))) return undefined
  const blob = await camera?.take()
  return blob ? readPicture(blob, side, 0.82) : undefined
}

/**
 * A picture of the view as it is this instant, and no more of it than there is to be seen beside what is said of a job. In 3D what
 * is looked at is in the middle of the picture, wherever on the screen it has been put to be clear of that.
 */
export async function snap(side = 1600): Promise<Picture | undefined> {
  const c = camera
  if (!c) return undefined
  const { w, h } = c.size()
  const r = c.spare()
  // it is taken now: whatever becomes of the view while it is made into a picture
  const taken = c.take()
  const [wide, high] = [w - r.left - r.right, h - r.top - r.bottom]
  const flat = c.view === 'plan' || c.view === 'wall'
  const part = wide > 40 && high > 40 ? { x: (flat ? r.left : (w - wide) / 2) / w, y: (flat ? r.top : (h - high) / 2) / h, w: wide / w, h: high / h } : { x: 0, y: 0, w: 1, h: 1 }
  const blob = await taken
  return blob ? readPicture(blob, side, 0.84, part) : undefined
}

/** On the plan and on a wall, how much of the view the whole of a cable takes up. */
export function reachOf(cable: ID, w: number, h: number): { x: number; y: number; w: number; h: number } | undefined {
  const view = document.querySelector('.plan2d')?.getBoundingClientRect()
  const its = document.querySelector(`.plan2d [data-hit="cable:${cable}"]`)?.getBoundingClientRect()
  return view && its && { x: (its.x - view.x) / w, y: (its.y - view.y) / h, w: its.width / w, h: its.height / h }
}
