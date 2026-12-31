// The ways of a board: what is on each of them, what it is called, the rooms it serves, and which are spare.

import { roomNameAt } from '../geom/geom'
import { CIRCUIT_TEMPLATES, kindName, type CircuitTemplate } from './catalog'
import type { Board, Circuit, ID, Point, Project } from './types'

/** One line of a board: a circuit, or a way with nothing on it. A spare one has no phase where the board has only one, or where none of its three is used. */
export interface Way {
  way: number
  phase?: Circuit['phase']
  c?: Circuit
}

const PHASES = ['L1', 'L2', 'L3'] as const

/** What a way is called: its number, and on a three-phase board which of its phases. */
export const wayRef = (b: Board, w: { way: number; phase?: Circuit['phase'] }): string => (b.phases === 3 && w.phase && w.phase !== '3P' ? `${w.way}${w.phase}` : String(w.way))

const MAIN: Record<Board['mainType'], string> = { switch: 'main switch', rcd: 'RCD main switch', mcb: 'MCB main', mccb: 'MCCB main', fuse: 'fused main' }
/** The main device of a board in a few words. */
export const mainWords = (b: Board): string => (b.mainRating ? `${b.mainRating} A ${MAIN[b.mainType]}${b.mainType === 'rcd' && b.mainIdn ? `, ${b.mainIdn} mA` : ''}` : '')

/** Every way of a board in order: its circuits, and what is left between and after them. On a three-phase board each phase of a way is a place of its own. */
export function waysOf(p: Project, b: Board): Way[] {
  const at = new Map<number, Circuit[]>()
  for (let way = 1; way <= b.ways; way++) at.set(way, [])
  for (const c of p.circuits) if (c.boardId === b.id) at.set(c.way, [...(at.get(c.way) ?? []), c])
  return [...at.keys()]
    .sort((x, y) => x - y)
    .flatMap((way): Way[] => {
      const on = at.get(way)!
      if (!on.length) return [{ way }]
      const left = b.phases === 3 && way <= b.ways && !on.some((c) => c.phase === '3P') ? PHASES.filter((ph) => !on.some((c) => c.phase === ph)) : []
      return [...on.map((c): Way => ({ way, phase: c.phase, c })), ...left.map((phase): Way => ({ way, phase }))].sort((x, y) => (x.phase ?? '').localeCompare(y.phase ?? ''))
    })
}

/** A line put in to say that a way is blank, by its name: there is nothing on it. */
export const isBlank = (p: Project, c: Circuit): boolean => /^(spare|blank)\b/i.test((c.name ?? '').trim()) && !p.points.some((x) => x.circuitId === c.id)

/** The sorts of circuit there are to start from, in the order somebody would look for them. */
export const SORTS: readonly { title: string; ids: readonly string[] }[] = [
  { title: 'Sockets, lights and alarms', ids: ['ring', 'radial20', 'radial32', 'lights', 'lights10', 'smoke', 'emergency'] },
  { title: 'Kitchen, hot water and heating', ids: ['cooker', 'shower', 'immersion', 'heating', 'heat-pump'] },
  { title: 'Car, solar and battery', ids: ['ev', 'solar', 'battery'] },
  { title: 'Outside', ids: ['outside', 'garden', 'garden-power', 'street', 'site-power'] },
  { title: 'Another board, or a machine', ids: ['submain', 'motor'] },
]

/** What a circuit was started from, as far as can be told: the one of its kind that it is still called after, or else the first of them. */
export function templateOf(c: Pick<Circuit, 'kind' | 'name'>): CircuitTemplate | undefined {
  const same = CIRCUIT_TEMPLATES.filter((t) => t.kind === c.kind)
  return same.find((t) => c.name.toLowerCase().startsWith(t.label.split(/ ?[,—/]/)[0].toLowerCase())) ?? same[0]
}

/** What is on a circuit in each room, the fullest room first. What is in none of them has no name for where it is. */
function byRoom(p: Project, c: Circuit): [string | undefined, Point[]][] {
  const at = new Map<string | undefined, Point[]>()
  for (const pt of p.points) {
    if (pt.circuitId !== c.id) continue
    const l = p.buildings.find((b) => b.id === pt.buildingId)?.levels.find((x) => x.id === pt.levelId)
    const r = roomNameAt(l, pt)
    at.set(r, [...(at.get(r) ?? []), pt])
  }
  return [...at].sort(([a, x], [b, y]) => y.length - x.length || (a && b ? a.localeCompare(b, undefined, { numeric: true }) : a ? -1 : 1))
}
/** The rooms a circuit has something in, the fullest first. */
export const roomsServed = (p: Project, c: Circuit): string[] => byRoom(p, c).flatMap(([r]) => r ?? [])

/** Room by room, all that goes off with a circuit: "2 × Double socket". */
export const worksWhat = (p: Project, c: Circuit): { room: string; what: string[] }[] =>
  byRoom(p, c).map(([room = 'Outside', points]) => {
    const n = new Map<string, number>()
    for (const x of points) {
      const name = x.label?.trim() || kindName(x.kind)
      n.set(name, (n.get(name) ?? 0) + 1)
    }
    return { room, what: [...n].sort((a, b) => b[1] - a[1]).map(([k, many]) => (many > 1 ? `${many} × ${k}` : k)) }
  })

/** A name no circuit of the job has yet: this one, or with the next number that is free. A copy of a second one is a third. */
export function uniqueName(p: Project, name: string): string {
  const taken = new Set(p.circuits.map((c) => c.name.trim().toLowerCase()))
  if (!taken.has(name.trim().toLowerCase())) return name
  const [, base, had] = /^(.*\S) (\d+)$/.exec(name.trim()) ?? [name, name.trim(), '1']
  for (let n = Number(had) + 1; ; n++) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`
}

const and = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : (list[0] ?? ''))
/** Kitchen in the middle of a line is kitchen, but WC stays WC. */
const midLine = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)
/** The same name but for what stands between its words, and its capitals. */
const sameWords = (a: string, b: string) => {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  return plain(a) === plain(b)
}
/** Circuits that are told apart by where they go. A cooker is the cooker, wherever it is. */
const BY_PLACE = new Set<Circuit['kind']>(['ring', 'radial', 'lighting', 'other'])

/** A name saying where a circuit goes: up to three rooms, or else its storeys. Undefined where that would say nothing new. */
export function nameByPlace(p: Project, c: Circuit): string | undefined {
  const rooms = BY_PLACE.has(c.kind) ? roomsServed(p, c) : []
  if (!rooms.length) return undefined
  const what = c.name.split(/,| — /)[0].replace(/ \d+$/, '').trim()
  // it says already, in words of its own
  if (!what || rooms.some((r) => r.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 3 && what.toLowerCase().includes(w)))) return undefined
  const on = new Set(p.points.filter((x) => x.circuitId === c.id).map((x) => x.levelId))
  const storeys = p.buildings.flatMap((b) => b.levels.filter((l) => on.has(l.id)).map((l) => l.name))
  const where = rooms.length <= 3 ? rooms : storeys.length <= 2 ? storeys : []
  if (!where.length) return undefined
  const name = `${what}, ${and(where.map(midLine))}`
  if (sameWords(name, c.name)) return undefined
  return uniqueName({ ...p, circuits: p.circuits.filter((x) => x.id !== c.id) }, name)
}

/** The storey to show a circuit on: the one being looked at if any of it is there, else where most of it is, or its board. */
export function storeyOf(p: Project, circuitId: ID, levelId?: ID): { buildingId: ID; levelId: ID } | undefined {
  const n = new Map<ID, { buildingId: ID; levelId: ID; n: number }>()
  for (const pt of p.points) {
    if (pt.circuitId !== circuitId) continue
    const at = n.get(pt.levelId)
    if (at) at.n++
    else n.set(pt.levelId, { buildingId: pt.buildingId, levelId: pt.levelId, n: 1 })
  }
  const best = (levelId && n.get(levelId)) || [...n.values()].sort((a, b) => b.n - a.n)[0] || p.boards.find((b) => b.id === p.circuits.find((c) => c.id === circuitId)?.boardId)
  return best && { buildingId: best.buildingId, levelId: best.levelId }
}
