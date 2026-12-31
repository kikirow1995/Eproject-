// The 3D of a lesson: the build as a slide has it, seen from where the slide says, with what it is about ringed. There is one view for a whole
// lesson, which goes from slide to slide, so that whoever is learning keeps their bearings. It can be turned about, and nothing on it is picked.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Look, Which } from '../model/lessons'
import type { Project } from '../model/types'
import { targetName } from '../three/where'
import { aimOf, ringsOn, type Aim } from '../three/aim'
import { eyeOf, goTo, optsOf } from '../three/still'
import { Viewer } from '../three/viewer'

/** How long it takes to get from one place to the next from outside, seconds. On foot it is by how far it is. */
const FLIGHT = 0.9
/** A view that the device takes away is put up again as many times as this. After that it is asked for. */
const AGAIN = 3
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export default function Stage({ p, look, on, theme, away, label }: { p: Project; look: Look; on?: Which[]; theme: 'dark' | 'light'; away?: boolean; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const old = useRef<HTMLCanvasElement>(null)
  const marks = useRef<SVGSVGElement>(null)
  const vw = useRef<Viewer | undefined>(undefined)
  const was = useRef<Aim | undefined>(undefined)
  const [none, setNone] = useState(false)
  const [lost, setLost] = useState(0)
  const [wide, setWide] = useState(0)

  useLayoutEffect(() => {
    const el = box.current!
    const see = () => el.clientHeight > 40 && setWide(Math.round((el.clientWidth / el.clientHeight) * 50) / 50)
    see()
    const ro = new ResizeObserver(see)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const aim = useMemo(() => (wide ? aimOf(p, look, on, wide) : undefined), [p, look, on, wide])

  // put up once there is something to be seen in it, and taken off the page while a slide has no need of it
  useEffect(() => {
    if (away || none || !box.current) return
    // a phone takes the 3D away from what has been out of sight for a while, and there is nothing to be seen in that one again
    if (vw.current?.lost) {
      vw.current.dispose()
      vw.current = was.current = undefined
    }
    try {
      vw.current ??= new Viewer()
    } catch {
      return setNone(true)
    }
    vw.current.show(box.current, { onPick() {}, onPose() {}, onLevel() {}, onLost: () => (lost < AGAIN ? setLost(lost + 1) : setNone(true)) })
    return () => vw.current?.rest()
  }, [away, none, lost])
  useEffect(
    () => () => {
      vw.current?.dispose()
      vw.current = undefined
    },
    [],
  )

  useEffect(() => {
    const v = vw.current
    if (!v || !aim || away) return
    const last = was.current
    was.current = aim
    // from outside to inside, or from one floor to another, there is no way through: the one fades into the other
    const cut = !last || last.mode !== aim.mode || last.o.levelId !== aim.o.levelId || last.o.layers.roof !== aim.o.layers.roof
    if (cut && last && !still()) fade(v, box.current!, old.current!)
    v.update(p, optsOf(aim, theme))
    goTo(v, aim, cut || still() ? 0 : FLIGHT)
    const draw = () => put(marks.current, p, v, aim)
    // nothing is taken hold of: a finger only ever moves the view, and a tap on it does nothing
    v.hands = { down: () => false, move() {}, up() {}, drop() {}, hover() {}, tap: () => true, drawn: draw }
    draw()
  }, [p, aim, theme, away, none, lost])

  return (
    <div className={`lesson-stage${away ? ' away' : ''}`} role="img" aria-label={label}>
      <div className="stage-3d" ref={box} />
      <canvas className="stage-old" ref={old} />
      {!none && aim && (
        <svg className="stage-marks" ref={marks} aria-hidden="true" key={look.view + JSON.stringify(on ?? []) + JSON.stringify(look)}>
          {aim.rings.map((t, i) => (
            <g key={i} className="ring">
              {t.t === 'room' ? <path /> : [<circle key="a" className="under" />, <circle key="b" />]}
              {t.t !== 'room' && aim.rings.length < 4 && <text>{targetName(p, t)}</text>}
            </g>
          ))}
          {aim.names.map((n, i) => (
            <text key={i} className="room">
              {n.text}
            </text>
          ))}
        </svg>
      )}
      {none && (
        <div className="stage-none">
          <p>There is no 3D to be had on this device just now. The words say what to do without it.</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setLost(0)
              setNone(false)
            }}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  )
}

/** What it looked like a moment ago, over the top of what it looks like now, and gone in no time. */
function fade(v: Viewer, el: HTMLElement, c: HTMLCanvasElement) {
  const from = el.querySelector('canvas')
  const x = c.getContext('2d')
  if (!from || !x) return
  // what is on a 3D canvas can only be copied in the same breath as it is drawn
  void v.picture()
  ;[c.width, c.height] = [from.width, from.height]
  x.drawImage(from, 0, 0)
  c.getAnimations().forEach((a) => a.cancel())
  c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' })
}

/** Every ring and name to where its place is seen now. This is done at every picture that is drawn, so it is done by hand. */
function put(svg: SVGSVGElement | null, p: Project, v: Viewer, aim: Aim) {
  if (!svg) return
  const eye = eyeOf(v)
  const [w, h] = [svg.clientWidth, svg.clientHeight]
  const rings = svg.querySelectorAll<SVGGElement>('.ring')
  aim.rings.forEach((t, i) => {
    const g = rings[i]
    const [r] = ringsOn(p, eye, [t])
    if (!g) return
    g.style.display = r ? '' : 'none'
    if (!r) return
    if ('poly' in r) return g.firstElementChild!.setAttribute('d', `M ${r.poly.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' L ')} Z`)
    for (const c of g.querySelectorAll('circle')) {
      c.setAttribute('cx', r.x.toFixed(1))
      c.setAttribute('cy', r.y.toFixed(1))
      c.setAttribute('r', r.r.toFixed(1))
    }
    const text = g.querySelector('text')
    if (!text) return
    // under it, or over it where there is no room, and never off the side
    const half = (text.textContent?.length ?? 0) * 3.5
    text.setAttribute('x', Math.max(half + 4, Math.min(w - half - 4, r.x)).toFixed(1))
    text.setAttribute('y', (r.y + r.r + 16 < h - 4 ? r.y + r.r + 15 : r.y - r.r - 7).toFixed(1))
  })
  svg.querySelectorAll<SVGTextElement>('.room').forEach((el, i) => {
    const n = aim.names[i]
    const at = eye.at(n.at)
    // a name goes in its own room, or it is not there
    const size = at ? Math.min(12.5, (eye.metre(n.at) * n.wide * 0.94) / (n.text.length * 0.56)) : 0
    el.style.display = at && size > 7.4 ? '' : 'none'
    if (!at || size <= 7.4) return
    el.setAttribute('x', at.x.toFixed(1))
    el.setAttribute('y', at.y.toFixed(1))
    el.style.fontSize = `${size.toFixed(1)}px`
  })
}
