// Pictures of a lesson for the AI, so that it sees what it has written as whoever is learning will: the view of the build on each slide, and the
// drawing of what is in the hands. All of it is made off the edge of the page, and what somebody has open on the screen is never turned for it.

import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import Flat, { type FlatLook, pageOf } from '../learn/Flat'
import '../learn/learn.css'
import Show from '../learn/Show'
import { filled, isSolid, type Slide, sumsFor } from '../model/lessons'
import type { Project } from '../model/types'
import type { Picture } from '../platform/pictures'
import { snapPlan } from '../plan/snap'
import { stillsOf } from '../three/still'
import type { Draw } from './lessons'

/** What has been drawn, how large that came out, and what it was drawn on. */
interface Drawn {
  of: CanvasImageSource
  w: number
  h: number
  back?: string
}
/** One picture on a sheet of them, with what is written over it. */
interface Frame {
  says: string
  pic?: Drawn
}
/** Several to a sheet, and one by itself, in the shape that a phone has room for over the words. */
const SMALL = { w: 520, h: 325 }
const LARGE = { w: 960, h: 600 }
const [COLS, ROWS, GAP, HEAD] = [3, 3, 10, 26]
const FONT = 'ui-sans-serif, system-ui, sans-serif'

const loaded = (src: string) =>
  new Promise<HTMLImageElement>((done, not) => {
    const im = new Image()
    im.onload = () => done(im)
    im.onerror = () => not(new Error('That could not be drawn'))
    im.src = src
  })
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  ;[c.width, c.height] = [Math.round(w), Math.round(h)]
  return [c, c.getContext('2d')!]
}

/** Something that the page draws in lines and letters, put on it out of sight for as long as it takes to copy. */
async function drawnBy(what: ReactNode, back: string): Promise<Drawn | undefined> {
  const el = document.createElement('div')
  // inside of what a lesson has round it, for the colours and the letters to be those that it has there
  el.className = 'lesson-flat'
  el.style.cssText = `position:fixed;inset:auto;left:-9999px;top:0;width:360px;height:200px;padding:0;animation:none;background:var(${back})`
  document.body.append(el)
  const root = createRoot(el)
  try {
    flushSync(() => root.render(what))
    // a page of a certificate is a moment behind the rest, though it has been made by now
    for (let i = 0; i < 80 && !el.querySelector('svg.show'); i++) await new Promise((done) => setTimeout(done, 25))
    const svg = el.querySelector<SVGSVGElement>('svg.show')
    if (!svg) return undefined
    const box = svg.viewBox.baseVal
    if (svg.classList.contains('paper')) return await paper(svg, box)
    // as large as it says that it is, which is what the copy is measured by
    svg.style.width = `${box.width}px`
    svg.style.height = `${box.height}px`
    const blob = snapPlan(svg)
    if (!blob) return undefined
    const url = URL.createObjectURL(await withRoom(blob, box.width, box.height))
    try {
      const im = await loaded(url)
      return { of: im, w: im.naturalWidth, h: im.naturalHeight, back: getComputedStyle(el).backgroundColor }
    } finally {
      URL.revokeObjectURL(url)
    }
  } finally {
    root.unmount()
    el.remove()
  }
}
/** A lead or a word may go over the edge of a drawing, into the room that a lesson has round it. A copy is only of what is inside of the edge, so it is given that room too. */
async function withRoom(blob: Blob, w: number, h: number): Promise<Blob> {
  const svg = new DOMParser().parseFromString(await blob.text(), 'image/svg+xml').documentElement
  const room = w * 0.03
  for (const [k, was] of [['width', w], ['height', h]] as const) svg.setAttribute(k, String(Math.round((Number(svg.getAttribute(k)) * (was + 2 * room)) / was)))
  svg.setAttribute('viewBox', `${-room} ${-room} ${w + 2 * room} ${h + 2 * room}`)
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: blob.type })
}
/** A piece of a page. It is a picture already, and some devices leave out a picture that is inside of another, so it is put down by itself with its rings. */
async function paper(svg: SVGSVGElement, box: { x: number; y: number; width: number; height: number }): Promise<Drawn | undefined> {
  const page = svg.querySelector('image')
  if (!page) return undefined
  const k = LARGE.w / box.width
  const [c, x] = canvas(box.width * k, box.height * k)
  x.fillStyle = '#fff'
  x.fillRect(0, 0, c.width, c.height)
  const all = (e: SVGImageElement | SVGRectElement) => [(e.x.baseVal.value - box.x) * k, (e.y.baseVal.value - box.y) * k, e.width.baseVal.value * k, e.height.baseVal.value * k] as const
  x.drawImage(await loaded(page.href.baseVal), ...all(page))
  for (const r of svg.querySelectorAll('rect')) {
    x.fillStyle = r.getAttribute('fill') ?? 'transparent'
    x.strokeStyle = r.getAttribute('stroke') ?? 'transparent'
    x.lineWidth = 1.8 * k
    x.fillRect(...all(r))
    x.strokeRect(...all(r))
  }
  return { of: c, w: c.width, h: c.height }
}

/** What there is on each of these to look at, in the order that they were given. */
async function seen(p: Project, slides: Slide[], { w, h }: { w: number; h: number }): Promise<{ view?: Drawn; hands?: Drawn }[]> {
  const solid = slides.filter((s) => isSolid(s.look))
  // the building is put up once for all of them
  const stills = solid.length ? await stillsOf(p, solid.map((s) => ({ look: s.look!, on: s.on })), w, h) : []
  const out: { view?: Drawn; hands?: Drawn }[] = []
  for (const s of slides) {
    const at = solid.indexOf(s)
    const still = at >= 0 ? stills[at] : undefined
    if (s.look?.view === 'certificate') await pageOf(p, s.look)
    out.push({
      ...(still ? { view: { of: still, w: still.width, h: still.height } } : {}),
      ...(s.look && at < 0 ? { view: await drawnBy(<Flat p={p} look={s.look as FlatLook} on={s.on ?? []} wide={w / h} />, '--plan-bg').catch(() => undefined) } : {}),
      ...(s.show ? { hands: await drawnBy(<Show show={s.show} sums={sumsFor(p, s.show)} still />, '--panel').catch(() => undefined) } : {}),
    })
  }
  return out
}

const jpeg = (c: HTMLCanvasElement): Picture => {
  const pic = { data: c.toDataURL('image/jpeg', 0.84), w: c.width, h: c.height }
  // phones are slow to give the memory of a canvas back unless it is emptied
  c.width = c.height = 0
  return pic
}
/** As large as it can be in a space, in the middle of it. */
function put(x: CanvasRenderingContext2D, { of, w, h }: Drawn, at: { x: number; y: number; w: number; h: number }) {
  const k = Math.min(at.w / w, at.h / h)
  x.imageSmoothingQuality = 'high'
  x.drawImage(of, at.x + (at.w - w * k) / 2, at.y + (at.h - h * k) / 2, w * k, h * k)
}
function sheet(frames: Frame[]): Picture {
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

export const draw: Draw = async (l, p, slides) => {
  const which = slides.map((n) => filled(p, l.slides[n - 1]))
  const alone = slides.length === 1
  const got = await seen(p, which, alone ? LARGE : SMALL)
  // where there is nothing to be drawn with, it is gone by in words
  if (!got.some((x) => x.view ?? x.hands)) return []
  if (alone)
    return [got[0].view, got[0].hands].flatMap((d) => {
      if (!d) return []
      const [c, x] = canvas(LARGE.w, (LARGE.w * d.h) / d.w)
      // the height is a whole number, so it may be a hair narrower than what it is put on, and the edges of that would come out black
      x.fillStyle = d.back ?? '#fff'
      x.fillRect(0, 0, c.width, c.height)
      put(x, d, { x: 0, y: 0, w: c.width, h: c.height })
      return [jpeg(c)]
    })
  const frames = got.flatMap((x, i): Frame[] => {
    const s = which[i]
    const says = `${slides[i]}. ${s.title}`
    return [...(s.look ? [{ says: s.show ? `${says} (the view)` : says, pic: x.view }] : []), ...(s.show ? [{ says: s.look ? `${says} (the drawing)` : says, pic: x.hands }] : [])]
  })
  return Array.from({ length: Math.ceil(frames.length / (COLS * ROWS)) }, (_, i) => sheet(frames.slice(i * COLS * ROWS, (i + 1) * COLS * ROWS)))
}
