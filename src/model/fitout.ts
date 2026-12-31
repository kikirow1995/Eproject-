// What whoever furnishes a room asks again and again: what is there already, which wall is nearest the light, a row of units along a wall,
// chairs round a table, curtains at the windows, and as many of a set as go in rows on the floor. The rooms themselves are in furnish.ts
// and workrooms.ts.

import { bbox, v } from '../geom/geom'
import type { Ask, Model, Place, Space, Stood, Wanted } from './space'
import { onThing } from './stand'
import type { Asset, ID, Room, RoomType, Vec2 } from './types'

// ───────────────────────── What is there already ─────────────────────────

/** What a thing is for, by what it is called: one that somebody has put in and named counts as well as one out of the library. The first that fits. */
const SORTS: [string, RegExp][] = [
  ['tvunit', /\btv unit|media wall/i],
  ['tv', /\btv\b|television/i],
  ['sofa', /\bsofa\b|settee|chesterfield|chaise/i],
  ['armchair', /armchair|wing chair|recliner|tub chair|swivel chair, round|rocking chair/i],
  ['coffee', /coffee table|nest of tables/i],
  ['rug', /^rug\b/i],
  ['mat', /\bmat\b/i],
  ['dining', /dining table|dining set|breakfast table|canteen table/i],
  ['meeting', /meeting table/i],
  ['officechair', /office chair|executive chair/i],
  ['chair', /\bchair\b/i],
  ['bedside', /bedside table/i],
  ['side', /side table/i],
  ['lamp', /\blamp\b/i],
  ['bed', /^(?!dog|raised|flowers|privacy).*\bbed\b|\bcot\b|\bcrib\b/i],
  ['wardrobe', /wardrobe|clothes rail/i],
  ['chest', /chest of/i],
  ['dressing', /dressing table/i],
  ['worktop', /^worktop/i],
  ['wallunit', /kitchen wall unit/i],
  ['sink', /\bsink\b/i],
  ['unit', /kitchen (base|drawers|tall|island)/i],
  ['microwave', /microwave/i],
  // what stands on a worktop and does one thing is no cooker
  ['cooker', /^(?!slow|rice|multi|mini).*(cooker(?! hood)|\boven\b|\bhob\b(?!, plug)|\brange\b)/i],
  ['fridge', /fridge/i],
  ['freezer', /freezer/i],
  ['washer', /washing machine|\bwasher[- ]dryer/i],
  ['dryer', /tumble dryer/i],
  ['dishwasher', /dishwasher/i],
  ['kettle', /\bkettle\b(?! lead)/i],
  ['toaster', /toaster/i],
  ['wc', /toilet, |^toilet$|^wc$|toilet cubicle/i],
  ['basin', /\bbasin\b|vanity/i],
  ['shower', /shower (enclosure|tray|cubicle|screen)|shower, walk|shower bath/i],
  ['bath', /^(?!bird).*\bbath\b(?! (mat|lift))/i],
  ['desk', /^(?!fan|telephone|mixing).*\bdesk\b(?! (lamp|phone|drawers|screen))/i],
  ['computer', /computer|\blaptop\b(?! charger)|^(?!baby|patient|blood).*\bmonitors?\b/i],
  ['bookcase', /^(?!speaker).*(bookcase|shelves|shelf)/i],
  ['cabinet', /filing cabinet|side filer|office cupboard/i],
  ['console', /console table|shoe cupboard|hall seat|shoe rack/i],
  ['hooks', /coat (hooks|stand)|coats? on/i],
  ['car', /^(car|van)\b(?! lift)/i],
  ['bench', /workbench/i],
  ['racking', /shelving|racking/i],
  ['garden', /garden (table|sofa|bench)|picnic table|café table/i],
  ['curtain', /curtain|blind|shutter/i],
  ['picture', /^pictures?\b(?! light)/i],
  ['mirror', /\bmirror\b(?! ball)/i],
  ['plant', /^plant\b|planter|^pot\b/i],
  ['bin', /^(?!bread|dump|compost).*\bbin\b(?! store)/i],
  ['roll', /toilet roll/i],
]
/** "Pillar drill, floor standing" is a pillar drill. */
const said = (name: string) => name.split(',')[0].trim().toLowerCase()
export const sortOf = (name: string): string | undefined => SORTS.find(([, is]) => is.test(name))?.[0]

/** A room that is being furnished, with what is asked of it again and again. */
export class Doing {
  constructor(
    readonly s: Space,
    /** Somebody lives there. */
    readonly home: boolean,
    /** Every room of the building. */
    readonly rooms: readonly Room[],
  ) {}

  /** One off the shelf, unless there is one of the same in the room already, whoever put that in: asked for twice, a room is not furnished twice. */
  t = (id: ID): Model | undefined => {
    const t = this.s.thing(id)
    return t && this.s.had.some((a) => a.lib === id || said(a.name) === said(t.name)) ? undefined : t
  }
  /** One of which there may be several, that have been counted. */
  any = (id: ID): Model | undefined => this.s.thing(id)
  had = (sort: string): Asset[] => this.s.had.filter((a) => sortOf(a.name) === sort)
  /** One that is there already, for the rest to go round it: a table that somebody put in by itself has its chairs to come. */
  there = (sort: string): Stood | undefined => ((a) => a && { a, t: a.lib ? this.s.thing(a.lib) : undefined })(this.had(sort)[0])
  /** Whether there is a seat at something already. */
  satAt = (a: Asset): boolean => this.s.had.some((x) => x.id !== a.id && /\b(chairs?|stools?|bench)\b/i.test(x.name) && ((q) => Math.abs(q.x) < a.w / 2 + 0.9 && Math.abs(q.y) < a.d / 2 + 0.9)(onThing(a, x)))
  /** How many more of a sort there are to be for there to be so many in all. */
  more = (sort: string, n = 1): number => Math.max(0, n - this.had(sort).length)
  /** What was to be there and would not go in. */
  miss(what: string) {
    if (!this.s.left.includes(what)) this.s.left.push(what)
  }
  other = (type: RoomType): boolean => this.rooms.some((r) => r.type === type && r !== this.s.r)
  called = (words: RegExp): boolean => words.test(this.s.r.name)

  /** How far a place is from the door that is come in by, and from the nearest window. */
  toDoor = (q: Vec2): number => (this.s.doors[0] ? Math.hypot(q.x - this.s.doors[0].at.x, q.y - this.s.doors[0].at.y) : 3)
  toWindow = (q: Vec2): number => Math.min(9, ...this.s.windows.map((w) => Math.hypot(q.x - w.at.x, q.y - w.at.y)))
  /** How far it is from the nearest of these that are wired. */
  toPoint = (q: Vec2, ...kinds: string[]): number => Math.min(9, ...this.s.has(kinds).map((x) => Math.hypot(q.x - x.x, q.y - x.y)))
  /** Into a corner, which is where most things are least in the way. */
  corner = (x: Place): number => (Math.min(x.left, x.right) < 0.03 ? 1 : 0)
  /** The windows that something against a wall would stand under. */
  under = (x: Place, w: number): boolean => this.s.windows.some((o) => o.side === x.side && Math.abs(o.s - x.s) < (o.o.width + w) / 2 - 0.05)

  /** Beside something, with its back in line with the back of that: on its left hand or its right, as it looks. */
  beside(t: Model | undefined, base: Stood | undefined, hand: 1 | -1, ask: Ask = {}, gap = 0.03): Stood | undefined {
    if (!t || !base) return undefined
    const [w, d] = [ask.size?.w ?? t.spec.w, ask.size?.d ?? t.spec.d]
    return this.s.tryAt(t, { ...this.s.on(base.a, hand * (base.a.w / 2 + gap + w / 2), (d - base.a.d) / 2), angle: base.a.angle }, { front: 0, ...ask })
  }
  /** On the wall over something that stands against it. */
  over(t: Model | undefined, base: Stood | undefined, gap = 0.3): Stood | undefined {
    const at = base && this.s.behind(base.a)
    if (!t || !at) return undefined
    return this.s.hang(t, at.side, at.s, { h: Math.max(t.spec.h ?? 1, base.a.h + base.a.ht + gap) })
  }
  /** On the wall wherever there is most of it with nothing on it. */
  onWall(t: Model | undefined, score: (x: Place) => number | undefined = () => 0): Stood | undefined {
    return this.s.against(t, { front: 0 }, (x) => {
      const n = score(x)
      return n === undefined ? undefined : n + Math.min(1, x.left, x.right) * 0.8
    })
  }

  // ── What most rooms have ──

  /** Chairs up to a table, facing it and part of the way in under it: on its long sides first, and what are over at its ends. */
  chairs(t: Model | undefined, table: Stood | undefined, n: number, { round, tuck = 0.15 }: { round?: boolean; tuck?: number } = {}): number {
    if (!t || !table) return 0
    const { w, d } = table.a
    const seats: { x: number; y: number; turn: number }[] = []
    if (round)
      for (let i = 0; i < n; i++) {
        const k = (i / n) * 2 * Math.PI + Math.PI / n
        const r = w / 2 + t.spec.d / 2 - tuck
        seats.push({ x: Math.sin(k) * r, y: Math.cos(k) * r, turn: Math.PI - k })
      }
    else {
      const each = Math.max(1, Math.min(Math.floor((w - 0.06) / (t.spec.w + 0.08)), Math.floor(n / 2)))
      const out = d / 2 + t.spec.d / 2 - tuck
      for (let i = 0; i < each; i++) for (const k of [1, -1]) seats.push({ x: ((i + 0.5) / each - 0.5) * w, y: k * out, turn: k > 0 ? Math.PI : 0 })
      for (const k of [1, -1]) seats.push({ x: k * (w / 2 + t.spec.d / 2 - tuck), y: 0, turn: (k * Math.PI) / 2 })
    }
    let put = 0
    for (const q of seats) if (put < n && this.s.tryAt(t, { ...this.s.on(table.a, q.x, q.y), angle: table.a.angle + q.turn }, { front: 0, not: new Set([table.a.id]) })) put++
    return put
  }

  /** Curtains or a blind at each window, as wide as that is, and no longer than what stands under it leaves room for. `t`: these ones, and not the plain ones that there are for each width. `side`: only on the sides of the room that it says yes to. */
  dress(how: 'curtains' | 'blinds', { t: own, side: only, ...ask }: Ask & { t?: Model; side?: (i: number) => boolean } = {}) {
    const { s } = this
    for (const { o, side, s: at } of s.windows) {
      if (only && !only(side)) continue
      if (o.width < 0.4 || o.width > 5 || o.sill > 1.5 || o.style === 'shopfront' || o.style === 'bay' || o.style === 'bow') continue
      if (this.had('curtain').some((a) => Math.hypot(a.x - o.x, a.y - o.y) < o.width / 2 + 0.3)) continue
      const head = Math.min(s.l.height - 0.04, o.sill + o.height + (how === 'curtains' ? 0.12 : 0.05))
      const room = (lo: number, d: number) => s.lengths({ d, lo, hi: head, glass: false }).find((x) => x.side === side && x.from < at - o.width / 2 + 0.05 && x.to > at + o.width / 2 - 0.05)
      const wide = (x: { from: number; to: number }, over: number) => 2 * Math.min(o.width / 2 + over, at - x.from, x.to - at)
      if (how === 'blinds') {
        // one of slats is let down to the sill with the light let in between them
        const lo = head - (/roller|roman/i.test(own?.name ?? 'roller') ? Math.min(0.78, o.height * 0.42) : o.height + 0.1)
        const x = room(lo, own?.spec.d ?? 0.06)
        if (x) s.hang(own ?? this.any(o.width < 0.9 ? 'blind-roller-600' : o.width < 1.5 ? 'blind-roller-1200' : 'blind-roller-1800'), side, at, { ...ask, h: lo, size: { w: wide(x, 0.05), ht: head - lo }, glass: false })
        continue
      }
      // down to the floor, or to just over whatever is under the window
      const foot = [0.02, ...[0.55, 0.7, 0.85, 0.95, 1.05].filter((h) => h <= o.sill + 0.02)].find((lo) => room(lo, 0.122))
      const x = foot === undefined ? undefined : room(foot, 0.122)
      if (foot === undefined || !x) continue
      const w = wide(x, 0.2)
      const long = head - foot > 1.75
      const t = own ?? this.any(long ? (w < 1.5 ? 'curtains-1200' : w < 2.1 ? 'curtains-1800' : w < 2.7 ? 'curtains-2400' : 'curtains-3000') : w < 1.5 ? 'curtains-short-1200' : 'curtains-short-1800')
      s.hang(t, side, at, { ...ask, h: foot, size: { w, ht: head - foot }, glass: false })
    }
  }

  /** A plant in a corner with light in it. */
  plant(id = 'plant-tall') {
    if (this.more('plant')) this.s.against(this.t(id), { front: 0 }, (x) => (this.corner(x) ? 2 - this.toWindow(x) * 0.5 + Math.min(1, this.toDoor(x) * 0.3) : undefined))
  }
  picture(id = 'picture-large', over?: Stood) {
    if (this.more('picture') && !this.over(this.t(id), over)) this.onWall(this.t(id), (x) => Math.min(1.5, this.toWindow(x) * 0.4))
  }

  /**
   * Where as many as possible of something so big would go, out on the floor in rows with a way between them. Every way that the rows could
   * begin is tried, and the one that has most in it is taken.
   */
  grid(set: { w: number; d: number }, { gap = [0.6, 0.6], edge = 0.35, most = 200, turns = this.s.turns, ht = 1.5, near }: Rows = {}): Way[] {
    const { s } = this
    let best: { at: Way[]; off: number } | undefined
    const mid = bbox(s.r.poly)
    const centre = v((mid.minX + mid.maxX) / 2, (mid.minY + mid.maxY) / 2)
    for (const angle of turns) {
      const [c, k] = [Math.cos(angle), Math.sin(angle)]
      const bb = bbox(s.r.poly.map((q) => v(q.x * c + q.y * k, q.y * c - q.x * k)))
      const [px, py] = [set.w + gap[0], set.d + gap[1]]
      const N = 6
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const at: Way[] = []
          for (let y = bb.minY + set.d / 2 + (j / N) * py; y < bb.maxY - set.d / 2; y += py)
            for (let x = bb.minX + set.w / 2 + (i / N) * px; x < bb.maxX - set.w / 2; x += px) {
              const q = { x: x * c - y * k, y: x * k + y * c, angle }
              if (s.empty({ ...q, w: set.w + 2 * edge, d: set.d + 2 * edge }, 0, ht)) at.push(q)
            }
          const n = Math.min(most, at.length)
          if (!n || (best && n < best.at.length)) continue
          const want = near ?? centre
          const chosen = near ? [...at].sort((p, q) => Math.hypot(p.x - want.x, p.y - want.y) - Math.hypot(q.x - want.x, q.y - want.y)).slice(0, n) : at.slice(0, n)
          const m = chosen.reduce((sum, q) => v(sum.x + q.x / n, sum.y + q.y / n), v(0, 0))
          const off = Math.hypot(m.x - want.x, m.y - want.y)
          if (!best || n > best.at.length || off < best.off - 1e-6) best = { at: chosen, off }
        }
    }
    return best?.at ?? []
  }
  /** As many of a set as go in rows. What stands in one is given from its middle, so many quarter turns round, and `on` which of those before it. Gives back how many went in. */
  rows(set: Cell, how: Rows = {}): number {
    const { s } = this
    let put = 0
    for (const q of this.grid(set, how)) {
      const stand = set.parts.flatMap((x) => {
        const t = this.any(x.id)
        return t && x.on === undefined ? [{ t, at: { ...s.on(q, x.x, x.y), angle: q.angle + ((x.turn ?? 0) * Math.PI) / 2 }, ask: { front: 0 } }] : []
      })
      if (!stand.length || !s.walkable(stand)) continue
      put++
      const there: (Stood | undefined)[] = []
      for (const x of set.parts) {
        const t = this.any(x.id)
        const base = x.on === undefined ? undefined : there[x.on]
        there.push(!t ? undefined : x.on === undefined ? s.put(t, { ...s.on(q, x.x, x.y), angle: q.angle + ((x.turn ?? 0) * Math.PI) / 2 }, { front: 0 }) : s.onTop(t, base, x.x, x.y, { turn: x.turn }))
      }
    }
    return put
  }

  /** Edge to edge along the walls in this order, and on along the next wall when there is no more room on one. `score`: which end of which wall to begin at. Gives back those that went in. */
  lineUp(ids: readonly ID[], { front = 0.7, score = (x) => x.long * 0.2, gap = 0, high }: { front?: number; score?: (x: { side: number; x: number; y: number; long: number }) => number; gap?: number; high?: number } = {}): Stood[] {
    const { s } = this
    const out: Stood[] = []
    let last: { side: number; from: number; to: number } | undefined
    for (const id of ids) {
      const t = this.any(id)
      if (!t) continue
      const { w, d, ht } = t.spec
      const lo = high ?? t.spec.h ?? 0
      const free = s.lengths({ d, lo, hi: lo + ht, front, soft: true }).filter((x) => x.to - x.from > w - 0.004)
      const at = free
        .flatMap(({ side, from, to }) => {
          // on the one side of the last or on the other, whichever way it was begun
          const next = last?.side === side ? [last.to + gap + w / 2, last.from - gap - w / 2].filter((mid) => mid - w / 2 > from - 0.004 && mid + w / 2 < to + 0.004) : []
          return [...next.map((mid) => ({ side, mid, n: 99 })), ...[from + w / 2, to - w / 2].map((mid) => ({ side, mid, n: score({ side, ...s.stand(side, mid, w, d), long: to - from }) }))]
        })
        .sort((x, y) => y.n - x.n)
      for (const x of at.slice(0, 8)) {
        const way = s.stand(x.side, x.mid, w, d)
        const one = s.tryAt(t, way, { front, soft: true, h: lo })
        if (!one) continue
        out.push(one)
        last = { side: x.side, from: x.mid - w / 2, to: x.mid + w / 2 }
        break
      }
    }
    return out
  }

  /** Out from a wall by so much, for somebody to stand or to sit behind it and see who comes. */
  served(t: Model | undefined, behind: number, score: (x: Place) => number | undefined = () => 0, front = 1): Stood | undefined {
    if (!t) return undefined
    const marks = this.s
      .places(t, { size: { d: t.spec.d + behind }, front, soft: true })
      .flatMap((x) => {
        const n = score(x)
        return n === undefined || Math.max(x.left, x.right) < 0.65 ? [] : [{ x, n }]
      })
      .sort((x, y) => y.n - x.n)
    return first(marks.slice(0, 24), ({ x }) => this.s.tryAt(t, { ...this.s.on(x, 0, behind / 2), angle: x.angle }, { front, behind: true, soft: true }))
  }

  /** The longest way that somebody at a place could look along a line before there is a wall. */
  ahead(at: { x: number; y: number }, way: Vec2): number {
    let far = 30
    for (const { f, face } of this.s.sides) {
      const [k, off] = [way.x * f.n.x + way.y * f.n.y, (at.x - f.a.x) * f.n.x + (at.y - f.a.y) * f.n.y - face]
      if (k > -0.2 || off < 0) continue
      const t = off / -k
      const along = (at.x + way.x * t - f.a.x) * f.d.x + (at.y + way.y * t - f.a.y) * f.d.y
      if (along > -0.1 && along < f.L + 0.1) far = Math.min(far, t)
    }
    return far
  }
}

/** A set of things that go together, from the middle of it: how much floor it wants, and what is in it. Of one that is `on` another the place is as shares of the size of that. */
export interface Cell {
  w: number
  d: number
  parts: { id: ID; x: number; y: number; turn?: number; on?: number }[]
}
export type Way = { x: number; y: number; angle: number }
/** How they go in rows: the way between them along and across, what is left at the walls, and which way round they may be. */
export interface Rows {
  gap?: [number, number]
  edge?: number
  most?: number
  turns?: number[]
  ht?: number
  near?: Vec2
}
/** The first of these that something can be done with. */
export function first<A, B>(list: readonly A[], go: (x: A) => B | undefined | false): B | undefined {
  for (const x of list) {
    const out = go(x)
    if (out) return out
  }
  return undefined
}
export const facing = (angle: number): Vec2 => v(-Math.sin(angle), Math.cos(angle))
/** How far round from one way another is, whichever way round. */
export const between = (a: Vec2, b: Vec2): number => Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y) || 1))))

// ── Where people wash ──

/**
 * A toilet, a basin, and a bath or a shower: the first of these sets that all of it goes in of. What there is already of a set is left out of
 * it. `glass`: said to be false where the shower may go across the window, there being no other place for it.
 */
export function suite(d: Doing, sets: readonly { ids: readonly ID[]; glass?: false }[]): Stood[] | undefined {
  const { s } = d
  const [showers, cords] = [s.has(['shower']), s.has(['shaver'])]
  const soil = (x: Place) => (s.sides[x.side].walls.some((w) => w.thick > 0.15) ? 0.3 : 0)
  const facesDoor = (x: Place) => (s.doors[0] && between(facing(x.angle), v(s.doors[0].at.x - x.x, s.doors[0].at.y - x.y)) < 0.35 ? 0.4 : 0)
  const wash = (x: Place) => (showers.length ? 1.5 - Math.min(3, d.toPoint(x, 'shower') * 1.5) : 0) + (x.left < 0.03 ? 0.6 : 0) + (x.right < 0.03 ? 0.6 : 0)
  for (const { ids, glass } of sets) {
    const what = ids.flatMap((id): Wanted[] => {
      const t = d.t(id)
      const sort = t && sortOf(t.name)
      if (!t || (sort && !d.more(sort))) return []
      if (sort === 'wc') return [{ t, ask: { hands: 0.12, soft: true }, score: (x) => soil(x) - facesDoor(x) + Math.min(1, d.toDoor(x) * 0.25), step: 0.1 }]
      if (sort === 'basin') return [{ t, ask: { hands: 0.05, soft: true, ...(t.spec.d < 0.3 && { front: 0.4 }) }, score: (x) => (d.under(x, 0.5) ? -0.5 : 0.3) + Math.max(0, 1 - (cords.length ? d.toPoint(x, 'shaver') : 1)) - Math.min(1, d.toDoor(x) * 0.15), step: 0.1 }]
      if (sort === 'bath') return [{ t, ask: { soft: true, front: 0.45 }, score: (x) => wash(x) + (d.under(x, 1.7) ? 0.2 : 0), step: 0.1 }]
      return [{ t, ask: { soft: true, front: 0.45, glass, not: new Set(showers.map((q) => q.id)) }, score: (x) => (d.corner(x) ? wash(x) : undefined), step: 0.1 }]
    })
    // all of it is there already
    if (!what.length) return []
    const put = s.together(what)
    if (put) return put
  }
  return undefined
}

// ── Kitchens ──

/** Something in a row of units: where it starts along the wall, and how wide it is. */
interface Piece {
  at: number
  w: number
  t: Model
  what: string
  ask?: Ask
}
interface Run {
  side: number
  from: number
  to: number
  pieces: Piece[]
  /** Whether it ends there, on its left and on its right, and does not go on round a corner. */
  ends: [boolean, boolean]
}
/** Widths of unit that fill a length to the last tenth of a metre, as few as will do it, and mostly the usual one. */
function widths(tenths: number): number[] {
  const cost: Record<number, number> = { 10: 1.25, 8: 1.1, 6: 1, 5: 1.15, 4: 1.3, 3: 1.6 }
  const best: ({ n: number; list: number[] } | undefined)[] = [{ n: 0, list: [] }]
  for (let i = 1; i <= tenths; i++)
    for (const [k, c] of Object.entries(cost)) {
      const was = best[i - Number(k)]
      if (was && (!best[i] || was.n + c < best[i]!.n)) best[i] = { n: was.n + c, list: [...was.list, Number(k)] }
    }
  return best[tenths]?.list.sort((x, y) => y - x) ?? []
}
const TOPS = ['socket2', 'socket1', 'socket-usb', 'fcu', 'cooker-switch', 'grid-switch']

/** Something that is to go in with the units. `small`: what there is instead for where that is too wide. `under`: it goes in under the worktop. */
export interface Fitment {
  what: 'sink' | 'cooker' | 'fridge' | 'freezer' | 'washer' | 'dryer' | 'dishwasher'
  id: ID
  small?: ID
  tall?: boolean
  under?: boolean
}
/** One that goes in under the worktop. */
export const beneath = (what: Fitment['what'], id: ID): Fitment => ({ what, id, under: true })
/** What each is called where there was no room for it. */
const MISSED: Record<Fitment['what'], string> = { sink: 'a sink', cooker: 'a cooker', fridge: 'a fridge', washer: 'a washing machine', freezer: 'a freezer', dryer: 'a tumble dryer', dishwasher: 'a dishwasher' }
/** How much each would be missed, by its place in what was asked for. */
const LOSS = [16, 12, 10, 6, 4, 3]

/**
 * Units, a sink and what goes in under the worktop, along the walls that suit it. `wants`: what is to go in, the most wanted first. `long`:
 * how much there is to be of it, a corner counted once. `tea`: with a kettle and the like on top.
 */
export function units(d: Doing, wants: readonly Fitment[], long: number, tea = true): boolean {
  const { s } = d
  if (d.had('unit').length + d.had('sink').length > 1) return false
  const DEEP = 0.6
  const cookers = s.has(['hob', 'cooker-outlet', 'cooker-switch', 'cooker-hood'])
  const near = (x: { side: number; from: number; to: number }, q: Vec2) => {
    const { f, face } = s.sides[x.side]
    const at = (q.x - f.a.x) * f.d.x + (q.y - f.a.y) * f.d.y
    const off = (q.x - f.a.x) * f.n.x + (q.y - f.a.y) * f.n.y
    return Math.abs(off) < face + 0.1 && at > x.from - 0.3 && at < x.to + 0.3 ? at : undefined
  }
  /** On so many walls at the most, with so much floor before them. `only`: nothing is put in yet. Gives back how much would be missed of what was wanted, and the most there is if it cannot be done at all. */
  const lay = (front: number, most: number, only: boolean): number => {
    const free = s.lengths({ d: DEEP, lo: 0, hi: 0.91, front, soft: true }).filter((x) => x.to - x.from > 0.59)
    if (!free.length) return Infinity
    const worth = new Map<number, number>()
    for (const x of free) {
      const n = Math.min(4, x.to - x.from) + 0.6 * s.points.filter((q) => TOPS.includes(q.kind) && q.h > 0.9 && q.h < 1.4 && near(x, q) !== undefined).length + (cookers.some((q) => near(x, q) !== undefined) ? 2.5 : 0) + (s.windows.some((w) => w.side === x.side && w.s > x.from + 0.4 && w.s < x.to - 0.4) ? 1.2 : 0)
      worth.set(x.side, (worth.get(x.side) ?? 0) + n)
    }
    const total = (side: number) => free.filter((x) => x.side === side).reduce((sum, x) => sum + x.to - x.from, 0)
    const best = [...worth].sort((x, y) => y[1] - x[1])[0][0]
    const n = s.sides.length
    /** Whether two walls meet in a corner that is gone into, the first of them on the left of it. */
    const meet = (a: number, b: number) => Math.hypot(s.sides[a].f.b.x - s.sides[b].f.a.x, s.sides[a].f.b.y - s.sides[b].f.a.y) < 0.05
    const chosen = [best]
    let sum = total(best)
    while (sum < long && chosen.length < most) {
      const next = [...worth]
        .filter(([i]) => !chosen.includes(i))
        .map(([i, w]) => {
          const beside = chosen.some((c) => meet(c, i) || meet(i, c))
          const { f } = s.sides[i]
          const opposite = chosen.some((c) => s.sides[c].f.n.x * f.n.x + s.sides[c].f.n.y * f.n.y < -0.9 && Math.abs((f.a.x - s.sides[c].f.a.x) * f.n.x + (f.a.y - s.sides[c].f.a.y) * f.n.y) > 2.5)
          return { i, w: beside ? w + 1 : opposite ? w : -1 }
        })
        .filter((x) => x.w > 0)
        .sort((x, y) => y.w - x.w)[0]
      if (!next) break
      chosen.push(next.i)
      sum += total(next.i)
    }
    const runs: Run[] = chosen.flatMap((side) => free.filter((x) => x.side === side).map((x): Run => ({ ...x, pieces: [], ends: [true, true] })))
    const corners: { t: Model; at: Way }[] = []
    const corner = d.any('kitchen-base-corner')
    for (const a of chosen)
      for (const b of chosen) {
        if (a === b || n < 3 || !meet(a, b)) continue
        const [ends, starts] = [s.sides[a].span[s.sides[a].span.length - 1]?.[1], s.sides[b].span[0]?.[0]]
        const [x, y] = [runs.find((r) => r.side === a && Math.abs(r.to - ends) < 0.03), runs.find((r) => r.side === b && Math.abs(r.from - starts) < 0.03)]
        if (!x || !y) continue
        if (corner && x.to - x.from > 1.19 && y.to - y.from > 1.19) {
          // the one that there is goes round the corner with its back to the wall on the right of it
          corners.push({ t: corner, at: s.stand(b, y.from + corner.spec.w / 2, corner.spec.w, corner.spec.d) })
          x.to -= corner.spec.d
          y.from += corner.spec.w
          x.ends[1] = y.ends[0] = false
        } else y.from += DEEP + 0.02
      }
    // no more of it than was asked for: what is over is left off at an end, and at the one by the door if there is a choice, short of where the cooker is wired
    let over = runs.reduce((sum, r) => sum + r.to - r.from, corners.length * 1.2) - long
    for (const r of [...runs].sort((x, y) => y.to - y.from - (x.to - x.from))) {
      const wired = cookers.flatMap((q) => near(r, q) ?? [])
      const least = Math.min(1.8, r.to - r.from)
      const off = [Math.min(r.to - least, ...wired.map((at) => at - 0.7)) - r.from, r.to - Math.max(r.from + least, ...wired.map((at) => at + 0.7))]
      const by = [r.from, r.to].map((at) => d.toDoor(s.stand(r.side, at, 0.1, DEEP)))
      for (const i of by[0] < by[1] ? [0, 1] : [1, 0]) {
        const cut = r.ends[i] ? Math.min(over, off[i]) : 0
        if (cut < 0.3) continue
        if (i) r.to -= cut
        else r.from += cut
        over -= cut
        break
      }
    }
    // what is over at the end that is by the door is left there, and the units go up to the wall or the cooker
    for (const r of runs) {
      const odd = r.to - r.from - Math.floor((r.to - r.from + 0.001) * 10) / 10
      const upTo = [!r.ends[0] || s.sides[r.side].span.some(([a]) => Math.abs(a - r.from) < 0.03), !r.ends[1] || s.sides[r.side].span.some(([, e]) => Math.abs(e - r.to) < 0.03)]
      if (upTo[1] && !upTo[0]) r.from += odd
      else r.to -= odd
    }
    const good = runs.filter((r) => r.to - r.from > 0.29)
    const gaps = (r: Run) => {
      const out: [number, number][] = []
      let at = r.from
      for (const x of [...r.pieces].sort((a, b) => a.at - b.at)) {
        out.push([at, x.at])
        at = x.at + x.w
      }
      return [...out, [at, r.to] as [number, number]]
    }
    const window = (r: Run, mid: number) => s.windows.filter((w) => w.side === r.side && w.o.sill > 0.8 && w.o.sill < 1.5).map((w) => Math.abs(w.s - mid)).sort((x, y) => x - y)[0]
    const of = (...what: string[]) => good.flatMap((r) => r.pieces.filter((x) => what.includes(x.what)).map((x) => ({ r, x })))
    const place = (r: Run, mid: number) => {
      const { f } = s.sides[r.side]
      return v(f.a.x + f.d.x * mid + f.n.x * 0.35, f.a.y + f.d.y * mid + f.n.y * 0.35)
    }
    const apart = (r: Run, mid: number, ...what: string[]) => {
      const q = place(r, mid)
      return Math.min(9, ...of(...what).map((o) => ((e) => Math.hypot(q.x - e.x, q.y - e.y))(place(o.r, o.x.at + o.x.w / 2))))
    }
    const tallFits = (h: number, w: number) => {
      const ok = s.lengths({ d: DEEP, lo: 0, hi: h, front: 0.5, soft: true })
      return (r: Run, at: number) => ok.some((x) => x.side === r.side && x.from <= at + 0.02 && x.to >= at + w - 0.02)
    }

    // Each goes in one after another, in every place that it could have, and of all the ways that there are of having them the best few are
    // gone on with: put where it would like to be, the first leaves no room for the fridge.
    interface Plan {
      rows: Piece[][]
      n: number
      out: Fitment['what'][]
      lost: number
    }
    let plans: Plan[] = [{ rows: good.map(() => []), n: 0, out: [], lost: 0 }]
    const next = (what: Fitment['what'], loss: number, of: { t: Model; w: number; less: number; fits?: (r: Run, at: number) => boolean }[], score: (r: Run, mid: number, at: number, w: number) => number, ask?: Ask) => {
      const more: Plan[] = []
      for (const x of plans) {
        good.forEach((r, i) => (r.pieces = x.rows[i]))
        more.push({ ...x, n: x.n - loss, out: [...x.out, what], lost: x.lost + loss })
        for (const [i, r] of good.entries())
          for (const [a, b] of gaps(r))
            for (const { t, w, less, fits } of of)
              for (let k = 0; a + k * 0.1 + w <= b + 0.005; k++) {
                const at = a + k * 0.1
                if (fits && !fits(r, at)) continue
                // no unit is as narrow as what would be left beside it
                const slivers = [k, Math.round((b - at - w) * 10)].filter((q) => q > 0 && q < 3).length
                more.push({ rows: x.rows.map((q, j) => (j === i ? [...q, { at, w, t, what, ask }] : q)), n: x.n + score(r, at + w / 2, at, w) - less - slivers, out: x.out, lost: x.lost })
              }
      }
      plans = more.sort((p, q) => q.n - p.n).slice(0, 90)
    }
    for (const [i, want] of wants.entries()) {
      const t = d.any(want.id)
      if (!t || !d.more(want.what)) continue
      const loss = LOSS[i] ?? 2
      const small = want.small ? d.any(want.small) : undefined
      const ways = [{ t, w: want.under ? Math.max(t.spec.w, 0.6) : t.spec.w, less: 0 }, ...(small ? [{ t: small, w: small.spec.w, less: 1.5 }] : [])]
      if (want.what === 'cooker') {
        // where it is wired for one; one that is wired itself stands there already
        if (s.has(['hob']).length) continue
        const wired = cookers.find((q) => q.kind === 'cooker-outlet') ?? cookers.find((q) => q.kind === 'cooker-switch')
        const by = (r: Run, mid: number) => (wired ? (near(r, wired) ?? mid + 4) : mid)
        next('cooker', loss, ways, (r, mid, at, w) => -Math.abs(by(r, mid) - mid) * 2 - ((window(r, mid) ?? 9) < 0.8 ? 2.5 : 0) - (at - r.from < 0.25 || r.to - at - w < 0.25 ? 0.8 : 0) - Math.max(0, 0.95 - apart(r, mid, 'sink')) * 3, wired ? { name: 'Electric cooker' } : undefined)
      } else if (want.what === 'sink') next('sink', loss, ways, (r, mid) => ((x) => (x === undefined ? 0 : 3 - x * 3))(window(r, mid)) - Math.max(0, 0.95 - apart(r, mid, 'cooker')) * 3 - Math.abs(mid - (r.from + r.to) / 2) * 0.1)
      else if (want.tall)
        next(
          want.what,
          loss,
          ways.map((x) => ({ ...x, fits: tallFits(x.t.spec.ht, x.w) })),
          (r, mid, at, w) => ((at - r.from < 0.02 && r.ends[0]) || (r.to - at - w < 0.02 && r.ends[1]) ? 1.5 : 0) - Math.max(0, 0.95 - apart(r, mid, 'cooker', 'sink')) * 2 - Math.max(0, 1 - d.toDoor(place(r, mid))) * 0.3,
        )
      else next(want.what, loss, ways, (r, mid, _at, w) => -Math.abs(apart(r, mid, 'sink', 'dishwasher', 'washer') - (w / 2 + 0.5)) - Math.max(0, 0.65 - apart(r, mid, 'cooker')) * 2, want.under ? { front: 0.7 } : undefined)
    }
    const plan = plans[0]
    good.forEach((r, i) => (r.pieces = [...plan.rows[i]]))
    // units in all that is left between
    for (const r of good)
      for (const [a, b] of gaps(r)) {
        let at = a
        for (const w of widths(Math.round((b - a) * 10))) {
          const drawers = w > 4 && of('cooker').some(({ x }) => Math.abs(x.at + x.w - at) < 0.02 || Math.abs(x.at - at - w / 10) < 0.02)
          const t = d.any(`${drawers ? 'kitchen-drawers' : 'kitchen-base'}-${w * 100}`)
          if (t) r.pieces.push({ at, w: w / 10, t, what: 'unit' })
          at += w / 10
        }
      }
    const all = good.flatMap((r) => r.pieces.map((x) => ({ r, x, at: s.stand(r.side, x.at + x.w / 2, x.t.spec.w, x.t.spec.d) })))
    if (!all.length || !s.walkable([...corners.map((x) => ({ t: x.t, at: x.at })), ...all.map(({ x, at }) => ({ t: x.t, at, ask: x.ask }))])) return Infinity
    if (only) return plan.lost
    for (const x of plan.out) d.miss(MISSED[x])

    // ── it all goes in ──
    const bases = [...corners.map((x) => ({ ...s.put(x.t, x.at, { front: 0 }), what: 'unit' })), ...all.map(({ x, at }) => ({ ...(x.ask?.name ? cooker(d, x, at) : s.put(x.t, at, x.ask)), what: x.what }))]
    // a length of worktop over what goes in under it
    const plank = d.any('worktop-1')
    if (plank) for (const { r, x } of of('dishwasher', 'washer', 'dryer', 'freezer', 'fridge')) if (x.t.spec.ht < 0.87) s.put(plank, s.stand(r.side, x.at + x.w / 2, x.w, DEEP), { size: { w: x.w, d: DEEP }, front: 0, h: 0.868 })
    const up = Math.min(1.4, s.l.height - 0.76)
    if (up > 1.25 && !d.had('wallunit').length)
      for (const r of good) {
        const ok = s.lengths({ d: 0.34, lo: up, hi: up + 0.72 }).filter((x) => x.side === r.side)
        // over the units and the sink, and not over the cooker or a tall fridge
        const over: [number, number][] = []
        for (const x of [...r.pieces].sort((p, q) => p.at - q.at)) {
          if (x.what === 'cooker' || x.t.spec.ht > 1.3 && x.what !== 'sink') continue
          const last = over[over.length - 1]
          if (last && Math.abs(last[1] - x.at) < 0.02) last[1] = x.at + x.w
          else over.push([x.at, x.at + x.w])
        }
        for (const [a, b] of over)
          for (const x of ok) {
            const [from, to] = [Math.max(a, x.from), Math.min(b, x.to)]
            const n = Math.floor((to - from + 0.001) * 10)
            if (n < 3) continue
            // up to the wall unit or the corner that is on one side or the other of it
            let at = Math.abs(to - b) < 0.02 && from > a + 0.02 ? to - n / 10 : from
            for (const w of widths(n)) {
              const t = d.any(`kitchen-wall-${w * 100}`)
              if (t) s.put(t, s.stand(r.side, at + w / 20, t.spec.w, t.spec.d), { front: 0, h: up })
              at += w / 10
            }
          }
      }
    if (!tea) return plan.lost
    // what stands on the worktop, near the sink and not beside the hob
    const tops = bases.filter((x) => x.what === 'unit' && x.t?.spec.top)
    const sink = bases.find((x) => x.what === 'sink')
    const by = (x: Stood) => (sink ? Math.hypot(x.a.x - sink.a.x, x.a.y - sink.a.y) : 0)
    tops.sort((x, y) => by(x) - by(y))
    const onto = (id: ID, sort: string, first = 0) => {
      if (!d.more(sort)) return
      const t = d.t(id)
      for (const x of [...tops.slice(first), ...tops.slice(0, first)]) if (t && x.a.w > t.spec.w + 0.08 && s.onTop(t, x, 0, -0.12)) return
    }
    onto('kettle', 'kettle')
    onto('toaster-2', 'toaster', Math.min(1, tops.length - 1))
    onto('microwave', 'microwave', Math.max(0, tops.length - 1))
    if (d.home) for (const id of ['bread-bin', 'kitchen-jars']) onto(id, id, Math.min(2, tops.length - 1))
    return plan.lost
  }
  let best = { front: 0, most: 0, lost: Infinity }
  for (const [front, most] of [[0.9, 3], [0.9, 2], [0.75, 2], [0.75, 1], [0.6, 1]]) {
    const lost = lay(front, most, true)
    if (lost < best.lost) best = { front, most, lost }
    if (!lost) break
  }
  if (best.lost === Infinity) {
    d.miss(d.s.r.type === 'kitchen' ? 'kitchen units' : 'a sink and a worktop')
    return false
  }
  lay(best.front, best.most, false)
  return true
}
/** A cooker that is wired and has no plug is no gas one: it is equipment like any other, and drawn as what it is called. */
function cooker(d: Doing, x: Piece, at: Way): Stood {
  const one = d.s.put(x.t, at, { ...x.ask, front: 0.8, size: { w: 0.6, d: 0.6, ht: 0.91 } })
  const a = one.a
  delete a.lib
  delete a.elec
  delete a.tints
  a.front = true
  return one
}
