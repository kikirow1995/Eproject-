// Pictures put side by side on a sheet, with what each is of written over it: for the AI to look at several at once, where each by
// itself would be paid for as if it were as large.

import type { Picture } from '../platform/pictures'

/** What has been drawn, how large that came out, and what it was drawn on. */
export interface Drawn {
  of: CanvasImageSource
  w: number
  h: number
  back?: string
}
/** One picture on a sheet of them, with what is written over it. */
export interface Frame {
  says: string
  pic?: Drawn
}
/** Several to a sheet, and one by itself, in the shape that a phone has room for over the words. */
export const SMALL = { w: 520, h: 325 }
export const LARGE = { w: 960, h: 600 }
const [COLS, ROWS, GAP, HEAD] = [3, 3, 10, 26]
const FONT = 'ui-sans-serif, system-ui, sans-serif'

export const loaded = (src: string) =>
  new Promise<HTMLImageElement>((done, not) => {
    const im = new Image()
    im.onload = () => done(im)
    im.onerror = () => not(new Error('That could not be drawn'))
    im.src = src
  })
export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  ;[c.width, c.height] = [Math.round(w), Math.round(h)]
  return [c, c.getContext('2d')!]
}
export const jpeg = (c: HTMLCanvasElement): Picture => {
  const pic = { data: c.toDataURL('image/jpeg', 0.84), w: c.width, h: c.height }
  // phones are slow to give the memory of a canvas back unless it is emptied
  c.width = c.height = 0
  return pic
}
/** As large as it can be in a space, in the middle of it. */
export function put(x: CanvasRenderingContext2D, { of, w, h }: Drawn, at: { x: number; y: number; w: number; h: number }) {
  const k = Math.min(at.w / w, at.h / h)
  x.imageSmoothingQuality = 'high'
  x.drawImage(of, at.x + (at.w - w * k) / 2, at.y + (at.h - h * k) / 2, w * k, h * k)
}
function sheet(frames: readonly Frame[]): Picture {
  const [cols, rows] = [Math.min(COLS, frames.length), Math.ceil(frames.length / COLS)]
  const [c, x] = canvas(cols * (SMALL.w + GAP) + GAP, rows * (SMALL.h + HEAD + GAP) + GAP)
  x.fillStyle = '#e9ecf0'
  x.fillRect(0, 0, c.width, c.height)
  frames.forEach(({ says, pic }, i) => {
    const at = { x: GAP + (i % COLS) * (SMALL.w + GAP), y: GAP + Math.floor(i / COLS) * (SMALL.h + HEAD + GAP) + HEAD, ...SMALL }
    x.fillStyle = '#10151c'
    x.font = `600 17px ${FONT}`
    x.fillText(says, at.x + 2, at.y - 8, at.w - 4)
    x.fillStyle = pic?.back ?? '#fff'
    x.fillRect(at.x, at.y, at.w, at.h)
    if (pic) return put(x, pic, at)
    x.fillStyle = '#5b6675'
    x.fillText('This could not be drawn here.', at.x + 20, at.y + 40)
  })
  return jpeg(c)
}
/** All of them, on as few sheets as they go on. */
export const sheetsOf = (frames: readonly Frame[]): Picture[] => Array.from({ length: Math.ceil(frames.length / (COLS * ROWS)) }, (_, i) => sheet(frames.slice(i * COLS * ROWS, (i + 1) * COLS * ROWS)))
/** How many go on so many sheets. */
export const onSheets = (n: number): number => n * COLS * ROWS
