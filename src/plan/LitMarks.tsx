// What is pointed out in the scene of a job, over the drawing: a ring round each thing, a letter at a place, and what is said of any
// of them in a box beside it. It is the same on the plan and on a wall, and the same red as is drawn with on a photo. It is part of
// the drawing, so it is in a picture of it as well.

import { spotOf } from '../features/answer'
import { toSite, v } from '../geom/geom'
import { placeSays, spotOfPlace, tagAt, type Lights } from '../model/scenes'
import type { Board, Building, ID, Level, Point, Project, Vec2 } from '../model/types'
import type { Box } from './clear'
import { boardOff, faceOut, offWall, symSize } from './marks'

const RED = '#ff2d2d'
const EDGE = '#fff'
/** How far round a thing its ring goes at the least, in dots. */
const LEAST = 18
const LINE = 17
const FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

/** Something with a ring round it, or a frame where it is bigger than a ring would be: where its middle is, in metres, and how far round that it goes, in dots. */
export interface Round {
  key: string
  x: number
  y: number
  r: number
  /** As it stands, in metres, with what it is turned by. */
  frame?: { w: number; h: number; turn?: number }
}
/** Something said of a place: what is beside it starts so many dots away. */
export interface Said {
  key: string
  x: number
  y: number
  clear: number
  say: string[]
  /** With nothing round it, a dot says where it is. */
  dot?: boolean
}
export interface Letter {
  key: string
  x: number
  y: number
  letter: string
}
export interface Marked {
  rounds: Round[]
  said: Said[]
  letters: Letter[]
  dots: { key: string; x: number; y: number }[]
}

let pen: CanvasRenderingContext2D | null | undefined
/** How wide a line of it is, in dots. */
function wide(s: string): number {
  if (pen === undefined) pen = typeof document === 'undefined' ? null : (document.createElement('canvas').getContext?.('2d') ?? null)
  if (!pen) return s.length * 6.6
  pen.font = `700 12px ${FONT}`
  return pen.measureText(s).width
}
/** No longer than can be read at a glance: all of it is in the words of the scene. */
const short = (s: string, most = 36) => (s.length <= most ? s : `${s.slice(0, most - 1).trimEnd()}…`)

const over = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
/**
 * Where what is said of each goes, in dots: beside it, over it or under it, the nearest place that is clear of the rest of what is
 * pointed out and said. Where there is no such place it lies over as little of that as can be. `see`: what of the drawing is in sight,
 * which it keeps within where the thing itself is in it.
 */
export function standBeside(list: readonly { x: number; y: number; clear: number; w: number; h: number }[], rings: readonly { x: number; y: number; r: number }[], see?: Box): Box[] {
  const taken: Box[] = []
  return list.map((a) => {
    let best: Box | undefined
    let least = Infinity
    const within = see && a.x > see.left && a.x < see.right && a.y > see.top && a.y < see.bottom ? see : undefined
    for (const d of [8, 24, 48, 80]) {
      const c = a.clear + d
      for (const [x, y] of [
        [a.x + c, a.y - a.h / 2],
        [a.x - c - a.w, a.y - a.h / 2],
        [a.x - a.w / 2, a.y - c - a.h],
        [a.x - a.w / 2, a.y + c],
        [a.x + c * 0.72, a.y - c * 0.72 - a.h],
        [a.x - c * 0.72 - a.w, a.y - c * 0.72 - a.h],
        [a.x + c * 0.72, a.y + c * 0.72],
        [a.x - c * 0.72 - a.w, a.y + c * 0.72],
      ]) {
        const box = { left: x, top: y, right: x + a.w, bottom: y + a.h }
        const out = { left: x - 4, top: y - 4, right: box.right + 4, bottom: box.bottom + 4 }
        const beyond = within ? a.w * a.h - over(box, within) : 0
        const lies = beyond * 4 + taken.reduce((n, b) => n + over(out, b), 0) + rings.reduce((n, r) => n + over(out, { left: r.x - r.r, top: r.y - r.r, right: r.x + r.r, bottom: r.y + r.r }), 0)
        if (lies >= least) continue
        least = lies
        best = box
      }
      if (!least) break
    }
    taken.push(best!)
    return best!
  })
}

/** The way a cable goes, as places close enough together for nothing to be said over it. */
function alongIt(pts: readonly Vec2[], k: number): { x: number; y: number; r: number }[] {
  return pts.slice(1).flatMap((b, i) => {
    const a = pts[i]
    const n = Math.min(60, Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) * k) / 18)))
    return Array.from({ length: n + 1 }, (_, j) => ({ x: (a.x + ((b.x - a.x) * j) / n) * k, y: (a.y + ((b.y - a.y) * j) / n) * k, r: 7 }))
  })
}

/** `k`: how many dots a metre is. All of it is as big as this whatever that is. `see`: what is in sight, in those dots. `cables`: the way that each cable that is lit goes, which is not to be written over. */
export function LitMarks({ on, k, see, cables = [] }: { on: Marked; k: number; see?: Box; cables?: readonly (readonly Vec2[])[] }) {
  const rings = [
    ...on.rounds.map((r) => ({ x: r.x * k, y: r.y * k, r: r.frame ? (Math.max(r.frame.w, r.frame.h) * k) / 2 + 5 : r.r })),
    ...on.letters.map((l) => ({ x: l.x * k, y: l.y * k, r: 13 })),
    ...on.dots.map((d) => ({ x: d.x * k, y: d.y * k, r: 7 })),
    ...(on.said.length ? cables.flatMap((c) => alongIt(c, k)) : []),
  ]
  const words = on.said.map((s) => ({ ...s, say: s.say.map((x) => short(x)) }))
  const boxes = standBeside(
    words.map((s) => ({ x: s.x * k, y: s.y * k, clear: s.clear, w: Math.ceil(Math.max(...s.say.map(wide))) + 20, h: s.say.length * LINE + 9 })),
    rings,
    see,
  )
  return (
    <g pointerEvents="none" transform={`scale(${1 / k})`} fontFamily={FONT}>
      {on.rounds.map((r) =>
        [EDGE, RED].map((c) =>
          r.frame ? (
            <rect
              key={`${r.key}${c}`}
              transform={`translate(${r.x * k} ${r.y * k}) rotate(${r.frame.turn ?? 0})`}
              x={(-r.frame.w * k) / 2 - 5}
              y={(-r.frame.h * k) / 2 - 5}
              width={r.frame.w * k + 10}
              height={r.frame.h * k + 10}
              rx={7}
              fill="none"
              stroke={c}
              strokeWidth={c === RED ? 3.5 : 6.5}
            />
          ) : (
            <circle key={`${r.key}${c}`} cx={r.x * k} cy={r.y * k} r={r.r} fill="none" stroke={c} strokeWidth={c === RED ? 3.5 : 6.5} />
          ),
        ),
      )}
      {[...on.dots, ...words.filter((s) => s.dot)].map((d) => (
        <circle key={`dot ${d.key}`} cx={d.x * k} cy={d.y * k} r={5} fill={RED} stroke={EDGE} strokeWidth={2} />
      ))}
      {words.map((s, i) => {
        const b = boxes[i]
        const [x, y] = [s.x * k, s.y * k]
        const to = v(Math.max(b.left, Math.min(b.right, x)), Math.max(b.top, Math.min(b.bottom, y)))
        const far = Math.hypot(to.x - x, to.y - y) || 1
        const from = s.dot ? 5 : Math.min(far, s.clear)
        return (
          <g key={s.key}>
            {[EDGE, RED].map((c) => (
              <line key={c} x1={x + ((to.x - x) * from) / far} y1={y + ((to.y - y) * from) / far} x2={to.x} y2={to.y} stroke={c} strokeWidth={c === RED ? 2.5 : 5} />
            ))}
            <rect x={b.left} y={b.top} width={b.right - b.left} height={b.bottom - b.top} rx={5} fill="#0f141c" fillOpacity={0.95} stroke={RED} strokeWidth={1.5} />
            {s.say.map((t, n) => (
              <text key={n} x={b.left + 10} y={b.top + 4.5 + LINE * (n + 0.5)} dominantBaseline="central" fontSize={12} fontWeight={700} fill="#fff">
                {t}
              </text>
            ))}
          </g>
        )
      })}
      {on.letters.map((l) => (
        <g key={l.key} transform={`translate(${l.x * k} ${l.y * k})`}>
          <circle r={12} fill={RED} stroke={EDGE} strokeWidth={2.5} />
          <text textAnchor="middle" dominantBaseline="central" fontSize={l.letter.length > 1 ? 11 : 14} fontWeight={800} fill="#fff">
            {l.letter}
          </text>
        </g>
      ))}
    </g>
  )
}

/** What of a drawing is in sight, in the dots of `LitMarks`. `gone`: how much of it at each side has something over it. */
export const seenOf = (view: { cx: number; cy: number }, k: number, size: { w: number; h: number }, gone: { left: number; right: number; top: number; bottom: number }): Box => ({
  left: view.cx * k - size.w / 2 + gone.left + 4,
  right: view.cx * k + size.w / 2 - gone.right - 4,
  top: view.cy * k - size.h / 2 + gone.top + 4,
  bottom: view.cy * k + size.h / 2 - gone.bottom - 4,
})

/** A cable that is lit, where `d` is the way it goes: under everything that it goes to. */
export const LitLine = ({ d }: { d: string }) => (
  <g pointerEvents="none" fill="none" strokeLinejoin="round" strokeLinecap="round">
    <path d={d} stroke={EDGE} strokeWidth={9} vectorEffect="non-scaling-stroke" />
    <path d={d} stroke={RED} strokeWidth={5} vectorEffect="non-scaling-stroke" />
  </g>
)

/** A room or a wall that is pointed out: a wash over the room, and a line along the wall. Drawn where the building stands. */
export function LitFabric({ lights, level, k }: { lights: Lights; level: Level; k: number }) {
  return (
    <g pointerEvents="none">
      {level.rooms.filter((r) => lights.rooms.has(r.id)).map((r) => (
        <polygon key={r.id} points={r.poly.map((q) => `${q.x},${q.y}`).join(' ')} fill={RED} fillOpacity={0.16} stroke={RED} strokeWidth={3.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      ))}
      {level.walls.filter((w) => lights.walls.has(w.id)).map((w) =>
        [EDGE, RED].map((c) => <line key={`${w.id}${c}`} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke={c} strokeWidth={Math.max(w.thickness ?? 0.1, 7 / k) * k + (c === RED ? 0 : 5)} strokeOpacity={c === RED ? 0.85 : 1} vectorEffect="non-scaling-stroke" />),
      )}
    </g>
  )
}

/** All of it that is on one storey, the way of the site: the words in it are the right way up however the building stands. `also`: what is out of doors, or in another building, and is on this drawing as well. */
export function onPlan(p: Project, lights: Lights, building: Building, level: Level, k: number, also?: ReadonlySet<ID>): Marked {
  const sym = symSize(k)
  const out: Marked = { rounds: [], said: [], letters: [], dots: [] }
  const spots = new Map<string, Vec2 & { r: number }>()
  const home = (it: { buildingId: ID }) => (it.buildingId === building.id ? building : p.buildings.find((b) => b.id === it.buildingId))
  const here = (it: { id: ID; levelId: ID }) => it.levelId === level.id || !!also?.has(it.id)
  /** In the middle of its mark, which stands off the wall that it is on. */
  const point = (x: Point) => {
    const off = offWall(x.kind, x.angle, sym, x.levelId === level.id ? faceOut(level, x) : 0)
    return { ...toSite(home(x) ?? building, v(x.x + off.x, x.y + off.y)), r: Math.max(LEAST, sym * k * 1.35 + 5) }
  }
  const board = (x: Board) => {
    const off = boardOff(x, sym, x.levelId === level.id ? faceOut(level, x) : 0)
    return { ...toSite(home(x) ?? building, v(x.x + off.x, x.y + off.y)), r: Math.max(LEAST, sym * k * 1.7 + 5) }
  }
  const place = (kind: string, id: ID | undefined) => {
    const had = spots.get(`${kind}:${id}`)
    if (had) return had
    const pt = kind === 'point' ? p.points.find((x) => x.id === id) : undefined
    const bd = kind === 'board' ? p.boards.find((x) => x.id === id) : undefined
    const at = pt && here(pt) ? point(pt) : bd && here(bd) ? board(bd) : undefined
    if (at) spots.set(`${kind}:${id}`, at)
    return at
  }
  for (const [kind, ids] of [['point', lights.points], ['board', lights.boards]] as const)
    for (const id of ids) {
      const at = place(kind, id)
      if (at) out.rounds.push({ key: `${kind}:${id}`, ...at })
    }
  for (const a of p.assets) {
    if (!lights.assets.has(a.id) || !here(a)) continue
    const [q, big] = [toSite(home(a) ?? building, v(a.x, a.y)), Math.max(a.w, a.d)]
    const r = Math.max(LEAST, (big * k) / 2 + 5)
    spots.set(`asset:${a.id}`, { ...q, r })
    out.rounds.push({ key: `asset:${a.id}`, ...q, r, ...(big * k > LEAST * 1.5 ? { frame: { w: a.w, h: a.d, turn: (a.angle * 180) / Math.PI + (home(a)?.rotation ?? 0) } } : {}) })
  }
  const spot = (t: Parameters<typeof spotOf>[1]) => {
    const at = spotOf(p, t)
    return at?.levelId === level.id ? toSite(building, v(at.x, at.y)) : undefined
  }
  for (const t of lights.marks) {
    const q = spot(t)
    if (!q) continue
    const across = t.t === 'opening' ? level.openings.find((o) => o.id === t.id)?.width : undefined
    const at = { ...q, r: across ? Math.max(LEAST, (across * k) / 2 + 7) : 24 }
    spots.set(`${t.t}:${t.id}`, at)
    out.rounds.push({ key: `${t.t}:${t.id}`, ...at })
  }
  const ringed = new Set(out.rounds.map((r) => r.key))
  for (const n of lights.ends) {
    const kind = n.t === 'b' ? 'board' : 'point'
    const at = ringed.has(`${kind}:${n.id}`) ? undefined : place(kind, n.id)
    if (at) out.dots.push({ key: `${kind}:${n.id}`, x: at.x, y: at.y })
  }
  for (const x of lights.tags) {
    const t = tagAt(p, x.on)
    const k2 = `${t?.t}:${t?.id}`
    const own = place(t?.t ?? '', t?.id) ?? spots.get(k2)
    const q = own ?? spot(t)
    if (!t || !q) continue
    out.said.push({ key: x.key, x: q.x, y: q.y, clear: own ? own.r + (ringed.has(k2) ? 2 : -4) : 8, say: x.say, dot: !own })
  }
  for (const x of lights.places) {
    if (x.at.levelId !== level.id) continue
    const q = toSite(building, v(x.at.x, x.at.y))
    out.letters.push({ key: x.id, x: q.x, y: q.y, letter: x.letter })
    const say = placeSays(x)
    if (say) out.said.push({ key: x.id, x: q.x, y: q.y, clear: 13, say: [say] })
  }
  return out
}

/** And what of it is on one wall, along it and up it: `s` and how high, as `at` says each of them is. */
export function onWall(
  p: Project,
  lights: Lights,
  k: number,
  y: (z: number) => number,
  has: { points: { it: Point; s: number }[]; boards: { it: Board; s: number }[]; assets: { it: { id: ID; h: number; ht: number }; s: number; wide: number }[]; openings: { o: { id: ID; width: number; sill: number; height: number }; s: number }[] },
  /** How far along this wall a place on the plan is, where it is on it at all. */
  by: (q: Vec2, levelId: ID) => number | undefined,
  /** How big the mark of a thing is, in metres. */
  sym: number,
): Marked {
  const out: Marked = { rounds: [], said: [], letters: [], dots: [] }
  const spots = new Map<string, Vec2 & { r: number }>()
  const put = (key: string, at: Vec2 & { r: number }, on: boolean, frame?: Round['frame']) => {
    spots.set(key, at)
    if (on) out.rounds.push({ key, ...at, frame })
  }
  for (const { it, s } of has.points) put(`point:${it.id}`, { x: s, y: y(it.h), r: Math.max(LEAST, sym * k * 1.35 + 5) }, lights.points.has(it.id))
  for (const { it, s } of has.boards) {
    const w = Math.min(0.9, 0.2 + it.ways * 0.018)
    put(`board:${it.id}`, { x: s, y: y(it.h), r: Math.max(LEAST, (w * k) / 2 + 5) }, lights.boards.has(it.id), w * k > LEAST * 1.5 ? { w, h: 0.28 } : undefined)
  }
  for (const { it, s, wide: w } of has.assets) put(`asset:${it.id}`, { x: s, y: y(it.h + it.ht / 2), r: (Math.max(w, it.ht) * k) / 2 + 5 }, lights.assets.has(it.id), { w, h: it.ht })
  for (const { o, s } of has.openings) put(`opening:${o.id}`, { x: s, y: y(o.sill + o.height / 2), r: (Math.max(o.width, o.height) * k) / 2 + 5 }, lights.marks.some((t) => t.t === 'opening' && t.id === o.id), { w: o.width, h: o.height })
  const ringed = new Set(out.rounds.map((r) => r.key))
  for (const n of lights.ends) {
    const key = `${n.t === 'b' ? 'board' : 'point'}:${n.id}`
    const at = ringed.has(key) ? undefined : spots.get(key)
    if (at) out.dots.push({ key, x: at.x, y: at.y })
  }
  for (const x of lights.tags) {
    const t = tagAt(p, x.on)
    const at = t && spots.get(`${t.t}:${t.id}`)
    if (at) out.said.push({ key: x.key, x: at.x, y: at.y, clear: ringed.has(`${t.t}:${t.id}`) ? at.r + 2 : at.r - 4, say: x.say })
  }
  for (const x of lights.places) {
    const q = spotOfPlace(p, x)
    const s = by(v(q.x, q.y), q.levelId)
    if (s === undefined) continue
    out.letters.push({ key: x.id, x: s, y: y(q.h), letter: x.letter })
    const say = placeSays(x)
    if (say) out.said.push({ key: x.id, x: s, y: y(q.h), clear: 13, say: [say] })
  }
  return out
}
