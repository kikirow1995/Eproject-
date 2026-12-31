// What something in the library looks like: small, on a shelf, and big, on its own page. A thing is turned with a finger. A finish is as it
// is laid. And a door, a window or a room is drawn as it will be, with a photograph of it in a building of its own where there is one.

import { Rotate3d } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { colour } from '../../model/fields'
import type { LibThing, PartSpec } from '../../model/library'
import { bake, picture, type V3 } from '../../model/look3'
import type { Model } from '../../model/putting'
import type { Part } from '../../model/putup'
import { surfaceFrom, tileOf, type Surface } from '../../model/surfaces'
import { getPicture } from '../../platform/pictures'
import { sampleWidth, surfacePart } from '../../three/drawSurface'
import { Swatch } from '../FinishRow'
import { PartPicture } from '../Parts'
import { ThingPicture } from '../ThingBits'
import '../finishes.css'

// ───────────────────────── A piece of a building ─────────────────────────

/** A length of wall made of glass: what is under the glass, and the uprights in it. */
function GlassWall({ spec, size: [w, h] }: { spec: Extract<PartSpec, { of: 'wall' }>; size: [number, number] }) {
  const { tall = 2.4, dwarf = 0, pane = 0.9 } = spec
  const long = Math.max(tall * 1.5, pane * 2)
  const n = Math.max(1, Math.round(long / pane))
  const k = Math.min(w / long, h / tall) * 0.94
  const tone = colour(spec.colour) ?? '#f3f3f0'
  return (
    <svg width={w} height={h} viewBox={`${(long - w / k) / 2} ${(tall - h / k) / 2} ${w / k} ${h / k}`} aria-hidden="true" className="lib-glass">
      <rect className="glass" width={long} height={tall - dwarf} />
      {dwarf > 0 && <rect className="low" y={tall - dwarf} width={long} height={dwarf} />}
      {Array.from({ length: n + 1 }, (_, i) => (
        <rect key={i} x={(i * (long - 0.06)) / n} width={0.06} height={tall - dwarf} style={{ fill: tone }} />
      ))}
      <rect width={long} height={0.06} style={{ fill: tone }} />
      <rect y={tall - dwarf - 0.06} width={long} height={0.06} style={{ fill: tone }} />
    </svg>
  )
}

/** A piece of a building, as it is beside the tools. A length of glass wall is not there. */
export function PartPic({ t, size }: { t: Part; size: [number, number] }) {
  return t.spec.of === 'wall' ? <GlassWall spec={t.spec} size={size} /> : <PartPicture of={t} size={size} />
}

// ───────────────────────── Small ─────────────────────────

const isModel = (t: LibThing): t is Model => t.spec.t === 'model'
/** One of them as it is on a shelf, so many dots high. */
export function Small({ t, size }: { t: LibThing; size: number }) {
  if (isModel(t)) return <ThingPicture t={t} size={size} />
  if (t.spec.t === 'texture')
    return (
      <span className="lib-swatch" style={{ height: size }}>
        <Swatch s={surfaceFrom(t)} />
      </span>
    )
  return <PartPic t={t as Part} size={[Math.round(size * 1.15), size]} />
}

// ───────────────────────── Big ─────────────────────────

/** How big the box that something is drawn in is, dots. */
function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [box, setBox] = useState<[w: number, h: number]>()
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const tell = () => setBox(([w, h] = [0, 0]) => (el.clientWidth === w && el.clientHeight === h ? [w, h] : [el.clientWidth, el.clientHeight]))
    tell()
    const ro = new ResizeObserver(tell)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, box] as const
}

/** Where it is looked at from: so far round it, from its front, and so far up. */
interface From {
  round: number
  up: number
}
const START: From = { round: 0.64, up: 0.46 }
const VIEWS: { label: string; at: From }[] = [
  { label: 'Front', at: { round: 0, up: 0 } },
  { label: 'Side', at: { round: Math.PI / 2, up: 0 } },
  { label: 'Back', at: { round: Math.PI, up: 0 } },
  { label: 'Above', at: { round: 0, up: Math.PI / 2 } },
]
const eyeOf = ({ round, up }: From): V3 => [Math.sin(round) * Math.cos(up), Math.sin(up), Math.cos(round) * Math.cos(up)]
const LOW = -0.6
/** The most dots that it is drawn in each way: while it is being turned, when it has to keep up with a finger, and once it has come to rest. */
const QUICK = 300
const FINE = 1000

/** A thing from all sides: turned with a finger, a mouse or the arrow keys. */
export function Turning({ t, tints }: { t: Model; tints?: readonly string[] }) {
  const [ref, box] = useBox<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [from, setFrom] = useState(START)
  const [held, setHeld] = useState(false)
  const grab = useRef<{ x: number; y: number; at: From }>(undefined)
  const forms = useMemo(() => bake(t.spec, tints ?? []), [t.spec, tints])
  // it is drawn before the next picture of the screen, and no more than once for each
  useLayoutEffect(() => {
    const el = canvas.current
    if (!el || !box) return
    const draw = () => {
      const k = Math.min(window.devicePixelRatio || 1, 2, (held ? QUICK : FINE) / Math.max(...box))
      const [w, h] = box.map((n) => Math.max(1, Math.round(n * k)))
      const d = new ImageData(w, h)
      d.data.set(picture(forms, w, h, eyeOf(from)))
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h })
      el.getContext('2d')?.putImageData(d, 0, 0)
    }
    // the first is there with the rest of the page
    if (!held && el.dataset.drawn !== 'yes') {
      el.dataset.drawn = 'yes'
      return draw()
    }
    const turn = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(turn)
  }, [forms, box, from, held])
  const by = (round: number, up: number, at = from) => setFrom({ round: at.round + round, up: Math.max(LOW, Math.min(Math.PI / 2, at.up + up)) })
  const down = (e: PointerEvent) => {
    if (e.button) return
    e.currentTarget.setPointerCapture(e.pointerId)
    grab.current = { x: e.clientX, y: e.clientY, at: from }
    setHeld(true)
  }
  const move = (e: PointerEvent) => {
    const g = grab.current
    if (g) by((g.x - e.clientX) * 0.011, (e.clientY - g.y) * 0.009, g.at)
  }
  const up = () => {
    grab.current = undefined
    setHeld(false)
  }
  const key = (e: KeyboardEvent) => {
    const [round, tip] = { ArrowLeft: [0.26, 0], ArrowRight: [-0.26, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }[e.key] ?? []
    if (round === undefined || tip === undefined) return
    e.preventDefault()
    by(round, tip)
  }
  return (
    <>
      <div ref={ref} className="lib-big turning" role="img" aria-label={`${t.name}. The arrow keys turn it.`} tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} data-tour="thing-turn">
        <canvas ref={canvas} aria-hidden="true" />
        <Rotate3d size={18} className="lib-turn" />
      </div>
      <div className="lib-views">
        {VIEWS.map((v) => (
          <button key={v.label} type="button" className="btn sm" onClick={() => setFrom(v.at)}>
            {v.label}
          </button>
        ))}
      </div>
    </>
  )
}

/** A good piece of a finish, laid. */
export function LaidOut({ s }: { s: Surface }) {
  const [ref, box] = useBox<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [w, h] = box ?? []
  const pic = s.look.kind === 'picture' ? s.look.pic : undefined
  const photo = usePhoto(pic)
  // it is a hundred thousand sums or more: whatever else there is to be done is done first, and what was there stays till it comes
  useEffect(() => {
    if (!w || !h || pic) return
    const draw = () => {
      const el = canvas.current
      if (!el) return
      const k = Math.min(window.devicePixelRatio || 1, 2, 720 / w)
      const [W, H] = [Math.round(w * k), Math.round(h * k)]
      // a few of what it is made of, and no more of it than there is before it comes round again
      const wide = Math.min(Math.max(sampleWidth(s.look) * 1.7, 0.4), Math.max(tileOf(s.look)[0], sampleWidth(s.look)))
      const d = new ImageData(surfacePart(s, wide, W, H).data(), W, H)
      if (el.width !== W || el.height !== H) Object.assign(el, { width: W, height: H })
      el.getContext('2d')?.putImageData(d, 0, 0)
    }
    const soon = setTimeout(draw, 16)
    return () => clearTimeout(soon)
  }, [s, w, h, pic])
  return (
    <div ref={ref} className="lib-big laid" style={{ background: s.base }} role="img" aria-label={s.name}>
      {pic ? photo && <img src={photo} alt="" /> : s.look.kind !== 'plain' && <canvas ref={canvas} aria-hidden="true" />}
    </div>
  )
}
/** The picture that a finish is made of. */
function usePhoto(id: string | undefined): string | undefined {
  const [got, setGot] = useState<{ id: string; src?: string }>()
  useEffect(() => {
    let on = true
    if (id) void getPicture(id).then((src) => on && setGot({ id, src }))
    return () => void (on = false)
  }, [id])
  return got?.id === id ? got?.src : undefined
}

/** A piece of a building: drawn, and photographed in a building of its own as soon as that has been put up. `quick`: it is being changed, and only drawn. */
export function Built({ t, quick }: { t: LibThing & { spec: PartSpec }; quick?: boolean }) {
  const [ref, box] = useBox<HTMLDivElement>()
  const [got, setGot] = useState<{ of: LibThing; src?: string }>()
  useEffect(() => {
    if (quick) return
    let on = true
    void import('../../ai/shots')
      .then(({ shotOf }) => shotOf(t))
      .then(
        (x) => on && setGot({ of: t, src: x?.pic.data }),
        () => undefined,
      )
    return () => void (on = false)
  }, [t, quick])
  const src = !quick && got?.of === t ? got.src : undefined
  return (
    <div ref={ref} className={`lib-big ${src ? 'photo' : ''}`} role="img" aria-label={t.name}>
      {src ? <img src={src} alt="" /> : box && <PartPic t={t} size={[Math.round(box[0] * 0.8), Math.round(box[1] * 0.86)]} />}
    </div>
  )
}

/** Any of them, as big as there is room for. */
export function Big({ t, tints, quick }: { t: LibThing; tints?: readonly string[]; quick?: boolean }) {
  if (isModel(t)) return <Turning t={t} tints={tints} />
  const s = surfaceFrom(t)
  return s ? <LaidOut s={s} /> : <Built t={t as LibThing & { spec: PartSpec }} quick={quick} />
}
