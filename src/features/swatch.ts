// Small pictures of the finishes, for picking one by. There are hundreds, and to draw one takes longer than a tap can be kept waiting: so
// each is drawn when it is first in sight, one at a time and in between everything else, and kept for the next time.

import type { WallFinish } from '../model/types'
import type { Surface } from '../model/surfaces'
import { getThumb } from '../platform/pictures'
import { surfaceSample } from '../three/drawSurface'

/** How many dots each is drawn in: enough for a tile on a phone, and few enough for some hundreds of them to be kept. */
export const WIDE = 112
export const HIGH = 78
/** How many are kept. A list is gone up and down in, and the furthest off are the ones that are let go. */
const KEEP = 260

/** A finish as it is seen through a small window, four numbers to a dot. */
export const swatchDots = (s: Surface, W = WIDE, H = HIGH): Uint8ClampedArray<ArrayBuffer> => surfaceSample(s, W, H).data()

/** The five plain facings that there have always been, as near as a finish can say what they are: they are made another way, and this is for their pictures. */
export const PLAIN: Record<WallFinish, Surface> = {
  brick: { id: 'plain-brick', name: 'Brick', t: 'texture', use: ['outside'], base: '#b06a4f', look: { kind: 'units', w: 0.225, h: 0.075, joint: 0.01, joints: '#c2b19d', tones: ['#ab5c43', '#b5674c', '#a4553d', '#bb7055', '#99503b'], bond: 'stretcher' } },
  render: { id: 'plain-render', name: 'Render', t: 'texture', use: ['outside'], base: '#e8e2d4', look: { kind: 'grains', colours: ['#f2ecdf', '#dbd4c4'], many: 6000, min: 0.004, max: 0.012 } },
  stone: { id: 'plain-stone', name: 'Stone', t: 'texture', use: ['outside'], base: '#b3ab9b', look: { kind: 'units', w: 0.3, h: 0.13, joint: 0.012, joints: '#a59c8b', tones: ['#b9b09f', '#aba291', '#c2b9a8', '#9f9787'], bond: 'stretcher', odd: 0.5 } },
  timber: { id: 'plain-timber', name: 'Timber', t: 'texture', use: ['outside'], base: '#94714e', look: { kind: 'boards', w: 0.15, gap: 0.006, gaps: '#5f4630', tones: ['#94714e', '#8a6846', '#9d7a56'], grain: 0.5, lap: true } },
  metal: { id: 'plain-metal', name: 'Metal', t: 'texture', use: ['outside'], base: '#7b8795', look: { kind: 'ribs', every: 0.2, wide: 0.04, form: 'box', up: true, deep: 0.5 } },
}

// ───────────────────────── One at a time ─────────────────────────

const made = new Map<Surface, ImageData>()
const waiting = new Map<HTMLCanvasElement, Surface>()
let busy = false

const show = (to: HTMLCanvasElement, d: ImageData) => {
  if (to.width !== d.width || to.height !== d.height) Object.assign(to, { width: d.width, height: d.height })
  to.getContext('2d')?.putImageData(d, 0, 0)
}
/** When there is nothing else to be done: or, where nobody will say when that is, a moment from now. */
const soon = (fn: () => void) => void (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 250 }) : setTimeout(fn, 24))

function next() {
  busy = false
  const [to, s] = waiting.entries().next().value ?? []
  if (!to || !s) return
  waiting.delete(to)
  // the list has gone on past it
  if (to.isConnected) {
    const had = made.get(s)
    const d = had ?? new ImageData(swatchDots(s), WIDE, HIGH)
    if (had) made.delete(s)
    made.set(s, d)
    if (made.size > KEEP) made.delete(made.keys().next().value!)
    show(to, d)
    if (s.look.kind === 'picture') void photo(s.look.pic, to)
  }
  start()
}
function start() {
  if (busy || !waiting.size) return
  busy = true
  soon(next)
}
/** One that is a photo is that photo, once it has been read. */
async function photo(pic: string, to: HTMLCanvasElement) {
  const src = await getThumb(pic)
  if (!src) return
  const img = new Image()
  img.src = src
  await img.decode().catch(() => undefined)
  if (img.width && to.isConnected) to.getContext('2d')?.drawImage(img, 0, 0, to.width, to.height)
}

/** Put the picture of a finish on a canvas: at once if it has been drawn, or when its turn comes. Gives back what to do when the canvas goes. */
export function swatchOn(to: HTMLCanvasElement, s: Surface): () => void {
  const had = made.get(s)
  if (had && s.look.kind !== 'picture') show(to, had)
  else {
    waiting.set(to, s)
    start()
  }
  return () => void waiting.delete(to)
}
