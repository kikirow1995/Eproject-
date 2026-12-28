// Drawing a floor by hand on squared paper: drag out each room and name it, tap a wall for a door or a window, and that is a plan
// good enough to build from. One sheet of paper is one floor.

import { DoorOpen, Eraser, Maximize, Minus, Pen, Plus, RotateCw, Square, SquareStack, Trash2, Type, Undo2 } from 'lucide-react'
import { type PointerEvent as PE, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Modal, Select, Toggle, useSize } from '../ui/kit'
import { addSketch } from './attach'
import { FLOORS, namesFor } from './names'
import { extent, hitAt, nameAt, newSketch, nextId, rooms, type Sketch, type Sketched, snap, turned, wallNear } from './sketch'
import { type Att, useAi } from './state'

type Tool = 'room' | 'door' | 'window' | 'stairs' | 'pen' | 'words' | 'rub'
const Glass = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M3 9h18M3 15h18M3 7v10M21 7v10M12 9v6" />
  </svg>
)
const Stairs = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 20h5v-5h5v-5h5V5h3" />
  </svg>
)
const TOOLS: { id: Tool; label: string; icon: ReactNode; say: string }[] = [
  { id: 'room', label: 'Room', icon: <Square size={20} />, say: 'Drag from corner to corner. Tap a room to name it, move it or change its size.' },
  { id: 'door', label: 'Door', icon: <DoorOpen size={20} />, say: 'Tap on a wall.' },
  { id: 'window', label: 'Window', icon: <Glass />, say: 'Tap on a wall.' },
  { id: 'stairs', label: 'Stairs', icon: <Stairs />, say: 'Drag out where they are.' },
  { id: 'words', label: 'Words', icon: <Type size={20} />, say: 'Tap where they go.' },
  { id: 'pen', label: 'Pen', icon: <Pen size={20} />, say: 'Draw anything else with a finger.' },
  { id: 'rub', label: 'Rub out', icon: <Eraser size={20} />, say: 'Tap whatever is to go, or drag over it.' },
]
interface View {
  /** What is at the top left corner, metres, and how many dots a metre is. */
  x: number
  y: number
  k: number
}
const round = (n: number) => Math.round(n * 100) / 100

export function SketchSheet({ was, onClose }: { was?: Att; onClose: () => void }) {
  const others = useAi((s) => s.draft.pics)
  /** The floor drawn before this one, to go over. */
  const under = useMemo(() => others.filter((p) => p.sketch && p.key !== was?.key).at(-1)?.sketch, [others, was])
  const fresh = useCallback((after?: Sketch) => {
    const n = after ? FLOORS.indexOf(after.floor) : -1
    return { ...newSketch(n >= 0 ? (FLOORS[n + 1] ?? 'Another floor') : 'Ground floor'), square: after?.square ?? 0.5, ...(after?.true ? { true: true } : {}) }
  }, [])
  const [s, setS] = useState<Sketch>(() => was?.sketch ?? fresh(under))
  const [past, setPast] = useState<Sketch[]>([])
  const [key, setKey] = useState(was?.key)
  const [tool, setTool] = useState<Tool>('room')
  const [on, setOn] = useState<number>()
  const [ghost, setGhost] = useState<Sketched>()
  const [view, setView] = useState<View>()
  const [say, setSay] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [paper, size] = useSize<HTMLDivElement>()
  const name = useRef<HTMLInputElement>(null)
  const now = useRef({ s, view, on, size })
  now.current = { s, view, on, size }

  // all of it, or a place to begin
  const fit = useCallback(() => {
    const { s: q, size: z } = now.current
    if (!z.w || !z.h) return
    const e = extent(q.things.length || !under ? q : under)
    const wide = Math.max(e.w + 2, q.things.length ? 4 : z.w < 600 ? 9 : 14)
    const high = Math.max(e.h + 2, 4)
    const k = Math.min(120, z.w / wide, q.things.length || under ? z.h / high : Infinity)
    const at = q.things.length || under ? { x: e.x + e.w / 2 - z.w / 2 / k, y: e.y + e.h / 2 - z.h / 2 / k } : { x: -1, y: -1 }
    setView({ ...at, k })
  }, [under])
  const sized = size.w > 0 && size.h > 0
  useEffect(() => {
    if (sized && !now.current.view) fit()
  }, [sized, fit])

  const keep = (next: Sketch, from = now.current.s) => {
    setPast((p) => [...p.slice(-60), from])
    setS(next)
  }
  const patch = (id: number, x: Partial<Sketched>, step = true) => {
    const q = now.current.s
    const next = { ...q, things: q.things.map((t) => (t.id === id ? ({ ...t, ...x } as Sketched) : t)) }
    if (step) keep(next)
    else setS(next)
  }
  const back = () => {
    const last = past.at(-1)
    if (!last) return
    setPast(past.slice(0, -1))
    setS(last)
    setOn(undefined)
  }
  const pickUp = (id: number | undefined, type = false) => {
    // words that were never written are not left lying about
    const q = now.current.s
    const was1 = q.things.find((t) => t.id === now.current.on)
    if (was1?.t === 'words' && !was1.words.trim() && was1.id !== id) setS({ ...q, things: q.things.filter((t) => t !== was1) })
    setOn(id)
    if (type) setTimeout(() => name.current?.focus(), 30)
  }

  // ── a finger, or two ──
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const drag = useRef<{ id: number; start: { x: number; y: number }; px: { x: number; y: number }; moved: boolean; what?: 'new' | 'move' | 'size' | 'pen' | 'rub'; from: Sketch; box?: { x: number; y: number; w: number; h: number }; of?: number; pts?: number[] } | undefined>(undefined)
  const here = (e: { clientX: number; clientY: number }) => {
    const r = paper.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const metres = (p: { x: number; y: number }) => {
    const v = now.current.view!
    return { x: v.x + p.x / v.k, y: v.y + p.y / v.k }
  }
  const zoom = (by: number, at?: { x: number; y: number }) =>
    setView((v) => {
      if (!v) return v
      const { size: z } = now.current
      const p = at ?? { x: z.w / 2, y: z.h / 2 }
      const k = Math.min(260, Math.max(6, v.k * by))
      return { k, x: v.x + p.x / v.k - p.x / k, y: v.y + p.y / v.k - p.y / k }
    })
  const reach = () => 22 / now.current.view!.k

  const down = (e: PE) => {
    if (!view || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    const p = here(e)
    touches.current.set(e.pointerId, p)
    if (touches.current.size > 1) {
      // the second finger is for moving the paper: what the first had begun is given up
      if (drag.current) setS(drag.current.from)
      drag.current = undefined
      return setGhost(undefined)
    }
    const m = metres(p)
    const d = (drag.current = { id: e.pointerId, start: m, px: p, moved: false, from: s } as NonNullable<typeof drag.current>)
    setSay(undefined)
    if (tool === 'pen') Object.assign(d, { what: 'pen', pts: [round(m.x), round(m.y)] })
    else if (tool === 'rub') {
      d.what = 'rub'
      rub(m)
    } else if (tool === 'room' || tool === 'stairs') {
      const q = s.things.find((t) => t.id === on)
      if (q && (q.t === 'room' || q.t === 'stairs')) {
        const near = Math.min(reach(), 0.6)
        if (Math.abs(m.x - q.x - q.w) < near && Math.abs(m.y - q.y - q.h) < near) Object.assign(d, { what: 'size', of: q.id, box: q })
        else if (m.x > q.x && m.x < q.x + q.w && m.y > q.y && m.y < q.y + q.h) Object.assign(d, { what: 'move', of: q.id, box: q })
      }
      d.what ??= 'new'
    }
  }
  const rub = (m: { x: number; y: number }) => {
    const q = now.current.s
    const hit = hitAt(q, m.x, m.y, reach() * 0.7)
    if (!hit) return
    now.current.s = { ...q, things: q.things.filter((t) => t !== hit) }
    setS(now.current.s)
    setOn(undefined)
  }
  const move = (e: PE) => {
    const had = touches.current.get(e.pointerId)
    if (!had || !view) return
    const p = here(e)
    if (touches.current.size > 1) {
      const other = [...touches.current].find(([id]) => id !== e.pointerId)![1]
      const [a, b] = [Math.hypot(had.x - other.x, had.y - other.y), Math.hypot(p.x - other.x, p.y - other.y)]
      const mid = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 }
      const by = { x: (p.x - had.x) / 2, y: (p.y - had.y) / 2 }
      touches.current.set(e.pointerId, p)
      setView((v) => v && { ...v, x: v.x - by.x / v.k, y: v.y - by.y / v.k })
      if (a > 10) zoom(b / a, mid)
      return
    }
    touches.current.set(e.pointerId, p)
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.moved && Math.hypot(p.x - d.px.x, p.y - d.px.y) < 6) return
    d.moved = true
    const m = metres(p)
    const q = d.from
    if (d.what === 'rub') return rub(m)
    if (d.what === 'pen') {
      const [lx, ly] = d.pts!.slice(-2)
      if (Math.hypot(m.x - lx, m.y - ly) * view.k > 3) d.pts!.push(round(m.x), round(m.y))
      return setGhost({ t: 'pen', id: 0, pts: [...d.pts!] })
    }
    if (d.what === 'new') {
      const [x0, y0, x1, y1] = [snap(d.start.x, q.square), snap(d.start.y, q.square), snap(m.x, q.square), snap(m.y, q.square)]
      const box = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: round(Math.abs(x1 - x0)), h: round(Math.abs(y1 - y0)) }
      return setGhost(tool === 'stairs' ? { t: 'stairs', id: 0, to: box.h >= box.w ? 'top' : 'right', ...box } : { t: 'room', id: 0, name: '', ...box })
    }
    const b = d.box
    if (!b) return
    const x =
      d.what === 'move'
        ? { x: snap(b.x + m.x - d.start.x, q.square), y: snap(b.y + m.y - d.start.y, q.square) }
        : { w: Math.max(q.square, round(snap(m.x, q.square) - b.x)), h: Math.max(q.square, round(snap(m.y, q.square) - b.y)) }
    setS({ ...q, things: q.things.map((t) => (t.id === d.of ? ({ ...t, ...x } as Sketched) : t)) })
  }
  const up = (e: PE) => {
    touches.current.delete(e.pointerId)
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = undefined
    const shape = ghost
    setGhost(undefined)
    const q = d.from
    if (e.type === 'pointercancel') return setS(q)
    if (d.what === 'rub') return void (now.current.s !== q && setPast((p) => [...p, q]))
    if (d.moved) {
      if (shape && (shape.t === 'pen' || ((shape.t === 'room' || shape.t === 'stairs') && shape.w > 0 && shape.h > 0))) {
        const id = nextId(q)
        keep({ ...q, things: [...q.things, { ...shape, id } as Sketched] }, q)
        pickUp(shape.t === 'pen' ? undefined : id, shape.t === 'room')
      } else if (d.what === 'move' || d.what === 'size') setPast((p) => [...p, q])
      return
    }
    // a tap
    const m = d.start
    if (tool === 'door' || tool === 'window') {
      const had = q.things.filter((t) => (t.t === 'door' || t.t === 'window') && Math.hypot(t.x - m.x, t.y - m.y) < Math.max(reach(), 0.4)).at(-1)
      if (had) return pickUp(had.id)
      const w = wallNear(q, m.x, m.y, reach())
      if (!w) return setSay(rooms(q).length ? 'Tap on the line of a wall.' : 'Draw a room first, then tap on one of its walls.')
      const id = nextId(q)
      keep({ ...q, things: [...q.things, { t: tool, id, x: w.x, y: w.y, up: w.up, w: tool === 'door' ? 0.8 : 1.2 }] }, q)
      return pickUp(id)
    }
    const hit = hitAt(q, m.x, m.y, reach() * 0.7)
    if (tool === 'words' && hit?.t !== 'words') {
      const id = nextId(q)
      keep({ ...q, things: [...q.things, { t: 'words', id, x: round(m.x), y: round(m.y), words: '' }] }, q)
      return pickUp(id, true)
    }
    pickUp(hit?.id === on && hit?.t !== 'room' ? undefined : hit?.id)
  }
  // the page behind would scroll as well if this were left to the browser
  const wheel = useRef<(e: WheelEvent) => void>(() => {})
  wheel.current = (e) => {
    e.preventDefault()
    if (e.ctrlKey || (Math.abs(e.deltaY) >= 60 && !e.deltaX)) return zoom(Math.exp(-e.deltaY / (e.ctrlKey ? 120 : 500)), here(e))
    setView((v) => v && { ...v, x: v.x + e.deltaX / v.k, y: v.y + e.deltaY / v.k })
  }
  useEffect(() => {
    const el = paper.current
    const go = (e: WheelEvent) => wheel.current(e)
    el?.addEventListener('wheel', go, { passive: false })
    return () => el?.removeEventListener('wheel', go)
  }, [paper])

  const it = s.things.find((t) => t.id === on)
  const drop = (id: number) => {
    keep({ ...s, things: s.things.filter((t) => t.id !== id) })
    setOn(undefined)
  }
  const empty = !s.things.length
  const done = async (next: boolean) => {
    setBusy(true)
    const clean = { ...s, things: s.things.filter((t) => t.t !== 'words' || t.words.trim()) }
    await addSketch(clean, key)
    setBusy(false)
    if (!next) return onClose()
    setKey(undefined)
    setPast([])
    setOn(undefined)
    setTool('room')
    setS(fresh(clean))
  }
  const used = rooms(s).map((q) => q.name)
  const names = it?.t === 'room' ? namesFor('photo', [], []).filter((n) => !used.includes(n) && !/house|garden|fuse|stairs/i.test(n)) : []
  return (
    <Modal
      title="Draw a floor"
      onClose={onClose}
      wide
      dirty={past.length > 0}
      className="ai-sketch"
      footer={
        <>
          <button type="button" className="btn" disabled={empty || busy} onClick={() => void done(true)}>
            <SquareStack size={16} /> Next floor
          </button>
          <span className="grow" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={empty || busy} onClick={() => void done(false)}>
            Done
          </button>
        </>
      }
    >
      <div className="ai-sk-top">
        <Select label="Floor" value={s.floor} onChange={(floor) => setS({ ...s, floor })} options={[...new Set([...FLOORS, s.floor])].map((f) => ({ value: f, label: f }))} />
        <Select
          label="One square"
          value={String(s.square)}
          onChange={(n) => setS({ ...s, square: Number(n) })}
          options={[
            { value: '0.25', label: '0.25 m' },
            { value: '0.5', label: 'Half a metre' },
            { value: '1', label: '1 m' },
          ]}
        />
        <Toggle label="The sizes are right" checked={!!s.true} onChange={(x) => setS({ ...s, true: x || undefined })} />
      </div>
      <div className="ai-sk-tools" role="toolbar" aria-label="What to draw">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" className={tool === t.id ? 'on' : ''} aria-pressed={tool === t.id} onClick={() => (setTool(t.id), setSay(undefined), t.id !== 'room' && pickUp(undefined))}>
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>
      <div ref={paper} className="ai-paper">
        {view && (
          <svg width={size.w} height={size.h} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="img" aria-label={`${s.floor}: ${rooms(s).length} rooms drawn`}>
            <Squares s={s} v={view} w={size.w} h={size.h} />
            <g transform={`scale(${view.k}) translate(${-view.x} ${-view.y})`}>
              {under && rooms(under).map((q) => <rect key={`u${q.id}`} className="under" x={q.x} y={q.y} width={q.w} height={q.h} strokeWidth={1.5 / view.k} strokeDasharray={`${6 / view.k} ${5 / view.k}`} />)}
              {[...s.things, ...(ghost ? [ghost] : [])]
                .sort((a, b) => RANK[a.t] - RANK[b.t])
                .map((t) => (
                  <Drawn key={t.id} t={t} s={s} k={view.k} on={t.id === on && t.id !== 0} />
                ))}
            </g>
          </svg>
        )}
        <div className="ai-sk-view">
          <button type="button" className="icon-btn" disabled={!past.length} onClick={back} aria-label="Undo" title="Undo">
            <Undo2 size={18} />
          </button>
          <button type="button" className="icon-btn" onClick={() => zoom(1.35)} aria-label="Closer" title="Closer">
            <Plus size={18} />
          </button>
          <button type="button" className="icon-btn" onClick={() => zoom(1 / 1.35)} aria-label="Further away" title="Further away">
            <Minus size={18} />
          </button>
          <button type="button" className="icon-btn" onClick={fit} aria-label="See all of it" title="See all of it">
            <Maximize size={17} />
          </button>
        </div>
      </div>
      {it && it.t !== 'pen' ? (
        <div className="ai-sk-it">
          {(it.t === 'room' || it.t === 'words') && (
            <input
              ref={name}
              value={it.t === 'room' ? it.name : it.words}
              placeholder={it.t === 'room' ? 'What room is it?' : 'What to write'}
              aria-label={it.t === 'room' ? 'What room it is' : 'What to write'}
              maxLength={80}
              enterKeyHint="done"
              onChange={(e) => patch(it.id, it.t === 'room' ? { name: e.target.value } : { words: e.target.value }, false)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          )}
          {it.t === 'room' && !it.name && (
            <div className="ai-names">
              {names.slice(0, 12).map((n) => (
                <button key={n} type="button" onClick={() => patch(it.id, { name: n })}>
                  {n}
                </button>
              ))}
            </div>
          )}
          {(it.t === 'room' || it.t === 'stairs') && (
            <span className="small muted ai-sk-size">
              {it.w} × {it.h} m
            </span>
          )}
          {(it.t === 'door' || it.t === 'window') && (
            <>
              <b className="small">{it.t === 'door' ? 'Door' : 'Window'}</b>
              <button type="button" className="icon-btn sm" onClick={() => patch(it.id, { w: Math.max(0.4, round(it.w - 0.2)) })} aria-label="Narrower">
                <Minus size={15} />
              </button>
              <span className="small">{it.w} m wide</span>
              <button type="button" className="icon-btn sm" onClick={() => patch(it.id, { w: Math.min(8, round(it.w + 0.2)) })} aria-label="Wider">
                <Plus size={15} />
              </button>
            </>
          )}
          {it.t === 'stairs' && (
            <button type="button" className="btn sm" onClick={() => patch(it.id, { to: turned(it.to) })}>
              <RotateCw size={14} /> Which way is up
            </button>
          )}
          <button type="button" className="icon-btn sm" onClick={() => drop(it.id)} aria-label="Rub it out" title="Rub it out">
            <Trash2 size={16} />
          </button>
        </div>
      ) : (
        <p className="ai-sk-say">{say ?? TOOLS.find((t) => t.id === tool)!.say}</p>
      )}
    </Modal>
  )
}
const RANK: Record<Sketched['t'], number> = { room: 0, stairs: 1, pen: 2, door: 3, window: 3, words: 4 }

/** The paper: a line for each square, and a darker one for each metre, or every five where a square is one. */
function Squares({ s, v, w, h }: { s: Sketch; v: View; w: number; h: number }) {
  const lines: ReactNode[] = []
  const by = s.square * v.k < 7 ? Math.max(1, s.square) : s.square
  const big = by < 1 ? 1 : 5
  const far = v.k < 9
  for (let x = Math.ceil(v.x / by) * by; x < v.x + w / v.k; x += by) {
    const main = Math.abs(x / big - Math.round(x / big)) < 1e-6
    if (far && !main) continue
    lines.push(<line key={`x${x.toFixed(2)}`} className={main ? 'main' : ''} x1={(x - v.x) * v.k} x2={(x - v.x) * v.k} y1={0} y2={h} />)
  }
  for (let y = Math.ceil(v.y / by) * by; y < v.y + h / v.k; y += by) {
    const main = Math.abs(y / big - Math.round(y / big)) < 1e-6
    if (far && !main) continue
    lines.push(<line key={`y${y.toFixed(2)}`} className={main ? 'main' : ''} y1={(y - v.y) * v.k} y2={(y - v.y) * v.k} x1={0} x2={w} />)
  }
  return <g className="squares">{lines}</g>
}

/** One thing on it. `k`: how many dots a metre is, for what stays the same size however close it is looked at. */
function Drawn({ t, s, k, on }: { t: Sketched; s: Sketch; k: number; on: boolean }) {
  const px = 1 / k
  const cls = `${t.t} ${on ? 'on' : ''}`
  switch (t.t) {
    case 'room': {
      const { x: cx, y: cy } = nameAt(s, t)
      const room = Math.min(cx - t.x, t.x + t.w - cx) * 2
      const size = Math.min(15 * px, (room * 1.7) / Math.max(5, t.name.length))
      return (
        <g className={cls}>
          <rect x={t.x} y={t.y} width={t.w} height={t.h} strokeWidth={3 * px} />
          <text x={cx} y={cy - 2 * px} fontSize={size} textAnchor="middle">
            {t.name}
          </text>
          {room * k > 40 && t.h * k > 34 && (
            <text className="dim" x={cx} y={cy + 12 * px} fontSize={Math.min(11 * px, room / 5)} textAnchor="middle">
              {t.w} × {t.h}
            </text>
          )}
          {on && <Corner x={t.x + t.w} y={t.y + t.h} px={px} />}
        </g>
      )
    }
    case 'door':
    case 'window': {
      const [dx, dy] = t.up ? [0, t.w / 2] : [t.w / 2, 0]
      return (
        <g className={cls}>
          <line className="gap" x1={t.x - dx} y1={t.y - dy} x2={t.x + dx} y2={t.y + dy} strokeWidth={6 * px} />
          <line x1={t.x - dx} y1={t.y - dy} x2={t.x + dx} y2={t.y + dy} strokeWidth={(on ? 5 : 3.5) * px} strokeDasharray={t.t === 'door' ? `${5 * px} ${4 * px}` : undefined} />
        </g>
      )
    }
    case 'stairs': {
      const tall = t.to === 'top' || t.to === 'bottom'
      const n = Math.max(3, Math.round((tall ? t.h : t.w) / 0.25))
      const at = Array.from({ length: n - 1 }, (_, i) => (i + 1) / n)
      const [cx, cy] = [t.x + t.w / 2, t.y + t.h / 2]
      return (
        <g className={cls}>
          <rect x={t.x} y={t.y} width={t.w} height={t.h} strokeWidth={2 * px} />
          {at.map((q) => (tall ? <line key={q} x1={t.x} x2={t.x + t.w} y1={t.y + t.h * q} y2={t.y + t.h * q} strokeWidth={px} /> : <line key={q} y1={t.y} y2={t.y + t.h} x1={t.x + t.w * q} x2={t.x + t.w * q} strokeWidth={px} />))}
          <text x={cx} y={cy + 5 * px} fontSize={14 * px} textAnchor="middle">
            {{ top: '↑ up', bottom: '↓ up', left: '← up', right: '→ up' }[t.to]}
          </text>
          {on && <Corner x={t.x + t.w} y={t.y + t.h} px={px} />}
        </g>
      )
    }
    case 'pen':
      return <polyline className={cls} points={t.pts.reduce((out, n, i) => out + (i % 2 ? `,${n} ` : n), '')} strokeWidth={2.5 * px} />
    case 'words':
      return (
        <text className={cls} x={t.x} y={t.y} fontSize={14 * px} textAnchor="middle">
          {t.words || '…'}
        </text>
      )
  }
}
const Corner = ({ x, y, px }: { x: number; y: number; px: number }) => <circle className="corner" cx={x} cy={y} r={7 * px} strokeWidth={2 * px} />
