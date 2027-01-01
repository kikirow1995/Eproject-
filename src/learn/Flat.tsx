// What a slide looks at that is not a place to stand: a wall from the front, the front of a board, one circuit drawn out, a page of a
// certificate. Each is drawn from the build, to the shape of the room that there is for it, so that it is as large as it can be.

import { useEffect, useId, useState, type ReactNode } from 'react'
import { orderedNodes } from '../elec/network'
import { routeOf } from '../elec/routes'
import { calcCircuit } from '../elec/calc'
import { deviceShort } from '../elec/bs7671'
import { faceOpenings, faceRuns, onFace, toFace, type Frame } from '../model/faces'
import { sideOfRoom, wallsOf } from '../ai/where'
import { kindName, pointKind } from '../model/catalog'
import { circuitOf, findOn, floorsOf, type Look, type Which } from '../model/lessons'
import type { ID, Point, Project, Vec2 } from '../model/types'
import { isBlank, mainWords, waysOf, wayRef } from '../model/ways'
import { BoardSymbol, PointSymbol } from '../plan/symbols'
import { useSignal } from './build'
import { Words, lines } from './draw'

type Of<V extends Look['view']> = Extract<Look, { view: V }>
export type FlatLook = Of<'wall' | 'board' | 'diagram' | 'certificate'>
interface Drawn<V extends Look['view']> {
  p: Project
  look: Of<V>
  on: Which[]
  /** How many times as wide as it is high the room for it is. */
  wide: number
  /** How many pixels wide that is, where somebody is to read it: what would be too small for that is seen in part. Left out, it is seen whole. */
  px?: number
}

export default function Flat({ p, look, on, wide, px }: { p: Project; look: FlatLook; on: Which[]; wide: number; px?: number }) {
  if (look.view === 'board') return <BoardView p={p} look={look} on={on} wide={wide} px={px} />
  if (look.view === 'wall') return <WallView p={p} look={look} on={on} wide={wide} />
  if (look.view === 'diagram') return <DiagramView p={p} look={look} on={on} wide={wide} />
  return <PaperView p={p} look={look} on={on} wide={wide} />
}

const Sheet = ({ x = 0, w, h, label, children }: { x?: number; w: number; h: number; label: string; children: ReactNode }) => (
  <svg className="flat show" viewBox={`${x} 0 ${w} ${h}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
    {children}
  </svg>
)
const ringed = (p: Project, on: Which[], t: string): Set<ID> => new Set(on.flatMap((w) => { const got = findOn(p, w); return typeof got !== 'string' && got.t === t ? [got.id] : [] }))

// ───────────────────────── The front of a board ─────────────────────────

const MOD = 26
const NAME = 104
const ROW = NAME + 108
/** How large the names on it are, the least that one can be read at, in pixels, and what it is brought up to where it would have been less. */
const SAID = 10.5
const [LEAST, GOOD] = [7, 8]
/** The front of a board from one place on it to another, with an end that is not the end of the board fading away. */
const Stretch = ({ from, to, all, children }: { from: number; to: number; all: number; children: ReactNode }) => {
  const id = useId()
  const [a, b] = [14 + from * MOD, 14 + to * MOD]
  return (
    <>
      <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1={a} x2={b}>
        <stop offset={0} stopColor={from > 0 ? '#000' : '#fff'} />
        <stop offset={MOD / (b - a)} stopColor="#fff" />
        <stop offset={1 - MOD / (b - a)} stopColor="#fff" />
        <stop offset={1} stopColor={to < all ? '#000' : '#fff'} />
      </linearGradient>
      <mask id={id} maskUnits="userSpaceOnUse" x={from > 0 ? a : 0} y={0} width={(to < all ? b : b + 14) - (from > 0 ? a : 0)} height={ROW + 16}>
        <rect x={0} y={0} width={all * MOD + 28} height={ROW + 16} fill={`url(#${id}g)`} />
      </mask>
      <g mask={`url(#${id})`}>{children}</g>
    </>
  )
}

function BoardView({ p, look, on, wide, px }: Drawn<'board'>) {
  const k = (look.board ?? '').toLowerCase()
  const b = p.boards.find((x) => x.name.toLowerCase() === k) ?? p.boards.find((x) => k && x.name.toLowerCase().includes(k)) ?? p.boards[0]
  if (!b) return null
  const mine = { ...p, circuits: p.circuits.filter((c) => c.boardId === b.id) }
  const off = new Set((look.off ?? []).flatMap((n) => { const c = n === 'main' ? undefined : circuitOf(mine, n); return c && typeof c !== 'string' ? [c.id] : [] }))
  const mainOff = !!look.off?.includes('main')
  const rings = ringed(p, on, 'circuit')
  const boards = ringed(p, on, 'board')
  // the main switch takes two places, and a device on all three phases takes three
  const parts = [{ w: 2, main: true as const }, ...waysOf(p, b).map((x) => ({ w: x.phase === '3P' ? 3 : 1, ...x, main: false as const }))]
  const places = (some: typeof parts) => some.reduce((n, x) => n + x.w, 0)
  const all = places(parts)
  // in so many rows, with as even a number in each as can be: a device is all in one of them
  const fit = (n: number) => {
    for (let each = Math.ceil(all / n); ; each++) {
      const rows: (typeof parts)[] = [[]]
      for (const x of parts) {
        if (places(rows[rows.length - 1]) + x.w > each) rows.push([])
        rows[rows.length - 1].push(x)
      }
      if (rows.length > n) continue
      const [w, h] = [Math.max(...rows.map(places)) * MOD + 28, rows.length * ROW + 16]
      return { rows, w, h, k: Math.min(wide / w, 1 / h) }
    }
  }
  const best = [1, 2, 3, 4].map(fit).reduce((a, c) => (c.k > a.k * 1.02 ? c : a))
  // all of a large board at once is too small to be read on a phone: then it is what the slide is about, with as much of what is beside it as there is room for
  const small = !!px && best.k * (px / wide) * SAID < LEAST
  const { rows, w, h } = small ? fit(1) : best
  const about = parts.flatMap((x, i) => ((x.main ? mainOff || boards.has(b.id) : x.c && (rings.has(x.c.id) || off.has(x.c.id))) ? [places(parts.slice(0, i)), places(parts.slice(0, i + 1))] : []))
  const [first, last] = about.length ? [Math.min(...about), Math.max(...about)] : [0, 0]
  const seen = small ? Math.min(all, Math.max(last - first + 2, (px * SAID) / GOOD / MOD - 1)) : all
  const from = Math.max(0, Math.min(all, last + 1) - seen)
  const board = (
    <>
      <rect x={3} y={3} width={w - 6} height={h - 6} rx={12} className="sh-body" />
      {rows.map((row, i) => {
        let x = 14
        return (
          <g key={i} transform={`translate(0 ${8 + i * ROW})`}>
            <rect x={8} y={NAME + 26} width={w - 16} height={22} rx={3} fill="var(--edge)" opacity={0.6} />
            {row.map((q, j) => {
              const at = x
              x += q.w * MOD
              const last = q.main ? 'main' : `${q.way}${q.phase ?? ''}${j}`
              return q.main ? <Device key={last} x={at} w={2 * MOD} name={mainWords(b).replace(/^[\d.]+ A /, '').replace(/^\w/, (c) => c.toUpperCase()) || 'Main switch'} rating={b.mainRating ? `${b.mainRating} A` : ''} under="" off={mainOff} locked={mainOff && look.locked} ring={boards.has(b.id)} main /> : <Device key={last} x={at} w={q.w * MOD} name={q.c && !isBlank(p, q.c) ? q.c.name : ''} rating={q.c && !isBlank(p, q.c) ? deviceShort(q.c.ocpd).replace(/^\D+ (?=\S*\d)/, '') : ''} rcd={!!q.c?.rcd} under={wayRef(b, q)} blank={!q.c || isBlank(p, q.c)} off={mainOff || (!!q.c && off.has(q.c.id))} dead={mainOff && !(q.c && off.has(q.c.id))} locked={!mainOff && !!q.c && off.has(q.c.id) && look.locked} ring={!!q.c && rings.has(q.c.id)} />
            })}
          </g>
        )
      })}
    </>
  )
  const label = `The front of ${b.name}`
  if (seen >= all) return <Sheet w={w} h={h} label={label}>{board}</Sheet>
  const [left, right] = [from > 0 ? 14 + from * MOD : 0, from + seen < all ? 14 + (from + seen) * MOD : w]
  return (
    <Sheet x={left} w={right - left} h={h} label={`${label}, in part`}>
      <Stretch from={from} to={from + seen} all={all}>
        {board}
      </Stretch>
    </Sheet>
  )
}

function Device({ x, w, name, rating, under, off, dead, locked, ring, blank, rcd, main }: { x: number; w: number; name: string; rating: string; under: string; off?: boolean; dead?: boolean; locked?: boolean; ring?: boolean; blank?: boolean; rcd?: boolean; main?: boolean }) {
  const mid = x + w / 2
  const top = NAME + 2
  const size = main ? 11.5 : 10.5
  const all = lines(name, NAME - 8, size, w > 30 ? 3 : 2)
  // a switch turned off by itself is off; one that is dead because the main switch is off is still on
  const down = off && !(dead && !main)
  return (
    <g>
      {ring && <rect x={x + 0.5} y={1} width={w - 1} height={ROW - 12} rx={6} fill="var(--lit)" opacity={0.2} />}
      <rect x={x + 1} y={top} width={w - 2} height={74} rx={3} className="sh-back" />
      {blank ? (
        <path d={`M ${x + 6} ${top + 12} V ${top + 62} M ${x + w - 6} ${top + 12} V ${top + 62}`} className="sh-faint" strokeWidth={1.2} />
      ) : (
        <>
          <text x={mid} y={top + 13} textAnchor="middle" className="sh-num" style={{ fontSize: main ? 11 : rating.length > 3 ? 8.2 : 10 }}>
            {rating}
          </text>
          <rect x={mid - (main ? 13 : 7)} y={top + 21} width={main ? 26 : 14} height={40} rx={3} fill="var(--edge)" />
          <rect x={mid - (main ? 13 : 7)} y={down ? top + 40 : top + 21} width={main ? 26 : 14} height={21} rx={3} fill={main ? 'var(--w-red)' : 'var(--dim)'} />
          <rect x={mid - (main ? 13 : 7)} y={down ? top + 21 : top + 43} width={main ? 26 : 14} height={18} rx={2} fill={down ? 'var(--good)' : 'var(--wrong)'} opacity={0.95} />
          <text x={mid} y={(down ? top + 21 : top + 43) + 12} textAnchor="middle" className="sh-white" style={{ fontSize: main ? 9.5 : 7.4, fontWeight: 800 }}>
            {down ? 'Off' : 'On'}
          </text>
          {rcd && <rect x={mid - 4} y={top + 65} width={8} height={5} rx={1.5} fill="var(--lit)" />}
        </>
      )}
      <text x={mid} y={top + 87} textAnchor="middle" className={ring ? '' : 'sh-dim'} style={{ fontSize: 10.5 }}>
        {under}
      </text>
      <g transform={`translate(${mid} ${NAME - 4}) rotate(-90)`} opacity={blank ? 0.6 : 1}>
        {all.map((t, i) => (
          <text key={i} x={0} y={(i - (all.length - 1) / 2) * size * 1.08 + size * 0.35} style={{ fontSize: size, fontWeight: ring ? 800 : 600 }}>
            {t}
          </text>
        ))}
      </g>
      {ring && <rect x={x + 0.5} y={1} width={w - 1} height={ROW - 12} rx={6} fill="none" stroke="var(--lit)" strokeWidth={2.4} />}
      {locked && (
        <g transform={`translate(${mid} ${top + 49})`}>
          {/* over the lever, so that it cannot be put back, with the tag hanging from it */}
          <rect x={main ? -15 : -9} y={-10} width={main ? 30 : 18} height={12} rx={2.5} fill="var(--w-red)" stroke="rgba(0,0,0,.35)" strokeWidth={0.8} />
          <path d="M -4.6 4 V -2.4 A 4.6 4.6 0 0 1 4.6 -2.4 V 4" fill="none" stroke="#c3cad3" strokeWidth={2.6} />
          <rect x={-8.5} y={2} width={17} height={13} rx={3} fill="var(--lit)" stroke="rgba(0,0,0,.4)" strokeWidth={0.8} />
          <path d="M 0 6 V 10.6" stroke="#241a06" strokeWidth={2.4} strokeLinecap="round" />
          <path d="M 5 15 L 9 20" stroke="var(--ink)" strokeWidth={0.9} />
          <g transform="rotate(8 12 19)">
            <rect x={3.5} y={19} width={18} height={22} rx={2} fill="#fff" stroke="var(--wrong)" strokeWidth={1.4} />
            <rect x={3.5} y={19} width={18} height={7} rx={2} fill="var(--wrong)" />
            <path d="M 7 30.5 H 18 M 7 34 H 18 M 7 37.4 H 14" stroke="#4b5563" strokeWidth={1.2} />
          </g>
        </g>
      )}
    </g>
  )
}

// ───────────────────────── One wall, from the front ─────────────────────────

const M = 100
/** Somebody reading a wall wants to know how high things are, and nothing nearer than this is told apart. */
const cm = (n: number) => `${Number(n.toFixed(2))} m`

function WallView({ p, look, on, wide }: Drawn<'wall'>) {
  const at = floorsOf(p, look)
  const got = findOn(p, { t: 'room', name: look.room, floor: look.floor, building: look.building })
  if (typeof at === 'string' || typeof got === 'string') return null
  const found = at.flatMap(({ b, l }) => l.rooms.filter((r) => r.id === got.id).map((r) => ({ b, l, r })))[0]
  const f = found && wallsOf(found.r).filter((x) => sideOfRoom(x) === look.towards).sort((a, c) => c.L - a.L)[0]
  if (!found || !f) return null
  const { b, l } = found
  const H = l.height
  // on this side of the wall, looked at from inside the room: from the left, as it is seen
  const across = (s: number) => (flip ? f.L - s : s)
  const flip = leftFirst(f)
  const here = [...p.points.map((x) => ({ x, board: false as const })), ...p.boards.map((x) => ({ x, board: true as const }))].filter(({ x }) => x.levelId === l.id && onFace(f, x) === 'front' && (x.h ?? 0) < H).map((q) => ({ ...q, s: across(toFace(f, q.x).s), z: q.x.h }))
  const rings = new Set([...ringed(p, on, 'point'), ...ringed(p, on, 'board')])
  const circuits = ringed(p, on, 'circuit')
  const lit = here.filter((q) => rings.has(q.x.id))
  // as much of the wall as goes in, with what is ringed in the middle of it
  const tall = H + 0.5
  const span = lit.length ? [Math.min(...lit.map((q) => q.s)), Math.max(...lit.map((q) => q.s))] : [0, f.L]
  const seen = Math.min(f.L + 0.5, Math.max(tall * wide, lit.length ? span[1] - span[0] + 1.6 : 0))
  const mid = (span[0] + span[1]) / 2
  const x0 = Math.max(-0.25, Math.min(f.L + 0.25 - seen, mid - seen / 2))
  const X = (s: number) => (s - x0) * M
  const Y = (z: number) => (H + 0.2 - z) * M
  // the cables in it: those of what is asked for, or else those of everything on it
  const want = circuits.size ? circuits : new Set((lit.length ? lit : here).flatMap((q) => ('circuitId' in q.x && q.x.circuitId ? [q.x.circuitId] : [])))
  const runs = p.cables.flatMap((c) => {
    const of = p.circuits.find((x) => x.id === c.circuitId)
    return of && want.has(of.id) ? faceRuns(routeOf(p, c, of).path, b, l, f).map((r, i) => ({ key: `${c.id}${i}`, colour: of.color, pts: r.pts })) : []
  })
  const size = (kind: string) => (/socket2|twin/.test(kind) ? 0.146 : 0.086)
  const band = here.filter((q) => q.board || pointKind((q.x as Point).kind).mount === 'wall')
  const inTheWay: { a: number; b: number; top: number; low: number; of?: ID }[] = [
    ...faceOpenings(l, f).map(({ o, s }) => ({ a: X(across(s) - o.width / 2), b: X(across(s) + o.width / 2), top: Y(o.sill + o.height), low: Y(o.sill) })),
    ...here.map((q) => ({ a: X(q.s) - 18, b: X(q.s) + 18, top: Y(q.z) - 18, low: Y(q.z) + 18, of: q.x.id })),
  ]
  // how high something is, written to one side of it: as near as there is room for that, and not over a door, what else is there or the end of the wall
  const heights = lit.slice(0, 3).map((q) => {
    const words = cm(q.z)
    const long = words.length * 10.4 + 10
    const spot = [34, -34, 54, -54, 80, -80, 110, -110]
      .map((d) => {
        const x = X(q.s) + d
        const [a, b] = d > 0 ? [x - 6, x + long] : [x - long, x + 6]
        const over = inTheWay.filter((w) => w.of !== q.x.id && w.a < b && w.b > a && w.top < Y(0) && w.low > Y(q.z)).length + [X(0), X(f.L)].filter((e) => a < e && b > e).length
        return { x, d, a, b, bad: over + (a < 2 || b > seen * M - 2 ? 5 : 0) + Math.abs(d) / 1000 }
      })
      .reduce((m, c) => (c.bad < m.bad ? c : m))
    inTheWay.push({ a: spot.a, b: spot.b, top: Y(q.z), low: Y(0) })
    return { q, words, ...spot }
  })
  return (
    <Sheet w={seen * M} h={tall * M} label={`The ${look.towards} wall of the ${look.room}`}>
      <rect x={X(0)} y={Y(H)} width={f.L * M} height={H * M} fill="var(--body)" stroke="var(--edge)" strokeWidth={3} />
      <path d={`M 0 ${Y(0)} H ${seen * M}`} stroke="var(--ink)" strokeWidth={4} />
      {look.zones && (
        <g fill="var(--good)" opacity={0.28}>
          <rect x={X(0)} y={Y(H)} width={f.L * M} height={15} />
          <rect x={X(0)} y={Y(H)} width={15} height={H * M} />
          <rect x={X(f.L) - 15} y={Y(H)} width={15} height={H * M} />
          {band.map((q) => {
            const [w, h] = q.board ? [0.4, 0.26] : [size((q.x as Point).kind), 0.086]
            return (
              <g key={q.x.id}>
                <rect x={X(q.s - w / 2)} y={Y(H)} width={w * M} height={H * M} />
                <rect x={X(0)} y={Y(q.z + h / 2)} width={f.L * M} height={h * M} />
              </g>
            )
          })}
        </g>
      )}
      {faceOpenings(l, f).map(({ o, s }) => {
        const c = across(s)
        const door = o.kind !== 'window'
        return (
          <g key={o.id}>
            <rect x={X(c - o.width / 2)} y={Y(o.sill + o.height)} width={o.width * M} height={o.height * M} fill={o.kind === 'gap' ? 'var(--back)' : door ? 'var(--back)' : '#7db7e8'} fillOpacity={door ? 1 : 0.35} stroke="var(--dim)" strokeWidth={4} />
            {o.kind === 'door' && <circle cx={X(c + o.width / 2 - 0.09)} cy={Y(o.sill + 1)} r={4} fill="var(--dim)" />}
            {!door && <path d={`M ${X(c)} ${Y(o.sill + o.height)} V ${Y(o.sill)}`} stroke="var(--dim)" strokeWidth={3} />}
          </g>
        )
      })}
      {runs.map((r) => (
        <polyline key={r.key} points={r.pts.map((q) => `${X(across(q.s))},${Y(Math.max(-0.12, Math.min(H + 0.12, q.z)))}`).join(' ')} fill="none" stroke={r.colour} strokeWidth={4.4} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {here.map((q) => {
        const on = rings.has(q.x.id)
        const pt = q.board ? undefined : (q.x as Point)
        const colour = pt ? (p.circuits.find((c) => c.id === pt.circuitId)?.color ?? 'var(--ink)') : 'var(--ink)'
        return (
          <g key={q.x.id} transform={`translate(${X(q.s)} ${Y(q.z)})`} style={{ ['--plan-bg' as string]: 'var(--back)' }}>
            <circle r={q.board ? 25 : 15} fill="var(--back)" />
            {q.board ? (
              <g transform="scale(17)">
                <BoardSymbol />
              </g>
            ) : (
              <g transform="scale(11)">
                <PointSymbol kind={pt!.kind} color={colour} />
              </g>
            )}
            {on && <circle r={q.board ? 32 : 21} fill="none" stroke="var(--lit)" strokeWidth={4} />}
          </g>
        )
      })}
      {heights.map(({ q, words, x, d }) => (
        <g key={q.x.id}>
          {Math.abs(d) > 40 && <path d={`M ${X(q.s) + Math.sign(d) * 24} ${Y(q.z)} H ${x}`} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="4 4" />}
          <path d={`M ${x} ${Y(q.z)} V ${Y(0)} M ${x - 6} ${Y(q.z)} h 12 M ${x - 6} ${Y(0)} h 12`} stroke="var(--ink)" strokeWidth={2} />
          <text x={x + (d > 0 ? 8 : -8)} y={Y(q.z / 2) + 6} textAnchor={d > 0 ? 'start' : 'end'} className="sh-num over-line" style={{ fontSize: 17 }}>
            {words}
          </text>
        </g>
      ))}
      {look.zones && (
        <text x={Math.max(X(0) + 24, 20)} y={Y(H) + 29} className="over-line" style={{ fontSize: 15 }}>
          150 mm at the top and in the corners
        </text>
      )}
    </Sheet>
  )
}
/** Whether how far along a wall runs from right to left as somebody in the room sees it. */
const leftFirst = (f: Frame): boolean => f.d.x * -f.n.y + f.d.y * f.n.x > 0

// ───────────────────────── One circuit, drawn out ─────────────────────────

function DiagramView({ p, look, on, wide }: Drawn<'diagram'>) {
  const c = circuitOf(p, look.circuit)
  if (typeof c === 'string') return null
  const g = calcCircuit(p, c).graph
  const { order, closing } = orderedNodes(g)
  if (!order.length) return null
  const lit = new Set([...ringed(p, on, 'point'), ...ringed(p, on, 'board')])
  const up = new Map(order.map((o) => [o.node, o.parent]))
  const back = (n: number): number[] => (n < 0 ? [] : [n, ...back(up.get(n) ?? -1)])
  // a ring is drawn as one: all that is on the way round it, and what is off it on the inside
  const close = closing.map((i) => g.edges[i]).find((e) => up.has(e.a) && up.has(e.b))
  const round = close ? [...back(close.a).reverse(), ...back(close.b).filter((n) => n !== order[0].node)] : []
  const spots = round.length > 2 ? aRing(round, order, up, wide) : aRow(order, wide)
  const { at, w, h } = spots
  const joined = [...order.filter((o) => o.parent >= 0).map((o): [number, number] => [o.parent, o.node]), ...(close ? [[close.a, close.b] as [number, number]] : [])]
  return (
    <Sheet w={w} h={h} label={`${c.name}, drawn out`}>
      {joined.map(([a, b]) => (
        <path key={`${a}.${b}`} d={spots.way(a, b)} fill="none" stroke={c.color} strokeWidth={3.4} strokeLinejoin="round" />
      ))}
      {order.map(({ node }) => {
        const q = at.get(node)
        const ref = g.refs[node]
        if (!q) return null
        const board = ref.t === 'b'
        const pt = board ? undefined : p.points.find((x) => x.id === ref.id)
        const name = board ? (p.boards.find((x) => x.id === ref.id)?.name ?? '') : (pt?.label ?? kindName(pt?.kind ?? ''))
        const ring = lit.has(ref.id)
        const size = ring ? 12 : 11
        // the third line of a long name goes under the other two, and not up over what it is the name of
        const low = lines(name, spots.cell - 3, size, spots.most).length > 2 ? 7 : 0
        return (
          <g key={node}>
            {ring && <circle cx={q.x} cy={q.y} r={19} fill="var(--lit)" opacity={0.25} />}
            <circle cx={q.x} cy={q.y} r={14} fill="var(--back)" stroke={ring ? 'var(--lit)' : 'none'} strokeWidth={3} />
            <g transform={`translate(${q.x} ${q.y}) scale(${board ? 9 : 9.5})`} style={{ ['--plan-bg' as string]: 'var(--back)' }}>
              {board ? <BoardSymbol /> : <PointSymbol kind={pt?.kind ?? 'socket1'} color={ring ? 'var(--lit)' : c.color} />}
            </g>
            <Words x={q.x} y={q.y + (q.over ? -28 : 28 + low)} wide={spots.cell - 3} size={size} most={spots.most} cls="over-line">
              {name}
            </Words>
          </g>
        )
      })}
    </Sheet>
  )
}
interface Spots {
  at: Map<number, Vec2 & { over?: boolean }>
  w: number
  h: number
  cell: number
  /** How many lines there is room for in the name of each. */
  most: number
  way(a: number, b: number): string
}
/** One after another, back and forth, in as many rows as are seen best in the room there is. */
function aRow(order: { node: number; parent: number }[], wide: number): Spots {
  const nodes = order.map((o) => o.node)
  const [cw, ch, side] = [78, 74, 6]
  const spot = (i: number, cols: number): [number, number] => {
    const row = Math.floor(i / cols)
    return [row % 2 ? cols - 1 - (i % cols) : i % cols, row]
  }
  // one that is fed from further back, and is not right under it or beside it: the line to it goes over the names of others
  const crosses = (o: { parent: number }, i: number, cols: number) => {
    const from = nodes.indexOf(o.parent)
    if (from < 0 || from === i - 1) return false
    const [[x, y], [u, v]] = [spot(i, cols), spot(from, cols)]
    return Math.abs(x - u) + Math.abs(y - v) !== 1
  }
  const seen = (cols: number) => Math.min(wide / (cols * cw), 1 / (Math.ceil(nodes.length / cols) * ch)) * 0.96 ** order.filter((o, i) => crosses(o, i, cols)).length
  const cols = Array.from({ length: Math.min(nodes.length, 12) }, (_, i) => i + 1).reduce((a, n) => (seen(n) > seen(a) * 1.001 ? n : a), 1)
  const at = new Map(nodes.map((n, i) => {
    const [col, row] = spot(i, cols)
    return [n, { x: side + (col + 0.5) * cw, y: row * ch + 26 }]
  }))
  return {
    at,
    w: cols * cw + 2 * side,
    h: Math.ceil(nodes.length / cols) * ch + 4,
    cell: cw,
    most: 3,
    way(a, b) {
      const [q, r] = [at.get(a)!, at.get(b)!]
      const near = Math.abs(nodes.indexOf(a) - nodes.indexOf(b)) === 1
      // down to the next row it goes round the side of the name that is under the first of them
      if (near && q.y !== r.y) return `M ${q.x} ${q.y} H ${q.x + (nodes.indexOf(a) % (2 * cols) < cols ? 1 : -1) * (cw / 2 + 2)} V ${r.y} H ${r.x}`
      // and to what is further on and right under it, beside the name
      if (q.x === r.x) return `M ${q.x} ${q.y} C ${q.x + cw * 0.64} ${q.y + 16}, ${r.x + cw * 0.64} ${r.y - 16}, ${r.x} ${r.y}`
      // one that goes off to the side of the run bows out over what is between the two
      return near ? `M ${q.x} ${q.y} L ${r.x} ${r.y}` : `M ${q.x} ${q.y} C ${q.x} ${q.y - 22}, ${r.x} ${r.y - 22}, ${r.x} ${r.y}`
    },
  }
}
/** All the way round, from the board and back to it. */
function aRing(round: number[], order: { node: number; parent: number }[], up: Map<number, number>, wide: number): Spots {
  const n = round.length - 1
  const cell = 74
  // as many of them down the far end of it as has the whole of it seen the largest
  const best = [0, 1, 2, 3, 4]
    .filter((side) => side < n - 1)
    .map((side) => {
      const [w, h] = [(Math.ceil((n - side) / 2) + (side ? 1.75 : 1.2)) * cell, Math.max(190, 88 + (side + 1) * 54)]
      return { side, w, h, k: Math.min(wide / w, 1 / h) }
    })
    .reduce((a, c) => (c.k > a.k * 1.02 ? c : a))
  const { side, w } = best
  const h = Math.max(best.h, Math.min(340, w / wide))
  const top = Math.ceil((n - side) / 2)
  const low = n - side - top
  const [y0, y1] = [44, h - 44]
  const at = new Map<number, Vec2 & { over?: boolean }>([[round[0], { x: 34, y: h / 2 }]])
  const along = (i: number, of: number) => cell * 0.95 + ((w - cell * (side ? 1.75 : 1.35)) * (i + 0.5)) / of
  round.slice(1).forEach((node, i) => {
    if (i < top) at.set(node, { x: along(i, top), y: y0, over: true })
    else if (i < top + side) at.set(node, { x: w - 38, y: y0 + ((y1 - y0) * (i - top + 1)) / (side + 1) - 6 })
    else at.set(node, { x: along(low - 1 - (i - top - side), low), y: y1 })
  })
  // what is fed from one that is on it hangs in the middle, by the one that it comes from
  for (const o of order) {
    if (at.has(o.node)) continue
    const from = at.get(up.get(o.node)!)
    if (!from) continue
    const same = [...at.values()].filter((q) => Math.abs(q.y - h / 2) < 30 && Math.abs(q.x - from.x) < 40).length
    at.set(o.node, { x: Math.min(w - (side ? 112 : 60), from.x + 16 + same * 60), y: h / 2 + (from.y < h / 2 ? -8 : 8) })
  }
  const loop = new Set(round)
  return {
    at,
    w,
    h,
    cell,
    most: 2,
    way(a, b) {
      const [q, r] = [at.get(a), at.get(b)]
      if (!q || !r) return ''
      if (!loop.has(a) || !loop.has(b) || q.y === r.y) return `M ${q.x} ${q.y} L ${r.x} ${r.y}`
      // round the end of it
      const end = Math.max(q.x, r.x) > w - 60 || Math.min(q.x, r.x) > w / 2 ? Math.max(q.x, r.x, w - 38) : 34
      return `M ${q.x} ${q.y} L ${end} ${q.y} L ${end} ${r.y} L ${r.x} ${r.y}`
    },
  }
}

// ───────────────────────── A page of a certificate ─────────────────────────

interface Spot {
  x: number
  y: number
  w: number
  h: number
}
interface Page {
  src: string
  size: { w: number; h: number }
  /** Where on it the words are, in points. */
  hits: Spot[]
}
/** All that has been made of the certificates on a build: each once, however many slides are about it. One that failed has another go the next time. */
const made = new WeakMap<Project, Map<string, Promise<unknown>>>()
function once<T>(p: Project, key: string, make: () => Promise<T>): Promise<T> {
  const mine = made.get(p) ?? new Map<string, Promise<unknown>>()
  made.set(p, mine)
  const got = (mine.get(key) as Promise<T> | undefined) ?? make()
  mine.set(key, got)
  got.catch(() => mine.delete(key))
  return got
}

/** The page of a certificate that a slide shows. A lesson with one in it has it made as soon as it is opened: it takes a moment, and a signal the first time. */
export const pageOf = (p: Project, { form, find, read = [] }: Omit<Drawn<'certificate'>['look'], 'view'>): Promise<Page | undefined> =>
  once(p, JSON.stringify([form, find, read]), async () => {
    const [{ pdfFile }, { openPdf }, { formOf }, { defaultSettings }] = await Promise.all([import('../certs/pdf'), import('../platform/pdf'), import('../certs/forms'), import('../model/store')])
    const cert = p.certificates.find((c) => c.formId === form)
    const def = cert && formOf(cert)
    if (!cert || !def) return undefined
    // the job is a made-up one, and so is whoever did it: nothing of the firm of whoever is learning goes on it
    const pdf = await openPdf(await once(p, form, async () => (await pdfFile(cert, def, p, defaultSettings())).blob))
    try {
      const plain = (x: string) => x.toLowerCase().replace(/\s+/g, ' ')
      const number = (x: string) => Number(/\d+(\.\d+)?/.exec(x)?.[0] ?? NaN)
      const key = find && plain(find).trim()
      let [at, hits]: [number, Spot[]] = [key ? pdf.pages : 1, []]
      /** What is on it on one line, or else over the lines of a narrow box, which come one after another. */
      const on = (words: Awaited<ReturnType<typeof pdf.words>>, over: boolean) => {
        if (!key || !over) return words.filter((w) => !!key && plain(w.s).includes(key))
        const starts: number[] = []
        const all = words.reduce((said, w) => (starts.push(said.length), `${said}${plain(w.s).trim()} `), '')
        const from = all.indexOf(key)
        return from < 0 ? [] : words.filter((_, i) => starts[i] < from + key.length && (starts[i + 1] ?? all.length) > from)
      }
      let over = !!key
      for (let n = 1; over && n <= pdf.pages; n++) over = !on(await pdf.words(n), false).length
      for (let n = 1; key && n <= pdf.pages; n++) {
        const words = await pdf.words(n)
        const found = on(words, over)
        if (!found.length) continue
        if (!hits.length) [at, hits] = [n, found.slice(0, 3)]
        // a circuit is written down on more pages than one, and what it read is on one of them
        const rows = found.map((q) => words.filter((w) => w.x > q.x + q.w && Math.abs(w.y + w.h / 2 - q.y - q.h / 2) < 5))
        const readings = rows.map((row) => read.flatMap((x) => row.find((w) => number(w.s) === number(x)) ?? [])).find((x) => x.length === read.length)
        if (!readings) continue
        if (readings.length) [at, hits] = [n, readings]
        break
      }
      const src = await once(p, `${form} ${at}`, async () => (await pdf.page(at, 2400)).data)
      return { src, size: await pdf.size(at), hits: hits.map(({ x, y, w, h }) => ({ x, y, w, h })) }
    } finally {
      pdf.close()
    }
  })
/** What of it is seen, in points: near enough to be read on a phone, so half the width of the page, or all of it where there is nothing to look for. */
function partOf({ size, hits }: Page, wide: number): Spot {
  if (!hits.length) return { x: 0, y: 0, w: size.w, h: Math.min(size.h, size.w / wide) }
  const row = hits.filter((q) => Math.abs(q.y - hits[0].y) < 5)
  const [a, b] = [Math.min(...row.map((q) => q.x)), Math.max(...row.map((q) => q.x + q.w))]
  const w = Math.min(size.w, Math.max(300, b - a + 60))
  const h = Math.min(size.h, w / wide)
  return { x: Math.max(0, Math.min(size.w - w, (a + b) / 2 - w / 2)), y: Math.max(0, Math.min(size.h - h, hits[0].y - h * 0.4)), w, h }
}

function PaperView({ p, look, wide }: Drawn<'certificate'>) {
  const [page, setPage] = useState<Page | 'none'>()
  const signal = useSignal()
  const { find } = look
  useEffect(() => {
    let gone = false
    pageOf(p, look).then(
      (x) => !gone && setPage(x ?? 'none'),
      () => !gone && setPage('none'),
    )
    return () => void (gone = true)
  }, [p, look, signal])
  if (!page) return <div className="flat-wait" />
  if (page === 'none') return <div className="flat-wait">The certificate could not be drawn here.</div>
  return <PageAt page={page} box={partOf(page, wide)} label={`A page of the certificate${find ? `, at ${find}` : ''}`} />
}

/** A piece of a page, with what is looked for ringed. The picture is of the whole of it, moved so that the piece is what is seen. */
const PageAt = ({ page: { src, size, hits }, box, label }: { page: Page; box: Spot; label: string }) => (
  <svg className="flat paper show" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label={label} preserveAspectRatio="xMidYMin slice">
    <image href={src} x={0} y={0} width={size.w} height={size.h} />
    {hits.map((m, i) => (
      <rect key={i} x={m.x - 5} y={m.y - 2} width={m.w + 10} height={m.h + 4} rx={4} fill="rgba(255,178,36,.2)" stroke="#e08a00" strokeWidth={1.8} />
    ))}
  </svg>
)
