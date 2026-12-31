// A picture of a job that is not the one on the screen: a second 3D view, off the edge of the page, put up, photographed and thrown away. It has
// the rings and the names on it that the view itself has when it is being looked at.

import type { Project } from '../model/types'
import { aimOf, ringsOn, type Aim, type Eye, type Ring } from './aim'
import { Viewer, type ViewOpts } from './viewer'
import type { Look, Which } from '../model/lessons'

/** Where places are on a view as it stands now. */
export function eyeOf(vw: Viewer): Eye {
  const ink = vw.pen(() => 0)
  return { at: (q) => ink.at({ x: q.x, y: q.z }, q.y), metre: (q) => vw.scale({ x: q.x, y: q.z }, q.y) }
}
/** All that a view has to be told, for what is asked of it. Nothing on it is picked, and it goes nowhere of its own accord. */
export const optsOf = ({ mode, o }: Aim, theme: ViewOpts['theme']): ViewOpts => ({ hidden: {}, selection: null, ghost: false, theme, hold: true, mode, ...o })

/** Go to where it is to be seen from. `secs`: how long that takes, for the eye to follow. None: there and then. */
export function goTo(vw: Viewer, aim: Aim, secs = 0) {
  if (aim.from && aim.to) vw.shot(aim.from, aim.to, secs || undefined)
  else if (aim.at) vw.teleport(aim.at)
  if (!secs) vw.beThere()
}

export interface Snap {
  look: Look
  on?: Which[]
}
/** Several of one job, one after another: the building is put up once. Undefined for one that there is no 3D to be had for. */
export async function stillsOf(p: Project, snaps: Snap[], w = 640, h = 400): Promise<(HTMLCanvasElement | undefined)[]> {
  const el = document.createElement('div')
  // it has to be on the page to have a size
  el.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${h}px`
  document.body.append(el)
  let vw: Viewer | undefined
  try {
    vw = new Viewer()
    vw.show(el, { onPick() {}, onPose() {}, onLevel() {} })
    const out: (HTMLCanvasElement | undefined)[] = []
    for (const { look, on } of snaps) {
      const aim = aimOf(p, look, on, w / h)
      if (!aim) {
        out.push(undefined)
        continue
      }
      vw.update(p, optsOf(aim, 'light'))
      goTo(vw, aim)
      const blob = await vw.picture()
      out.push(blob ? await marked(blob, w, h, ringsOn(p, eyeOf(vw), aim.rings)) : undefined)
    }
    return out
  } catch {
    // no 3D to be had here: it is gone by in words
    return snaps.map(() => undefined)
  } finally {
    vw?.dispose()
    el.remove()
  }
}

async function marked(blob: Blob, w: number, h: number, rings: Ring[]): Promise<HTMLCanvasElement> {
  const im = await createImageBitmap(blob)
  const c = document.createElement('canvas')
  ;[c.width, c.height] = [w, h]
  const x = c.getContext('2d')!
  x.drawImage(im, 0, 0, w, h)
  im.close()
  for (const r of rings) {
    x.beginPath()
    if ('poly' in r) {
      r.poly.forEach((q, i) => (i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y)))
      x.closePath()
      x.fillStyle = 'rgba(255,178,36,.22)'
      x.fill()
    } else x.arc(r.x, r.y, r.r, 0, Math.PI * 2)
    for (const [ink, wide] of [['rgba(20,12,0,.55)', 7], ['#ffb224', 3.6]] as const) {
      x.strokeStyle = ink
      x.lineWidth = wide
      x.stroke()
    }
  }
  return c
}

