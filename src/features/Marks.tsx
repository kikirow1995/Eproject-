// A picture with what is meant pointed out on it: a ring, an arrow, a line, or a place with a letter to go by in the words.
// Everything is drawn twice, a light edge under a strong red, so that it shows on a white plan, on a dark one and in 3D alike;
// and it is as thick on the screen however big the picture is.

import { ArrowUpRight, Circle, ImageOff, Map as MapIcon, MapPin, Pencil, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import { marksIn, nextLetter, ringSize } from '../model/explain'
import type { ExplainStep, ID, Mark } from '../model/types'
import { getPicture, getThumb } from '../platform/pictures'
import { useSize } from '../ui/kit'

const RED = '#ff2d2d'
const EDGE = '#ffffff'
/** How thick a line is, and its edge, in dots of the screen; and how big a letter's own disc is. */
const LINE = 3.5
const AROUND = 6.5
const DISC = 12

/** The line of a mark on a picture `w` by `h`; `k` is how many dots of that there are to one on the screen. */
function lineOf(m: Mark, w: number, h: number, k: number): string {
  if (m.t === 'ring') {
    const r = m.r * w
    return `M ${m.x * w - r} ${m.y * h} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`
  }
  if (m.t === 'arrow') {
    const [ax, ay, bx, by] = [m.x * w, m.y * h, m.x2 * w, m.y2 * h]
    const way = Math.atan2(by - ay, bx - ax)
    const head = Math.min(18 * k, Math.hypot(bx - ax, by - ay) * 0.6)
    const barb = (s: number) => `M ${bx} ${by} L ${bx - Math.cos(way + s * 0.5) * head} ${by - Math.sin(way + s * 0.5) * head}`
    return `M ${ax} ${ay} L ${bx} ${by} ${barb(-1)} ${barb(1)}`
  }
  if (m.t === 'line') return m.pts.reduce((d, n, i) => (i % 2 ? `${d} ${n * h}` : `${d}${i ? ' L' : 'M'} ${n * w}`), '')
  return ''
}

function Drawn({ marks, w, h, k, picked }: { marks: readonly Mark[]; w: number; h: number; k: number; picked?: number }) {
  return marks.map((m, i) => {
    if (m.t === 'pin')
      return (
        <g key={i} transform={`translate(${m.x * w} ${m.y * h})`}>
          {picked === i && <circle r={(DISC + 6) * k} fill="none" stroke={EDGE} strokeWidth={2 * k} strokeDasharray={`${4 * k} ${3 * k}`} />}
          <circle r={DISC * k} fill={RED} stroke={EDGE} strokeWidth={2 * k} />
          <text textAnchor="middle" dy="0.36em" fontSize={DISC * 1.25 * k} fontWeight={700} fill="#fff">
            {m.name}
          </text>
        </g>
      )
    const d = lineOf(m, w, h, k)
    return (
      <g key={i} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} stroke={EDGE} strokeWidth={AROUND * k} />
        <path d={d} stroke={RED} strokeWidth={LINE * k} />
        {picked === i && m.t === 'ring' && <circle cx={(m.x + m.r * Math.SQRT1_2) * w} cy={m.y * h + m.r * Math.SQRT1_2 * w} r={7 * k} fill={EDGE} stroke={RED} strokeWidth={2.5 * k} />}
        {picked === i && m.t === 'arrow' && [[m.x, m.y], [m.x2, m.y2]].map(([x, y], n) => <circle key={n} cx={x * w} cy={y * h} r={6 * k} fill={EDGE} stroke={RED} strokeWidth={2.5 * k} />)}
      </g>
    )
  })
}

/** A drawing that is light on dark, the other way about: what was dark is light and the colours stay what they are. One that is light already is left alone. */
function onWhite(g: CanvasRenderingContext2D, w: number, h: number): void {
  const px = g.getImageData(0, 0, w, h)
  const d = px.data
  let light = 0
  let n = 0
  for (let i = 0; i < d.length; i += 4 * 97) {
    light += Math.max(d[i], d[i + 1], d[i + 2]) + Math.min(d[i], d[i + 1], d[i + 2])
    n++
  }
  if (light / n > 255) return
  for (let i = 0; i < d.length; i += 4) {
    const k = 255 - Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])
    d[i] += k
    d[i + 1] += k
    d[i + 2] += k
  }
  g.putImageData(px, 0, 0)
}

/** The same for a picture that comes from the account, with its marks as they were kept there. */
export const withMarks = (data: string, s: { w: number; h: number; marks: readonly unknown[]; view: string }): Promise<string> => flattened(data, { w: s.w, h: s.h, marks: marksIn(s.marks), view: s.view as ExplainStep['view'] })

/** The picture with its marks burnt in, for paper and for sending to somebody as a photo. */
export async function flattened(data: string, s: Pick<ExplainStep, 'w' | 'h' | 'marks' | 'view'>): Promise<string> {
  const img = new Image()
  await new Promise((ok, no) => {
    img.onload = ok
    img.onerror = no
    img.src = data
  })
  const c = document.createElement('canvas')
  const [w, h] = [img.naturalWidth || s.w, img.naturalHeight || s.h]
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0)
  if (s.view === 'plan' || s.view === 'wall') onWhite(g, w, h)
  const k = Math.max(w, h) / 640
  g.lineCap = g.lineJoin = 'round'
  for (const m of s.marks) {
    if (m.t === 'pin') {
      g.beginPath()
      g.arc(m.x * w, m.y * h, DISC * k, 0, Math.PI * 2)
      g.fillStyle = RED
      g.fill()
      g.strokeStyle = EDGE
      g.lineWidth = 2 * k
      g.stroke()
      g.fillStyle = '#fff'
      g.font = `700 ${DISC * 1.25 * k}px sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(m.name, m.x * w, m.y * h + k)
      continue
    }
    const line = new Path2D(lineOf(m, w, h, k))
    for (const [colour, thick] of [[EDGE, AROUND], [RED, LINE]] as const) {
      g.strokeStyle = colour
      g.lineWidth = thick * k
      g.stroke(line)
    }
  }
  const out = c.toDataURL('image/jpeg', 0.86)
  c.width = c.height = 0
  return out
}

/** A picture that is kept on the device, or fetched from the account. Null: it could not be had. */
export function useStepPicture(id: ID | undefined, small = false): string | null | undefined {
  const [got, setGot] = useState<{ id: ID; data: string | null }>()
  useEffect(() => {
    if (!id) return
    let on = true
    void (small ? getThumb(id) : getPicture(id)).catch(() => undefined).then((data) => on && setGot({ id, data: data ?? null }))
    return () => {
      on = false
    }
  }, [id, small])
  return got && got.id === id ? got.data : undefined
}

/** The picture of a step, with its marks. */
export function StepPicture({ s, small, src: given }: { s: Pick<ExplainStep, 'w' | 'h' | 'marks'> & { pic?: ID }; small?: boolean; src?: string }) {
  const [ref, size] = useSize<HTMLDivElement>()
  const got = useStepPicture(given ? undefined : s.pic, small)
  const src = given ?? got
  return (
    <div ref={ref} className={`marked ${small ? 'small' : ''}`} style={{ aspectRatio: `${s.w} / ${s.h}`, ['--r' as string]: s.w / s.h }}>
      {src ? <img src={src} alt="" draggable={false} /> : <span className="marked-none">{s.pic === '' ? <MapIcon size={small ? 18 : 30} /> : src === null && <ImageOff size={small ? 18 : 30} />}</span>}
      {src && size.w > 0 && (
        <svg viewBox={`0 0 ${s.w} ${s.h}`} aria-hidden="true">
          <Drawn marks={s.marks} w={s.w} h={s.h} k={(s.w / size.w) * (small ? 0.55 : 1)} />
        </svg>
      )}
    </div>
  )
}

type Pen = Mark['t']
const PENS: { id: Pen; label: string; icon: ReactNode; tip: string }[] = [
  { id: 'ring', label: 'Ring', icon: <Circle size={16} />, tip: 'Tap something to put a ring round it. Drag its edge to make it bigger' },
  { id: 'arrow', label: 'Arrow', icon: <ArrowUpRight size={17} />, tip: 'Drag from one place to another' },
  { id: 'line', label: 'Draw', icon: <Pencil size={15} />, tip: 'Draw along the way it is to go' },
  { id: 'pin', label: 'Letter', icon: <MapPin size={16} />, tip: 'Tap a place to give it a letter: then you can say “from A to B”' },
]

interface Hold {
  i: number
  how: 'new' | 'move' | 'size' | 'tail' | 'head'
  /** Where the finger went down, and the marks as they were then. */
  x: number
  y: number
  was: Mark
  moved: boolean
}

/** The picture being marked, with the pens to do it with under it. */
export function MarkPad({ src, w, h, marks, onChange }: { src: string; w: number; h: number; marks: Mark[]; onChange: (m: Mark[]) => void }) {
  const [ref, size] = useSize<HTMLDivElement>()
  const [pen, setPen] = useState<Pen>('ring')
  const [picked, setPicked] = useState<number | undefined>(marks.length ? marks.length - 1 : undefined)
  /** As it stands with a finger still on it. */
  const [now, setNow] = useState<Mark[]>()
  const hold = useRef<Hold | null>(null)
  const [past, setPast] = useState<Mark[][]>([])
  /** How the pen in hand is used: until it is, or with nothing marked yet. */
  const [tip, setTip] = useState(!marks.length)
  const k = size.w ? w / size.w : 1
  const shown = now ?? marks

  const at = (e: PE) => {
    const r = ref.current!.getBoundingClientRect()
    const hold = (n: number) => Math.max(0, Math.min(1, n))
    return { x: hold((e.clientX - r.left) / r.width), y: hold((e.clientY - r.top) / r.height) }
  }
  /** How far apart two places are, in dots of the screen. */
  const far = (ax: number, ay: number, bx: number, by: number) => Math.hypot((ax - bx) * size.w, (ay - by) * size.h)
  const say = (next: Mark[]) => {
    setPast((p) => [...p.slice(-40), marks])
    onChange(next)
  }

  /** What there is to take hold of there, with the pen that is in hand. The one on top first. */
  const held = (x: number, y: number): Pick<Hold, 'i' | 'how'> | undefined => {
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i]
      if (m.t !== pen) continue
      if (m.t === 'ring') {
        const [d, r] = [far(x, y, m.x, m.y), m.r * size.w]
        if (Math.abs(d - r) < 14 && d > r * 0.6) return { i, how: 'size' }
        if (d < r) return { i, how: 'move' }
      } else if (m.t === 'arrow') {
        if (far(x, y, m.x2, m.y2) < 20) return { i, how: 'head' }
        if (far(x, y, m.x, m.y) < 20) return { i, how: 'tail' }
      } else if (m.t === 'pin' && far(x, y, m.x, m.y) < DISC + 8) return { i, how: 'move' }
    }
    return undefined
  }

  const down = (e: PE) => {
    if (!size.w || (e.button !== 0 && e.pointerType === 'mouse')) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setTip(false)
    const { x, y } = at(e)
    const it = held(x, y)
    if (it) {
      hold.current = { ...it, x, y, was: marks[it.i], moved: false }
      return setPicked(it.i)
    }
    const made: Mark = pen === 'ring' ? { t: 'ring', x, y, r: ringSize(w, h) } : pen === 'arrow' ? { t: 'arrow', x, y, x2: x, y2: y } : pen === 'line' ? { t: 'line', pts: [x, y] } : { t: 'pin', x, y, name: nextLetter(marks) }
    hold.current = { i: marks.length, how: 'new', x, y, was: made, moved: false }
    setPicked(marks.length)
    if (pen === 'ring' || pen === 'pin') setNow([...marks, made])
  }
  const move = (e: PE) => {
    const g = hold.current
    if (!g) return
    const { x, y } = at(e)
    if (!g.moved && far(x, y, g.x, g.y) < 5) return
    g.moved = true
    setNow((cur) => {
      const all = [...(cur ?? marks)]
      const m = all[g.i] ?? g.was
      const [dx, dy] = [x - g.x, y - g.y]
      if (m.t === 'line') all[g.i] = m.pts.length < 1200 ? { t: 'line', pts: [...m.pts, x, y] } : m
      else if (m.t === 'arrow' && g.was.t === 'arrow') all[g.i] = g.how === 'tail' ? { ...m, x, y } : { ...m, x2: x, y2: y }
      else if (m.t === 'ring' && g.was.t === 'ring') all[g.i] = g.how === 'move' ? { ...m, x: g.was.x + dx, y: g.was.y + dy } : { ...m, r: Math.max(8 / size.w, far(x, y, m.x, m.y) / size.w) }
      else if (m.t === 'pin') all[g.i] = { ...m, x, y }
      return all
    })
  }
  const up = (e: PE, keep: boolean) => {
    const g = hold.current
    hold.current = null
    const next = now
    setNow(undefined)
    if (!g || !next || !keep) return void (g?.how === 'new' && !next && setPicked(undefined))
    const m = next[g.i]
    // a tap with a pen that is dragged is not a mark
    const { x, y } = at(e)
    if (g.how === 'new' && ((m.t === 'arrow' && far(x, y, m.x, m.y) < 14) || (m.t === 'line' && m.pts.length < 6))) return setPicked(undefined)
    if (g.how === 'new' || g.moved) say(next)
  }

  return (
    <div className="mark-pad">
      <div
        ref={ref}
        className="marked pad"
        style={{ aspectRatio: `${w} / ${h}`, ['--r' as string]: w / h }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => up(e, true)}
        onPointerCancel={(e) => up(e, false)}
      >
        <img src={src} alt="What the step is about" draggable={false} />
        {size.w > 0 && (
          <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
            <Drawn marks={shown} w={w} h={h} k={k} picked={picked} />
          </svg>
        )}
        {tip && <span className="pen-tip">{PENS.find((x) => x.id === pen)!.tip}</span>}
        {/* over a corner of the picture, and only while there is something for them to do */}
        <div className="pen-more" onPointerDown={(e) => e.stopPropagation()}>
          {past.length > 0 && (
            <button
              type="button"
              className="icon-btn sm"
              onClick={() => {
                onChange(past[past.length - 1])
                setPast(past.slice(0, -1))
                setPicked(undefined)
              }}
              title="Undo"
              aria-label="Undo"
            >
              <Undo2 size={16} />
            </button>
          )}
          {picked !== undefined && marks[picked] && (
            <button
              type="button"
              className="icon-btn sm"
              onClick={() => {
                say(marks.filter((_, i) => i !== picked))
                setPicked(undefined)
              }}
              title="Take this one off"
              aria-label="Take this one off"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
      <div className="pen-row" role="group" aria-label="Point it out">
        {PENS.map((x) => (
          <button key={x.id} type="button" className={`btn sm ${pen === x.id ? 'on' : ''}`} aria-pressed={pen === x.id} title={x.tip} onClick={() => (setPen(x.id), setPicked(undefined), setTip(true))}>
            {x.icon} {x.label}
          </button>
        ))}
      </div>
    </div>
  )
}
