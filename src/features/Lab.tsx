import { ArrowLeft, CircleHelp, CircuitBoard, Copy, Lightbulb, Maximize, Minus, Pencil, Play, Plus, RotateCcw, RotateCw, Trash2, X, Zap } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { count } from '../model/included'
import { resetParts, setOperate, standing, workPart } from '../model/operate'
import { uid } from '../model/ops'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Project } from '../model/types'
import { PointerSet } from '../plan/pointers'
import { useKept } from '../platform/kept'
import { PART_GROUPS, PART_SPEC, PART_SPECS, partName, termAt } from '../sim/parts'
import { LIVE_V, freshState, isHandWorked, operate, solve, voltsAt } from '../sim/solve'
import { allWirePoints } from '../sim/route'
import { LINE, lookOf, nameSize, namesOf, wholeOf, type Taken, type View } from '../sim/look'
import { PartSymbol } from '../sim/Symbols'
import { TEMPLATES, blank, fromLighting, lightSets, stackFor } from '../sim/templates'
import type { Part, PartKind, Schematic, SimResult, SimState, WireColour } from '../sim/types'
import { Empty, NumInput, Seg, confirmDialog, useIsPhone, useScreen, useSize } from '../ui/kit'
import { UndoRedo } from '../ui/Undo'
import { toCircuit } from './onPlan'
import '../sim/lab.css'

const act = () => useStore.getState()

const WIRE_COLOURS: { id: WireColour; label: string; css: string }[] = [
  { id: 'brown', label: 'Brown (line)', css: '#b0683a' },
  { id: 'blue', label: 'Blue (neutral)', css: '#3f8cff' },
  { id: 'black', label: 'Black', css: '#8d99a8' },
  { id: 'grey', label: 'Grey', css: '#b9c2cc' },
  { id: 'red', label: 'Red (control)', css: '#e5484d' },
  { id: 'orange', label: 'Orange', css: '#f59e0b' },
  { id: 'green', label: 'Green', css: '#30a46c' },
]
const WIRE_CSS = Object.fromEntries(WIRE_COLOURS.map((c) => [c.id, c.css])) as Record<WireColour, string>

/** The diagram a lab address stands for: one kept in the job, a ready-made one, or one made from a lighting circuit, laid out to suit a screen of this shape. */
function useSchematic(p: Project, labId: string, shape: number): { s: Schematic | undefined; saved: boolean; stack: number } {
  const tpl = labId.startsWith('tpl:')
  const live = labId.startsWith('live:')
  const stack = live ? stackFor(p, labId.slice(5), shape) : 0
  return useMemo(() => {
    // one that is not kept in the job goes by its address, so what has been switched stays switched
    const named = (s: Schematic | undefined) => (s ? { ...s, id: labId } : undefined)
    if (tpl) return { s: named(TEMPLATES.find((t) => t.id === labId.slice(4))?.build()), saved: false, stack }
    if (live) return { s: named(fromLighting(p, labId.slice(5), stack)), saved: false, stack }
    return { s: (p.schematics ?? []).find((x) => x.id === labId), saved: true, stack }
    // a ready-made one is built once; one from the building follows the building
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId, stack, tpl ? null : live ? p.switching : p.schematics, live ? p.points : null, live ? p.circuits : null, live ? p.cables : null])
}

/** The tester held to a terminal, and what it reads: easy to read however small the drawing is, and never off the screen or under what floats at the top of it. */
function Tester({ at, volts, v, size, top }: { at: { x: number; y: number }; volts: number; v: View; size: { w: number; h: number }; top: number }) {
  const big = Math.max(1, 31 / v.k)
  const px = v.k * big
  const x = (at.x - v.cx) * v.k + size.w / 2
  const y = (at.y - v.cy) * v.k + size.h / 2
  const half = 1.7 * px + 6
  const along = (Math.max(half, Math.min(size.w - half, x)) - x) / px
  // it stands over the terminal, or hangs from one that is too near the top
  const up = y - 1.5 * px > top ? -1 : 1
  return (
    <g transform={`translate(${at.x} ${at.y})`} className="sim-probe" pointerEvents="none">
      <circle r={0.26} />
      <path d={`M 0 ${0.3 * up} V ${0.62 * big * up}`} />
      <g transform={`scale(${big})`}>
        <rect x={along - 1.7} y={up * 1.02 - 0.4} width={3.4} height={0.8} rx={0.2} />
        <text x={along} y={up * 1.02} textAnchor="middle" dominantBaseline="central">
          {volts < 1 ? '0 V — dead' : `${Math.round(volts)} V to neutral`}
        </text>
      </g>
    </g>
  )
}

type Sel = { t: 'part'; id: string } | { t: 'wire'; id: string } | null

/** A diagram just made or copied opens ready to be drawn on, not running. */
let drawFirst: string | null = null

/** The screen a working diagram is run and drawn on. */
export function LabCanvas({ labId }: { labId: string }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const phone = useIsPhone()
  const low = useScreen('(max-height: 520px)')
  /** Held in the hand: two fingers zoom it, and there is no room to spare. */
  const small = phone || low
  const [ref, size] = useSize<HTMLDivElement>()
  const { s, saved, stack } = useSchematic(p, labId, size.h ? size.w / Math.max(80, size.h - 56) : 1.6)
  // where the drawing has been moved to. One made from the building is laid out afresh when the
  // screen is turned, so a view set for the other layout no longer counts and it is shown whole again
  const [pinned, setPinned] = useState<{ v: View; stack: number } | null>(null)
  const view = pinned?.stack === stack ? pinned.v : null
  const setView = (v: View | null) => setPinned(v ? { v, stack } : null)
  const [mode, setMode] = useState<'run' | 'edit'>(() => (drawFirst === labId ? 'edit' : 'run'))
  useEffect(() => {
    if (drawFirst === labId) drawFirst = null
  }, [labId])
  const editing = mode === 'edit' && saved && !ro
  // what every part is doing, as it came to rest after the last thing that was done to it
  const [state, setState] = useState<SimState | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [events, setEvents] = useState<string[]>([])
  const [sel, setSel] = useState<Sel>(null)
  const [from, setFrom] = useState<[string, string] | null>(null)
  const [placing, setPlacing] = useState<PartKind | null>(null)
  const [probe, setProbe] = useState<{ part: string; term: string } | null>(null)
  // how it works, under what it is doing: put away on one diagram it stays away on them all, until it is asked for
  const [hint, setHint] = useKept<'on' | 'off'>('lab-hint', 'on', ['on', 'off'])
  const ptrs = useRef(new PointerSet())
  const gesture = useRef<null | { kind: 'pan'; sx: number; sy: number; v: View; moved: boolean; hit: string } | { kind: 'pinch'; d: number; v: View; mx: number; my: number } | { kind: 'part'; id: string; ox: number; oy: number; moved: boolean; sx: number; sy: number; hit: string }>(null)
  /** The push button that is held in, and the finger holding it. */
  const held = useRef<{ id: string; pointer: number } | null>(null)

  const paths = useMemo(() => (s ? allWirePoints(s) : new Map<string, { x: number; y: number }[]>()), [s])
  // one of the job's circuits stands as its switches and breakers do on the plan and in 3D
  const mine = !saved && !!s?.circuitId
  const { sw, off } = useUi()
  const stands = useMemo(() => (mine && s ? standing(p, s, sw, off) : undefined), [mine, p, s, sw, off])
  const result: SimResult | undefined = useMemo(() => {
    if (!s) return undefined
    const at = state ?? freshState(s)
    return solve(s, stands ? { ...at, pos: { ...at.pos, ...stands } } : at, now)
  }, [s, state, stands, now])
  const latest = useRef({ s, result })
  useLayoutEffect(() => {
    latest.current = { s, result }
  })

  /** Carry on from where everything came to rest: at this moment, and with one part worked if one is given. */
  const step = (id?: string, how: 'tap' | 'down' | 'up' = 'tap') => {
    const { s, result } = latest.current
    if (!s || !result) return
    const part = mine ? s.parts.find((q) => q.id === id) : undefined
    if (part?.job) return workPart(part)
    const t = Date.now()
    const begun = id ? operate(s, result.state, id, t, how) : result.state
    const r = solve(s, begun, t)
    // a relay that chatters has nowhere to come to rest: it is left as it was worked
    setState(r.chatter ? begun : r.state)
    setNow(t)
    if (id || r.events.length) setEvents(r.events)
  }
  const stepRef = useRef(step)
  useLayoutEffect(() => {
    stepRef.current = step
  })

  // something on a timer: look again when it is due
  const wake = result?.wake
  useEffect(() => {
    if (!wake) return
    const t = setTimeout(() => stepRef.current(), Math.max(30, wake - Date.now() + 20))
    return () => clearTimeout(t)
  }, [wake])

  // until it has been moved, the drawing is shown whole, clear of what floats over it. That is measured when
  // something is put there or put away, and not when only the words change: it stays still while it is worked
  const [taken, setTaken] = useState<Taken>({ l: 0, t: 0, r: 0, b: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const all = el.getBoundingClientRect()
    const at = (what: string) => {
      const r = el.querySelector(what)?.getBoundingClientRect()
      return r?.width ? r : undefined
    }
    const top = at('.lab-status')
    const parts = at('.lab-palette')
    const zoom = small ? undefined : at('.lab-zoom')
    const beside = parts && parts.height > parts.width
    // the same on both sides of it, so that it stands in the middle
    const side = zoom ? all.right - zoom.left : 0
    setTaken({ l: beside ? parts.right - all.left : side, t: top ? top.bottom - all.top : 0, r: side, b: parts && !beside ? all.bottom - parts.top : 0 })
  }, [ref, size.w, size.h, hint, editing, small, labId])
  const fitted: View = useMemo(() => (s && size.w && size.h ? wholeOf(s, size.w, size.h, taken) : { k: 30, cx: 8, cy: 5 }), [s, size.w, size.h, taken])
  const fit = () => setView(null)

  if (!s)
    return (
      <div className="page">
        <div className="page-inner">
          <div className="card">
            <Empty icon={<CircuitBoard size={26} />} title="That diagram is no longer here" text="It may have been deleted, or the lighting circuit it was made from has gone.">
              <button className="btn primary" onClick={() => act().setUi({ labId: 'home' })}>
                Back to the diagrams
              </button>
            </Empty>
          </div>
        </div>
      </div>
    )

  const v = view ?? fitted
  const names = namesOf(s, nameSize(v.k))
  const toGrid = (x: number, y: number) => ({ x: (x - size.w / 2) / v.k + v.cx, y: (y - size.h / 2) / v.k + v.cy })
  const local = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const edit = (fn: (d: Schematic) => void, key?: string) =>
    act().mutate((d) => {
      const x = (d.schematics ?? []).find((q) => q.id === s.id)
      if (!x) return
      fn(x)
      x.updated = new Date().toISOString()
    }, key)

  const work = step
  const jointed = (id: string) => s.parts.some((q) => q.id === id && q.kind === 'node')

  const hitOf = (e: React.PointerEvent): string => (e.target as Element).closest?.('[data-hit]')?.getAttribute('data-hit') ?? ''

  const onDown = (e: React.PointerEvent) => {
    // the buttons and panels that float over the drawing look after themselves
    if ((e.target as Element).closest?.('.float')) return
    const { x, y } = local(e)
    // what is being drawn does not move about as it grows
    if (!view && editing) setView(v)
    ptrs.current.down(e.pointerId, e.pointerType, e.isPrimary, x, y, performance.now())
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    const touches = ptrs.current.touches()
    if (touches.length >= 2) {
      const [a, b] = touches
      gesture.current = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, v, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }
      return
    }
    const hit = hitOf(e)
    const [t, id] = hit.split(':')
    // a push button is held in for as long as the finger is on it
    if (!editing && t === 'part') {
      const part = s.parts.find((q) => q.id === id)
      if (part && (part.kind === 'pb' || part.kind === 'pbnc')) {
        held.current = { id, pointer: e.pointerId }
        work(id, 'down')
        gesture.current = null
        return
      }
    }
    // a drag that starts on one of its terminals moves a part too: a joint is nothing but its terminal
    if (editing && (t === 'part' || t === 'term') && !placing) {
      const part = s.parts.find((q) => q.id === id)
      if (part) {
        const g = toGrid(x, y)
        gesture.current = { kind: 'part', id, ox: g.x - part.x, oy: g.y - part.y, moved: false, sx: x, sy: y, hit }
        return
      }
    }
    gesture.current = { kind: 'pan', sx: x, sy: y, v, moved: false, hit }
  }

  const onMove = (e: React.PointerEvent) => {
    const { x, y } = local(e)
    if (!ptrs.current.move(e.pointerId, x, y, performance.now())) return
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pinch') {
      const [a, b] = ptrs.current.touches()
      if (!a || !b) return
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1
      const k = Math.max(7, Math.min(90, (g.v.k * d) / g.d))
      // keep what is under the fingers under them
      const gx = (g.mx - size.w / 2) / g.v.k + g.v.cx
      const gy = (g.my - size.h / 2) / g.v.k + g.v.cy
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      setView({ k, cx: gx - (mx - size.w / 2) / k, cy: gy - (my - size.h / 2) / k })
      return
    }
    if (g.kind === 'pan') {
      if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
      g.moved = true
      setView({ k: g.v.k, cx: g.v.cx - (x - g.sx) / g.v.k, cy: g.v.cy - (y - g.sy) / g.v.k })
      return
    }
    if (g.kind === 'part') {
      if (!g.moved && Math.hypot(x - g.sx, y - g.sy) < 6) return
      g.moved = true
      const q = toGrid(x, y)
      const nx = Math.round(q.x - g.ox)
      const ny = Math.round(q.y - g.oy)
      const part = s.parts.find((z) => z.id === g.id)
      if (part && (part.x !== nx || part.y !== ny))
        edit((d) => {
          const z = d.parts.find((w) => w.id === g.id)
          if (!z) return
          z.x = nx
          z.y = ny
          // corners belong to where the wire was: a moved part takes a fresh, straight run
          for (const w of d.wires) if (w.a[0] === g.id || w.b[0] === g.id) delete w.via
        }, `lab-move-${g.id}`)
    }
  }

  const tapped = (hit: string, x: number, y: number) => {
    const [t, id, term] = hit.split(':')
    if (editing) {
      if (placing) {
        const g = toGrid(x, y)
        const spec = PART_SPEC[placing]
        const nid = uid()
        edit((d) => void d.parts.push({ id: nid, kind: placing, x: Math.round(g.x), y: Math.round(g.y), ...spec.init }))
        setSel({ t: 'part', id: nid })
        setPlacing(null)
        return
      }
      if (t === 'term') {
        if (!from) return setFrom([id, term])
        if (from[0] === id && from[1] === term) {
          setFrom(null)
          // there is nowhere else on a joint to tap, so tapped again it is picked, and can be taken off
          if (jointed(id)) setSel({ t: 'part', id })
          return
        }
        const neutral = [from[1], term].some((z) => z === 'N' || z === 'n' || z === 'a2')
        edit((d) => void d.wires.push({ id: uid(), a: from, b: [id, term], colour: neutral ? 'blue' : 'brown' }))
        setFrom(null)
        return
      }
      setFrom(null)
      if (t === 'part') return setSel({ t: 'part', id })
      if (t === 'wire') return setSel({ t: 'wire', id })
      return setSel(null)
    }
    // running: work what can be worked, and put the tester on anything else
    if (t === 'part') {
      const part = s.parts.find((q) => q.id === id)
      if (part && isHandWorked(part)) {
        setProbe(null)
        return work(id, 'tap')
      }
      if (part) return setProbe({ part: id, term: PART_SPEC[part.kind].terms[0].id })
    }
    if (t === 'term') return setProbe({ part: id, term })
    if (t === 'wire') {
      const w = s.wires.find((q) => q.id === id)
      if (w) return setProbe({ part: w.a[0], term: w.a[1] })
    }
    setProbe(null)
  }

  /** The finger that was on a push button has come off it. Any other lifted leaves it held in. */
  const letGo = (pointer: number) => {
    if (held.current?.pointer !== pointer) return
    work(held.current.id, 'up')
    held.current = null
  }
  const onUp = (e: React.PointerEvent) => {
    const { x, y } = local(e)
    ptrs.current.up(e.pointerId)
    if (held.current) {
      letGo(e.pointerId)
      return
    }
    const g = gesture.current
    gesture.current = null
    if (!g || g.kind === 'pinch') return
    if (g.kind === 'pan' && !g.moved) return tapped(g.hit, x, y)
    if (g.kind === 'part' && !g.moved) return tapped(g.hit, x, y)
  }
  const onCancel = (e: React.PointerEvent) => {
    ptrs.current.up(e.pointerId)
    letGo(e.pointerId)
    gesture.current = null
  }
  const onWheel = (e: React.WheelEvent) => {
    const r = ref.current!.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    const k = Math.max(7, Math.min(90, v.k * Math.exp(-e.deltaY * 0.0015)))
    const g = toGrid(x, y)
    setView({ k, cx: g.x - (x - size.w / 2) / k, cy: g.y - (y - size.h / 2) / k })
  }

  /** Every switch back as it was drawn, and nothing yet worked. */
  const again = () => {
    if (mine) resetParts(s)
    setState(null)
    setEvents([])
    setProbe(null)
    setNow(Date.now())
  }
  const selPart = sel?.t === 'part' ? s.parts.find((q) => q.id === sel.id) : undefined
  const selWire = sel?.t === 'wire' ? s.wires.find((q) => q.id === sel.id) : undefined
  const remove = () => {
    if (!sel) return
    edit((d) => {
      if (sel.t === 'part') {
        d.parts = d.parts.filter((q) => q.id !== sel.id)
        d.wires = d.wires.filter((w) => w.a[0] !== sel.id && w.b[0] !== sel.id)
      } else d.wires = d.wires.filter((w) => w.id !== sel.id)
    })
    setSel(null)
    act().toastUndo(sel.t === 'part' ? 'Taken off, with its wires' : 'Wire taken off')
  }
  // on a small screen what is picked is set out on the side away from it, not over it
  const picked = selPart ?? (selWire && paths.get(selWire.id)?.[Math.floor((paths.get(selWire.id)?.length ?? 0) / 2)])
  const across = small && !!picked && (size.h > size.w ? picked.y < v.cy : picked.x > v.cx)
  const circuit = mine ? p.circuits.find((c) => c.id === s.circuitId) : undefined
  /** Nothing gets as far as the breaker: the main switch of its board is off, or that of one before it. */
  const cut = !!stands && s.parts.some((q) => q.kind === 'supply' && stands[q.id] === 1)
  // what was last said: from the last thing done, or from the drawing as it first comes to rest
  const said = events.length ? events : (result?.events ?? [])
  const tripped = result ? s.parts.filter((q) => result.state.tripped[q.id]) : []
  const probeV = probe && result ? voltsAt(result, probe.part, probe.term) : undefined
  const probeAt = probe ? (() => { const q = s.parts.find((z) => z.id === probe.part); return q ? termAt(q, probe.term) : undefined })() : undefined
  const status = !result
    ? ''
    : result.short
      ? 'Dead short — line is joined straight to neutral'
      : result.chatter
        ? 'This never settles: a relay is working its own supply'
        : cut
          ? 'Dead: its board is switched off'
        : tripped.length
          ? `${tripped.map((q) => partName(q)).join(', ')} tripped — tap it to reset`
          : result.watts > 0.5
            ? `Taking ${result.watts >= 1000 ? `${(result.watts / 1000).toFixed(2)} kW` : `${Math.round(result.watts)} W`} · ${result.amps.toFixed(2)} A`
            : 'Nothing is drawing current'

  return (
    <>
      <div className="topbar lab-top">
        <button className="icon-btn" onClick={() => act().setUi({ labId: 'home' })} aria-label="Back to the diagrams">
          <ArrowLeft size={19} />
        </button>
        <div className="grow" style={{ minWidth: 0 }}>
          {editing ? (
            <input className="input" style={{ height: 34, fontWeight: 650 }} value={s.name} aria-label="Name of the diagram" onChange={(e) => edit((d) => void (d.name = e.target.value), 'lab-name')} />
          ) : (
            <div className="title">{circuit?.name ?? s.name}</div>
          )}
        </div>
        <UndoRedo />
        {saved && !ro && (
          <Seg<'run' | 'edit'>
            value={mode}
            onChange={(m) => {
              setMode(m)
              // it starts as it is now drawn, with every switch the way it is set to start out
              if (m === 'run') again()
              setSel(null)
              setFrom(null)
              setPlacing(null)
              setProbe(null)
            }}
            options={[
              {
                value: 'run',
                label: (
                  <>
                    <Play size={14} aria-label="Run" /> <span className="lab-word">Run</span>
                  </>
                ),
              },
              {
                value: 'edit',
                label: (
                  <>
                    <Pencil size={14} aria-label="Draw" /> <span className="lab-word">Draw</span>
                  </>
                ),
              },
            ]}
          />
        )}
        {circuit && (
          <button
            className="btn"
            title="Work the same switches on the plan"
            onClick={() => {
              toCircuit(circuit.id, { mode: '2d', face: 'plan' })
              setOperate(true)
            }}
          >
            <Lightbulb size={16} /> <span className="desk-only">On the plan</span>
          </button>
        )}
        {!saved && (
          <button
            className="btn"
            data-edit
            title="Keep a copy in this build that you can change"
            onClick={() => {
              const copy: Schematic = { ...structuredClone(s), id: uid(), name: s.name, created: new Date().toISOString() }
              // a copy is its own drawing from then on: it no longer follows the job
              delete copy.circuitId
              for (const q of copy.parts) delete q.job
              act().mutate((d) => void (d.schematics ??= []).push(copy))
              drawFirst = copy.id
              act().setUi({ labId: copy.id })
              act().toast('Copied into this build — it is yours to change')
            }}
          >
            <Copy size={16} /> <span className="desk-only">Copy to change</span>
          </button>
        )}
        <button className="icon-btn" title="Put every switch back as it was drawn" aria-label="Start again" onClick={again}>
          <RotateCcw size={18} />
        </button>
      </div>

      <div className={`lab ${editing ? 'editing' : 'running'} ${editing && (selPart || selWire) ? 'has-props' : ''}`}>
        <div ref={ref} className="lab-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel} onWheel={onWheel} style={{ cursor: placing ? 'copy' : undefined }}>
          <svg width="100%" height="100%" role="img" aria-label={`Working diagram: ${s.name}`}>
            <defs>
              <pattern id="lab-grid" width={v.k} height={v.k} patternUnits="userSpaceOnUse" x={size.w / 2 - v.cx * v.k} y={size.h / 2 - v.cy * v.k}>
                <circle cx={0} cy={0} r={1} className="lab-dot" />
              </pattern>
            </defs>
            {editing && <rect width="100%" height="100%" fill="url(#lab-grid)" />}
            <g transform={`translate(${size.w / 2 - v.cx * v.k} ${size.h / 2 - v.cy * v.k}) scale(${v.k})`} style={{ fontSize: nameSize(v.k) }}>
              {/* wires: a gap is left in whatever a later wire crosses, so a crossing is not taken for a joint */}
              {s.wires.map((w) => {
                const pts = paths.get(w.id) ?? []
                if (pts.length < 2) return null
                const d = pts.map((q, i) => `${i ? 'L' : 'M'} ${q.x} ${q.y}`).join(' ')
                const live = !editing && !!result?.live.has(w.id)
                const colour = WIRE_CSS[w.colour ?? 'brown']
                return (
                  <g key={w.id} data-hit={`wire:${w.id}`} className={`sim-wire ${live ? 'live' : ''} ${sel?.t === 'wire' && sel.id === w.id ? 'sel' : ''}`}>
                    <path d={d} className="gap" />
                    {live && <path d={d} className="glow" />}
                    <path d={d} className="core" style={{ stroke: colour }} />
                    {live && <path d={d} className="flow" />}
                    <path d={d} className="grab" />
                  </g>
                )
              })}
              {s.parts.map((q) => {
                const look = lookOf(q, editing ? undefined : result)
                const spec = PART_SPEC[q.kind]
                const hand = !editing && isHandWorked(q)
                const name = names.get(q.id)
                return (
                  <g key={q.id} className={`sim-part k-${q.kind} ${look.on ? 'on' : ''} ${look.tripped ? 'tripped' : ''} ${hand ? 'hand' : ''} ${sel?.t === 'part' && sel.id === q.id ? 'sel' : ''}`}>
                    <g transform={`translate(${q.x} ${q.y}) rotate(${(q.rot ?? 0) * 90})${q.flip ? ' scale(-1 1)' : ''}`} data-hit={`part:${q.id}`}>
                      <rect x={-spec.w / 2 - 0.25} y={-spec.h / 2 - 0.25} width={spec.w + 0.5} height={spec.h + 0.5} rx={0.2} className="sim-hit" />
                      <PartSymbol p={q} look={look} />
                    </g>
                    {name && (
                      <text x={name.x} y={name.y} textAnchor={name.anchor} dominantBaseline="central" className="sim-label">
                        {name.lines[0]}
                        {name.lines[1] && (
                          <tspan x={name.x} dy={`${LINE}em`}>
                            {name.lines[1]}
                          </tspan>
                        )}
                      </text>
                    )}
                    {look.tripped && (
                      <text x={q.x} y={q.y - spec.h / 2 - 0.55} textAnchor="middle" className="sim-label bad">
                        TRIPPED
                      </text>
                    )}
                    {spec.terms.map((tm) => {
                      const at = termAt(q, tm.id)
                      const on = from?.[0] === q.id && from[1] === tm.id
                      const volts = !editing && result ? voltsAt(result, q.id, tm.id) : 0
                      return (
                        <g key={tm.id} data-hit={`term:${q.id}:${tm.id}`}>
                          {/* a finger needs more to aim at than the dot that is drawn */}
                          {editing && <circle cx={at.x} cy={at.y} r={Math.min(0.45, Math.max(0.3, 14 / v.k))} className="sim-term-hit" />}
                          <circle cx={at.x} cy={at.y} r={editing ? 0.2 : 0.13} className={`sim-term ${on ? 'from' : ''} ${volts >= LIVE_V ? 'live' : ''}`} />
                        </g>
                      )
                    })}
                  </g>
                )
              })}
              {probeAt && probeV !== undefined && <Tester at={probeAt} volts={probeV} v={v} size={size} top={taken.t} />}
            </g>
          </svg>

          <div className={`float lab-status ${result?.short || result?.chatter || tripped.length ? 'bad' : ''}`}>
            <div className="lab-now">
              <Zap size={15} />
              <span className="grow" role="status">
                {editing ? (from ? (jointed(from[0]) ? 'Now tap where the wire goes, or the joint again to take it off' : 'Now tap the terminal the wire goes to') : placing ? `Tap where the ${PART_SPEC[placing].short.toLowerCase()} goes` : 'Tap a terminal, then another, to run a wire. Drag parts to move them.') : status}
              </span>
              {!editing && said.length > 0 && !tripped.length && !result?.short && !result?.chatter && <span className="tiny muted desk-only">{said[said.length - 1]}</span>}
              {!editing && s.notes && (
                <button className="icon-btn" onClick={() => setHint(hint === 'on' ? 'off' : 'on')} aria-expanded={hint === 'on'} aria-label="How it works" title={hint === 'on' ? 'Put this away' : 'How it works'}>
                  {hint === 'on' ? <X size={16} /> : <CircleHelp size={18} />}
                </button>
              )}
            </div>
            {!editing && s.notes && hint === 'on' && <p className="lab-notes">{circuit ? `${s.notes} They stand as they do on the plan.` : s.notes}</p>}
          </div>

          {(!small || view) && (
            <div className="float zoombar lab-zoom">
              {!small && (
                <>
                  <button className="icon-btn" onClick={() => setView({ ...v, k: Math.min(90, v.k * 1.25) })} aria-label="Zoom in">
                    <Plus size={18} />
                  </button>
                  <button className="icon-btn" onClick={() => setView({ ...v, k: Math.max(7, v.k / 1.25) })} aria-label="Zoom out">
                    <Minus size={18} />
                  </button>
                </>
              )}
              <button className="icon-btn" onClick={fit} title="Fit the diagram to the screen" aria-label="Fit to the screen">
                <Maximize size={17} />
              </button>
            </div>
          )}

          {editing && (
            <div className="float lab-palette" onPointerDown={(e) => e.stopPropagation()}>
              {PART_GROUPS.map((g) => (
                <div key={g} className="lab-pal-group">
                  <div className="tiny muted lab-pal-title">{g}</div>
                  <div className="lab-pal-row">
                    {PART_SPECS.filter((x) => x.group === g).map((x) => (
                      <button key={x.kind} className={`lab-pal ${placing === x.kind ? 'on' : ''}`} title={`${x.label} — ${x.hint}`} onClick={() => (setPlacing(placing === x.kind ? null : x.kind), setSel(null), setFrom(null))}>
                        <svg viewBox="-1.3 -1.3 2.6 2.6" width={34} height={34} aria-hidden>
                          <g transform={`scale(${Math.min(1, 2.2 / Math.max(x.w + 0.6, x.h))})`}>
                            <PartSymbol p={{ id: 'pal', kind: x.kind, x: 0, y: 0, ...x.init }} look={{ on: false, level: 0, tripped: false, timing: false }} />
                          </g>
                        </svg>
                        <span>{x.short}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {editing && (selPart || selWire) && (
            <div className={`float lab-props ${across ? 'across' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
              <div className="row" style={{ gap: 6 }}>
                <b className="grow ellipsis">{selPart ? PART_SPEC[selPart.kind].label : 'Wire'}</b>
                <button className="icon-btn sm" onClick={() => setSel(null)} aria-label="Close">
                  <X size={15} />
                </button>
              </div>
              {selPart && (
                <>
                  <div className="tiny muted">{PART_SPEC[selPart.kind].hint}</div>
                  {selPart.kind !== 'node' && (
                    <label className="lab-field">
                      <span>Name</span>
                      <input className="input" value={selPart.label ?? ''} placeholder={partName(selPart)} onChange={(e) => edit((d) => void (d.parts.find((q) => q.id === selPart.id)!.label = e.target.value || undefined), `lab-l-${selPart.id}`)} />
                    </label>
                  )}
                  {(selPart.kind === 'coil' || selPart.kind === 'cno' || selPart.kind === 'cnc') && (
                    <label className="lab-field">
                      <span>Belongs to</span>
                      <input className="input" value={selPart.ref ?? ''} placeholder="K1" onChange={(e) => edit((d) => void (d.parts.find((q) => q.id === selPart.id)!.ref = e.target.value.trim().toUpperCase() || undefined), `lab-r-${selPart.id}`)} />
                    </label>
                  )}
                  {(selPart.kind === 'lamp' || selPart.kind === 'load') && (
                    <label className="lab-field">
                      <span>Watts</span>
                      <NumInput key={selPart.id} className="input" min={0.1} value={selPart.watts} placeholder={selPart.kind === 'lamp' ? '10' : '500'} onChange={(n) => edit((d) => void (d.parts.find((q) => q.id === selPart.id)!.watts = n), `lab-w-${selPart.id}`)} />
                    </label>
                  )}
                  {selPart.kind === 'load' && (
                    <label className="lab-field">
                      <span>It is a</span>
                      <select className="input" value={selPart.icon ?? 'motor'} onChange={(e) => edit((d) => void (d.parts.find((q) => q.id === selPart.id)!.icon = e.target.value as Part['icon']))}>
                        <option value="motor">Motor</option>
                        <option value="heater">Heater</option>
                        <option value="fan">Fan</option>
                        <option value="boiler">Boiler</option>
                        <option value="pump">Pump</option>
                        <option value="sounder">Sounder</option>
                        <option value="socket">Socket</option>
                        <option value="other">Something else</option>
                      </select>
                    </label>
                  )}
                  {selPart.kind === 'mcb' && (
                    <label className="lab-field">
                      <span>Rating, A</span>
                      <select className="input" value={selPart.rating ?? 6} onChange={(e) => edit((d) => void (d.parts.find((q) => q.id === selPart.id)!.rating = Number(e.target.value)))}>
                        {[1, 3, 5, 6, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {(selPart.kind === 'pir' || selPart.kind === 'runon') && (
                    <label className="lab-field">
                      <span>Holds for, s</span>
                      <NumInput key={selPart.id} className="input" min={1} value={selPart.hold} placeholder={selPart.kind === 'pir' ? '10' : '15'} onChange={(n) => edit((d) => void (d.parts.find((q) => q.id === selPart.id)!.hold = n), `lab-h-${selPart.id}`)} />
                    </label>
                  )}
                  {PART_SPEC[selPart.kind].hand === 'toggle' && selPart.kind !== 'mcb' && (
                    <label className="row small" style={{ gap: 8 }}>
                      <input type="checkbox" checked={!!selPart.on} onChange={(e) => edit((d) => void (d.parts.find((q) => q.id === selPart.id)!.on = e.target.checked || undefined))} /> Starts out {selPart.kind === 'photo' ? 'dark' : selPart.kind === 'estop' ? 'pressed' : 'on'}
                    </label>
                  )}
                </>
              )}
              {selWire && (
                <div className="row wrap" style={{ gap: 6 }}>
                  {WIRE_COLOURS.map((c) => (
                    <button key={c.id} className={`lab-swatch ${(selWire.colour ?? 'brown') === c.id ? 'on' : ''}`} style={{ background: c.css }} title={c.label} aria-label={c.label} onClick={() => edit((d) => void (d.wires.find((w) => w.id === selWire.id)!.colour = c.id))} />
                  ))}
                </div>
              )}
              <div className="row" style={{ gap: 6 }}>
                {selPart && selPart.kind !== 'node' && (
                  <button className="btn sm" onClick={() => edit((d) => {
                    const q = d.parts.find((z) => z.id === selPart.id)!
                    q.rot = (((q.rot ?? 0) + 1) % 4) as Part['rot']
                    for (const w of d.wires) if (w.a[0] === q.id || w.b[0] === q.id) delete w.via
                  })}>
                    <RotateCw size={15} /> Turn
                  </button>
                )}
                <span className="grow" />
                <button className="btn sm danger" onClick={remove}>
                  <Trash2 size={15} /> Delete
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

/** Where working diagrams are chosen: the job's own lighting, the ones kept in it, and the ready-made ones. */
export function LabHome() {
  const p = useProject()
  const ro = useStore(readOnly)
  const { setUi, mutate } = act()
  // one with only its switches put in so far has nothing to show yet
  const lighting = p.circuits.filter((c) => c.kind === 'lighting').flatMap((c) => {
    const sets = lightSets(p, c.id).length
    return sets ? [{ c, sets }] : []
  })
  const mine = p.schematics ?? []
  const groups = ['Lighting', 'Control', 'Heating'] as const
  return (
    <>
      <div className="topbar">
        <button className="icon-btn" onClick={() => setUi({ labId: undefined })} aria-label="Back to circuits">
          <ArrowLeft size={19} />
        </button>
        <div className="title grow ellipsis">Working diagrams</div>
        <UndoRedo />
        <button
          className="btn primary"
          data-edit
          onClick={() => {
            const s = blank()
            mutate((d) => void (d.schematics ??= []).push(s))
            drawFirst = s.id
            setUi({ labId: s.id })
          }}
        >
          <Plus size={16} /> <span className="desk-only">Draw one</span>
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap16">
          <p className="muted small" style={{ maxWidth: 720 }}>
            Diagrams you can switch on and watch: tap a switch, press a start button, walk past a detector, and see what goes live, what lights and what pulls in. Wire something wrongly and it shows — a lamp that glows dim, a breaker that trips.
          </p>

          {lighting.length > 0 && (
            <div className="col gap8">
              <div className="section-title" style={{ margin: 0 }}>
                This build’s lighting
              </div>
              <div className="grid cards">
                {lighting.map(({ c, sets }) => {
                  return (
                    <button key={c.id} className="card click lab-card" onClick={() => setUi({ labId: `live:${c.id}` })}>
                      <span className="swatch" style={{ background: c.color }} />
                      <span className="grow" style={{ minWidth: 0 }}>
                        <span className="bold lab-card-title">{c.name}</span>
                        <span className="tiny muted">
                          {sets} set{sets === 1 ? '' : 's'} of lights — see it switch
                        </span>
                      </span>
                      <Play size={16} className="muted lab-card-go" />
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {mine.length > 0 && (
            <div className="col gap8">
              <div className="section-title" style={{ margin: 0 }}>
                Kept in this build
              </div>
              <div className="grid cards">
                {mine.map((s) => (
                  <div key={s.id} className="card click lab-card" role="button" tabIndex={0} onClick={() => setUi({ labId: s.id })} onKeyDown={(e) => e.key === 'Enter' && setUi({ labId: s.id })}>
                    <span className="proj-ico">
                      <CircuitBoard size={18} />
                    </span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="bold lab-card-title">{s.name}</span>
                      <span className="tiny muted">
                        {count(s.parts.filter((q) => q.kind !== 'node').length, 'part')} · {count(s.wires.length, 'wire')}
                      </span>
                    </span>
                    <button
                      className="icon-btn sm"
                      data-edit
                      aria-label={`Delete ${s.name}`}
                      onClick={async (e) => {
                        e.stopPropagation()
                        if (await confirmDialog('Delete this diagram?', `“${s.name}” will be removed from this build. You can undo this.`)) {
                          mutate((d) => void (d.schematics = (d.schematics ?? []).filter((x) => x.id !== s.id)))
                          useStore.getState().toastUndo(`“${s.name}” deleted`)
                        }
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {groups.map((g) => (
            <div key={g} className="col gap8">
              <div className="section-title" style={{ margin: 0 }}>
                Ready-made · {g.toLowerCase()}
              </div>
              <div className="grid cards">
                {TEMPLATES.filter((t) => t.group === g).map((t) => (
                  <button key={t.id} className="card click lab-card" onClick={() => setUi({ labId: `tpl:${t.id}` })}>
                    <span className="proj-ico">
                      <Zap size={18} />
                    </span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="bold lab-card-title">{t.name}</span>
                      <span className="tiny muted two-lines">{t.what}</span>
                    </span>
                    <Play size={16} className="muted lab-card-go" />
                  </button>
                ))}
              </div>
            </div>
          ))}
          {!ro && <p className="tiny faint">Open a ready-made one and press “Copy to change” to make it your own, or draw one from nothing. What you keep is saved with the build, and Find finds it.</p>}
        </div>
      </div>
    </>
  )
}

export default function Lab() {
  const ui = useUi()
  const id = ui.labId
  if (!id) return null
  if (id === 'home') return <LabHome />
  return <LabCanvas key={id} labId={id} />
}
