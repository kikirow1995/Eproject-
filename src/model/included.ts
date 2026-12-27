// What a price takes in, in words a customer knows: which rooms, how many of what in them, the board and the
// certificate. Worked out from the same lines as the price, so that what has been left out of one is not said in the other.

import { roomForItem, roomNameAt } from '../geom/geom'
import { kindName, pointKind, POINT_GROUPS, type PointGroup } from './catalog'
import type { MatRow } from './materials'
import { inWords } from './ops'
import type { ID, Project, ProposedAt, Quote } from './types'

const GROUP: Record<PointGroup, string> = { Power: 'Sockets and power', Lighting: 'Lights', Control: 'Switches', 'Fire & safety': 'Alarms', 'Data & ELV': 'Data and TV', Equipment: 'Equipment', 'Site & outdoors': 'Outside' }

/** Inside a sentence: Double socket is double socket, and EV charger stays as it is. */
const small = (name: string): string => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name)

/** Things that nobody says one or two of. */
const NOT_COUNTED = /(heating|conditioning|storage)$/i
/** More than one of something: double sockets, light switches, ceiling fans with light, 3-pole switches (fan isolator). */
export function several(name: string): string {
  const [, one, rest = ''] = /^(.*?)( with .*| \(.*|, .*)?$/.exec(name)!
  if (NOT_COUNTED.test(one)) return name
  // one thing or the other: gates or barriers
  if (one.includes(' or ')) return `${one.split(' or ').map(several).join(' or ')}${rest}`
  return `${/(ch|sh|s|x)$/i.test(one) ? `${one}es` : /[^aeiou]y$/i.test(one) ? `${one.slice(0, -1)}ies` : `${one}s`}${rest}`
}
const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/** So many of them. The number is a word where the name begins with one of its own: one 3-pole switch. */
export const count = (n: number, name: string) =>
  NOT_COUNTED.test(name) ? `${small(name)}${n === 1 ? '' : ` in ${n} places`}` : `${(/^\d/.test(name) && WORD[n]) || n} ${n === 1 ? small(name) : several(small(name))}`
/** One name for it, where the tray has two for the same thing. */
export const said = (kind: string): string => (kind === 'hob' ? 'Hob or oven' : kindName(kind).split(' / ')[0])

/** The most rooms that are named one by one. */
const ROOMS = 16
/** Where the work is: the rooms that have something of it in them, storey by storey, or the buildings where that would be too many. */
export function whereIn(p: Pick<Project, 'buildings' | 'points'>, covers?: readonly ID[]): string {
  const only = covers && new Set(covers)
  const at = new Map<ID, Set<ID>>()
  /** Something of it is on the outside of a wall. */
  let out = false
  for (const b of p.buildings) {
    if (b.grounds) continue
    for (const pt of p.points) {
      if (pt.buildingId !== b.id || (only && !(pt.circuitId && only.has(pt.circuitId)))) continue
      const l = b.levels.find((x) => x.id === pt.levelId)
      const room = roomForItem(l, pt)
      if (room) at.set(b.id, (at.get(b.id) ?? new Set()).add(room.id))
      else if (roomNameAt(l, pt)) out = true
    }
  }
  const of = p.buildings.filter((b) => at.has(b.id)).map((b) => ({ name: b.name, rooms: b.levels.flatMap((l) => l.rooms.filter((r) => at.get(b.id)!.has(r.id)).map((r) => r.name.trim())).filter(Boolean) }))
  const all = of.flatMap((b) => b.rooms)
  if (!all.length) return out ? 'Outside' : ''
  if (all.length > ROOMS && of.length > 1) return inWords(of.map((b) => `${b.name} (${b.rooms.length} room${b.rooms.length === 1 ? '' : 's'})`))
  const names = [...new Set(all)]
  return names.length > ROOMS ? `${names.slice(0, ROOMS).join(', ')} and ${names.length - ROOMS} more` : inWords(out ? [...names, 'outside'] : names)
}

/**
 * One line for each sort of thing, with what it is before a colon. `rows`: what is in the price. Where every line is on
 * the page with its own price, only what those lines do not say. Empty where nothing is counted from a drawing.
 */
export function includedIn(detail: Quote['detail'], rows: readonly (Pick<MatRow, 'group' | 'label' | 'qty' | 'kind'> & { off?: boolean })[], rooms = ''): string {
  const on = rows.filter((r) => !r.off && r.qty > 0)
  if (!on.length) return ''
  const out: string[] = []
  if (rooms) out.push(`Rooms: ${rooms}`)
  if (detail !== 'lines') {
    out.push(...sorts(on))
    if (on.some((r) => r.group === 'cable')) out.push(CABLE)
  }
  out.push(TESTED)
  return out.join('\n')
}
const CABLE = 'Cable: all that it takes, run and connected'
const TESTED = 'Testing: everything tested, with the certificate for it'

/** Boards, and then a line for each sort of item. */
function sorts(on: readonly Pick<MatRow, 'group' | 'label' | 'qty' | 'kind'>[]): string[] {
  const out: string[] = []
  const boards = on.filter((r) => r.group === 'board').map((r) => count(r.qty, r.label.replace(' with SPD', ', with surge protection')))
  if (boards.length) out.push(`${boards.length === 1 && on.find((r) => r.group === 'board')!.qty === 1 ? 'Board' : 'Boards'}: ${inWords(boards)}`)
  for (const g of POINT_GROUPS) {
    // two sorts of switch that go by one everyday name are one sort here
    const n = new Map<string, number>()
    for (const r of on) if (r.group === 'item' && pointKind(r.kind ?? '').group === g) n.set(said(r.kind ?? ''), (n.get(said(r.kind ?? '')) ?? 0) + r.qty)
    if (n.size) out.push(`${GROUP[g]}: ${inWords([...n].sort((a, b) => b[1] - a[1]).map(([name, k]) => count(k, name)))}`)
  }
  return out
}

/**
 * The same for work that is only shown on the drawing so far: place by place, since where each thing goes is what has been
 * talked about. One whose number has been changed by hand, or that comes to be something else once it is wired, is said
 * with the rest of its sort instead.
 */
export function proposedIn(detail: Quote['detail'], rows: readonly (Pick<MatRow, 'group' | 'label' | 'qty' | 'kind'> & { off?: boolean })[], at: readonly ProposedAt[]): string {
  const on = rows.filter((r) => !r.off && r.qty > 0)
  if (!on.length) return ''
  const sum = (list: readonly { n: number; kind: string }[], kind: string) => list.reduce((a, x) => a + (x.kind === kind ? x.n : 0), 0)
  const items = on.flatMap((r) => (r.group === 'item' && r.kind ? [{ kind: r.kind, n: r.qty }] : []))
  const placed = at.filter((x) => sum(at, x.kind) === sum(items, x.kind))
  const by = new Map<string, string[]>()
  for (const x of placed) by.set(x.where, [...(by.get(x.where) ?? []), `${count(x.n, said(x.kind))}${x.words ? ` (${x.words})` : ''}`])
  const out = [...by].map(([where, what]) => `${where || 'The work'}: ${inWords(what)}`)
  if (detail !== 'lines') {
    const there = new Set(placed.map((x) => x.kind))
    out.push(...sorts(on.filter((r) => r.group !== 'item' || !there.has(r.kind ?? ''))))
    const fresh = on.reduce((a, r) => a + (r.group === 'device' ? r.qty : 0), 0)
    if (fresh) out.push(`Circuits: ${fresh === 1 ? 'a new circuit' : `${WORD[fresh] ?? fresh} new circuits`} from the board`)
    if (on.some((r) => r.group === 'cable')) out.push(CABLE)
  }
  out.push(TESTED)
  return out.join('\n')
}
