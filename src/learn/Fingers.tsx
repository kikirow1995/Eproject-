// What is done with a finger on the app itself: the buttons that are pressed, in their order, and rooms as they are drawn on the plan. The
// pictures on the buttons and the marks on the plan are the app's own, so that what is learned here is known again there.

import { Activity, BrickWall, Box, Check, CircuitBoard, ClipboardCheck, ClipboardList, ClipboardPlus, DoorOpen, DraftingCompass, Ellipsis, FastForward, FileText, Hammer, HandHelping, House, Image, LandPlot, type LucideIcon, MousePointer2, NotebookText, Package, Pentagon, Plus, RectangleHorizontal, Ruler, Search, Sparkles, Spline, Square, SquareDashed, StickyNote, Tag, Trees, TriangleAlert, Undo2, Zap } from 'lucide-react'
import { type Button, type Drawn, type Fit, FITS, type Show } from '../model/shows'
import { turnOf } from '../plan/marks'
import { BoardSymbol, PointSymbol } from '../plan/symbols'
import { H, lines, W, Words } from './draw'

/** The ones that have words on them and no picture are left out. */
export const PICTURE: Partial<Record<Button, LucideIcon>> = {
  Home: House, AI: Sparkles, Model: DraftingCompass, Circuits: CircuitBoard, Test: Activity, Certs: FileText, Assets: Package, Progress: ClipboardCheck, Jobs: ClipboardList, Notes: NotebookText, Find: Search, More: Ellipsis,
  Select: MousePointer2, Build: Hammer, Electrics: Zap, Garden: Trees, Undo: Undo2,
  Wall: BrickWall, Room: Square, Shape: Pentagon, Door: DoorOpen, Window: RectangleHorizontal, Area: SquareDashed, Label: Tag, Trace: Image,
  Board: CircuitBoard, Cable: Spline, Propose: HandHelping, Asset: Box, Observation: TriangleAlert, Note: StickyNote, 'New job': ClipboardPlus, 'New scene': Plus, Finish: Check, Measure: Ruler, Site: LandPlot, 'Quick fill': FastForward,
}

/** A hand with a finger out, and the end of the finger at a place. */
function Finger({ x, y, cls = 'sh-press' }: { x: number; y: number; cls?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={cls}>
        <path d="M 0 2 C 2.6 2 4 3.6 4 6 V 17 L 6 14.6 C 8 13 10.6 14.4 10.4 16.8 L 9.6 25 C 9 30.6 5.4 34 0.4 34 H -3.6 C -7.4 34 -10 32 -11.6 28.4 L -15.4 20.4 C -16.4 18 -13.8 16 -11.8 17.6 L -8.4 20.4 L -4 17.4 V 6 C -4 3.6 -2.6 2 0 2 Z" transform="translate(0 -2)" fill="#f7d9bd" stroke="#241a06" strokeWidth={1.7} strokeLinejoin="round" />
      </g>
    </g>
  )
}

/** Buttons, in the order that they are pressed. */
export function Press({ s }: { s: Extract<Show, { t: 'press' }> }) {
  const n = s.keys.length
  const size = n > 3 ? 74 : 92
  const gap = n > 1 ? Math.min(34, (W - 16 - n * size) / (n - 1)) : 0
  const left = (W - n * size - (n - 1) * gap) / 2
  const top = (H - size) / 2 - 10
  return s.keys.map((k, i) => {
    const x = left + i * (size + gap)
    const last = i === n - 1
    const Icon = PICTURE[k]
    return (
      <g key={i}>
        {i > 0 && <path d={`M ${x - gap / 2 - 4} ${top + size / 2 - 7} l 7 7 l -7 7`} className="sh-line" strokeWidth={2.6} opacity={0.6} />}
        <rect x={x} y={top} width={size} height={size} rx={size * 0.17} className="sh-tag" style={last ? { fill: 'var(--lit)', stroke: 'var(--lit)' } : undefined} />
        {Icon && <Icon x={x + size / 2 - size * 0.2} y={top + size * 0.15} width={size * 0.4} height={size * 0.4} color={last ? '#1b1206' : 'var(--ink)'} strokeWidth={1.9} />}
        <Words x={x + size / 2} y={top + size * (Icon ? 0.76 : 0.5)} wide={size - 8} size={Math.min(Icon ? 13.5 : 20, (size - 10) / (k.length * 0.56))} most={1} cls={last ? 'sh-on-brass' : ''}>
          {k}
        </Words>
        {last && <Finger x={x + size * 0.78} y={top + size * 0.93} />}
      </g>
    )
  })
}

const LINE = 5
/** Rooms on the plan, to scale and as large as they go in, with what is in them, and what a finger is doing to them. */
export function Draw({ s }: { s: Extract<Show, { t: 'draw' }> }) {
  const { rooms, fit = [], finger } = s
  const [x0, y0] = [Math.min(...rooms.map((r) => r.x)), Math.min(...rooms.map((r) => r.y))]
  const [w, h] = [Math.max(...rooms.map((r) => r.x + r.w)) - x0, Math.max(...rooms.map((r) => r.y + r.d)) - y0]
  // room under them for the hand, which hangs down from where its finger is
  const [mx, mt, mb] = [24, 12, finger ? 30 : 12]
  const k = Math.min((W - mx * 2) / w, (H - mt - mb) / h, 46)
  const [ox, oy] = [(W - w * k) / 2 - x0 * k, mt + (H - mt - mb - h * k) / 2 - y0 * k]
  const at = (r: Drawn) => ({ x: ox + r.x * k, y: oy + r.y * k, w: r.w * k, h: r.d * k })
  const drawn = finger === 'room' ? rooms[rooms.length - 1] : undefined
  const up = rooms.filter((r) => r !== drawn)
  const spots = fit.map((f) => ({ f, ...spotOf(f, at(rooms.find((r) => r.name === f.room)!), k) }))
  const last = spots[spots.length - 1]
  // the hand keeps off the door that it has just put in: to the side that it does not open to
  const n = last?.f.what === 'door' && last.way ? INTO[last.way] : undefined
  const aside = !n ? 0 : n.x ? n.x * -13 : n.y > 0 ? 0.4 * k + 6 : 0
  const mark = Math.max(8, Math.min(12, k * 0.26))
  return (
    <g>
      {up.map((r, i) => {
        const q = at(r)
        return <rect key={i} x={q.x} y={q.y} width={q.w} height={q.h} fill="var(--back)" />
      })}
      {up.map((r, i) => {
        const q = at(r)
        return <rect key={i} x={q.x} y={q.y} width={q.w} height={q.h} fill="none" stroke="var(--plan-wall)" strokeWidth={LINE} />
      })}
      {finger === 'cable' && <path d={spots.map((q, i) => `${i ? 'L' : 'M'} ${q.in.x} ${q.in.y}`).join(' ')} pathLength={1} className="sh-lead" stroke="var(--lit)" strokeWidth={3} strokeLinejoin="round" style={{ animationDuration: '1.4s' }} />}
      {up.map((r, i) => {
        const q = at(r)
        const size = Math.min(12, (q.w - 12) / (r.name.length * 0.56))
        return size < 6 ? null : (
          <Words key={i} x={q.x + q.w / 2} y={q.y + q.h / 2} wide={q.w - 8} size={size} most={1}>
            {r.name}
          </Words>
        )
      })}
      {spots.map((q, i) => (
        <Fitted key={i} f={q.f} x={q.x} y={q.y} way={q.way} k={k} mark={mark} on={finger === 'fit' && i === spots.length - 1} />
      ))}
      {finger === 'cable' &&
        spots.map((q, i) => {
          // one that is come back to, as the board is at the end of a ring, has both of its numbers
          const all = spots.flatMap((o, j) => (o.in.x === q.in.x && o.in.y === q.in.y ? [j + 1] : []))
          if (all[0] !== i + 1) return null
          const half = all.length > 1 ? 16 : 9
          return (
            <g key={i}>
              <rect x={q.in.x - half} y={q.in.y - 9} width={half * 2} height={18} rx={9} fill="var(--lit)" stroke="rgba(0,0,0,.35)" />
              <Words x={q.in.x} y={q.in.y} wide={60} size={11.5} cls="sh-on-brass">
                {all.join(', ')}
              </Words>
            </g>
          )
        })}
      {drawn && <Dragged r={drawn} q={at(drawn)} />}
      {last && finger && finger !== 'room' && <Finger x={finger === 'cable' ? last.in.x : last.x + aside} y={(finger === 'cable' ? last.in.y : last.y) + 5} />}
    </g>
  )
}

/** A room as a finger draws it out from one corner to the other, with its size in the middle as the app has it. */
function Dragged({ r, q }: { r: Drawn; q: { x: number; y: number; w: number; h: number } }) {
  const size = `${r.w.toFixed(2)} × ${r.d.toFixed(2)} m`
  const from = { ['--dx' as string]: `${-q.w}px`, ['--dy' as string]: `${-q.h}px` }
  return (
    <g>
      <rect x={q.x} y={q.y} width={q.w} height={q.h} fill="var(--lit)" fillOpacity={0.18} stroke="var(--accent)" strokeWidth={2.4} className="sh-grow" />
      <path d={`M ${q.x} ${q.y} L ${q.x + q.w} ${q.y + q.h}`} stroke="var(--accent)" strokeWidth={1.4} strokeDasharray="4 5" opacity={0.7} className="sh-clip" />
      <circle cx={q.x} cy={q.y} r={5} fill="var(--accent)" />
      <g className="sh-clip">
        <rect x={q.x + q.w / 2 - size.length * 3.7} y={q.y + q.h / 2 - 11} width={size.length * 7.4} height={22} rx={6} fill="var(--back)" opacity={0.92} />
        <Words x={q.x + q.w / 2} y={q.y + q.h / 2} wide={200} size={13}>
          {size}
        </Words>
      </g>
      <g style={from} className="sh-drag">
        <Finger x={q.x + q.w} y={q.y + q.h} cls="" />
      </g>
    </g>
  )
}

type Way = NonNullable<Fit['wall']>
/** Where something in a wall is, and a little way into the room from there. */
function spotOf(f: Fit, q: { x: number; y: number; w: number; h: number }, k: number): { x: number; y: number; way?: Way; in: { x: number; y: number } } {
  if (!f.wall) {
    const mid = { x: q.x + q.w * (f.at ?? 0.5), y: q.y + q.h / 2 - (f.at === undefined ? 0.8 * k : 0) }
    return { ...mid, in: mid }
  }
  const t = f.at ?? 0.5
  const [x, y] = f.wall === 'top' || f.wall === 'bottom' ? [q.x + q.w * t, f.wall === 'top' ? q.y : q.y + q.h] : [f.wall === 'left' ? q.x : q.x + q.w, q.y + q.h * t]
  const n = INTO[f.wall]
  return { x, y, way: f.wall, in: { x: x + n.x * 21, y: y + n.y * 21 } }
}
const INTO: Record<Way, { x: number; y: number; turn: number }> = { top: { x: 0, y: 1, turn: 90 }, bottom: { x: 0, y: -1, turn: -90 }, left: { x: 1, y: 0, turn: 0 }, right: { x: -1, y: 0, turn: 180 } }

/** One thing, in its wall: a gap with a door in it, glass, or the mark that the plan has for it, on the face of the wall. */
function Fitted({ f, x, y, way, k, mark, on }: { f: Fit; x: number; y: number; way?: Way; k: number; mark: number; on?: boolean }) {
  const n = way && INTO[way]
  const ring = on && <circle cx={x} cy={y} r={f.what === 'door' ? 0.55 * k : 17} fill="none" stroke="var(--lit)" strokeWidth={3} className="sh-clip" />
  if (n && (f.what === 'door' || f.what === 'window')) {
    const half = (f.what === 'door' ? 0.4 : 0.6) * k
    return (
      <>
        <g transform={`translate(${x} ${y}) rotate(${n.turn - 90})`}>
          <rect x={-half} y={-LINE / 2 - 0.6} width={half * 2} height={LINE + 1.2} fill="var(--back)" />
          {f.what === 'window' ? (
            <path d={`M ${-half} -2.6 H ${half} M ${-half} 2.6 H ${half} M ${-half} -2.6 V 2.6 M ${half} -2.6 V 2.6`} stroke="var(--w-blue)" strokeWidth={1.8} fill="none" />
          ) : (
            <path d={`M ${-half} 0 V ${half * 2} A ${half * 2} ${half * 2} 0 0 0 ${half} 0`} className="sh-line" strokeWidth={1.7} />
          )}
        </g>
        {ring}
      </>
    )
  }
  const angle = n ? (n.turn * Math.PI) / 180 : 0
  const out = n ? mark * 0.95 + LINE / 2 : 0
  const kind = FITS[f.what]
  return (
    <>
      <g transform={`translate(${x + (n?.x ?? 0) * out} ${y + (n?.y ?? 0) * out}) scale(${mark})`} style={{ ['--plan-bg' as string]: 'var(--back)', ['--plan-text' as string]: 'var(--ink)' }}>
        {kind ? <PointSymbol kind={kind} color="var(--ink)" turn={turnOf(kind, angle)} /> : <BoardSymbol />}
      </g>
      {ring}
    </>
  )
}

/** The buttons whose words would not go on them at the size of the rest: for a test. */
export const tight = (keys: readonly Button[]): Button[] => keys.filter((k) => lines(k, 84, 12, 1)[0] !== k)
