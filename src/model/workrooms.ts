// What goes in the rooms where people work, shop, eat out, learn, train and are looked after, and where in them. Which of them a room is
// is told in roomuse.ts.

import { interiorPoint, v } from '../geom/geom'
import { beneath, between, facing, first, suite, units, type Cell, type Doing } from './fitout'
import type { Work } from './roomuse'
import type { Place, Stood } from './space'
import { onThing } from './stand'
import type { ID } from './types'

export const AT_WORK: Record<Work, (d: Doing) => void> = { desks, meeting, reception, waiting, classroom, shop, clothes, cafe, bar, canteen, tea, caterer, warehouse, stores, workshop, motor, gym, salon, clinic, dentist, toilets, lockers, seats, church }

const near = (d: Doing, x: { x: number; y: number }, far = 6) => Math.max(0, 1 - d.toDoor(x) / far)
/** Looking towards the door that people come in by. */
const sees = (d: Doing, x: Place): number => {
  const door = d.s.doors[0]
  return door ? 1 - between(facing(x.angle), v(door.at.x - x.x, door.at.y - x.y)) / 1.6 : 0
}
/** One on each of so many walls of a big room, up to so many. */
function several(d: Doing, id: ID, sort: string | undefined, n: number, score?: (x: Place) => number | undefined): Stood[] {
  const out: Stood[] = []
  for (let i = sort ? d.had(sort).length : d.s.had.filter((a) => a.lib === id).length; i < n; i++) {
    const one = d.s.against(d.any(id), {}, score ?? ((x) => d.corner(x) * 0.5 + Math.min(4, ...out.map((o) => Math.hypot(o.a.x - x.x, o.a.y - x.y))) * 0.2))
    if (!one) break
    out.push(one)
  }
  return out
}
/** What is in most rooms at work, where there is room for it. */
function sundries(d: Doing, { plants = 1, bin = 'waste-bin' as ID }: { plants?: number; bin?: ID } = {}) {
  if (d.more('bin')) d.s.against(d.t(bin), { front: 0 }, (x) => d.corner(x) + near(d, x) * 0.4)
  const n = d.more('plant', plants)
  for (let i = 0; i < n; i++) d.s.against(d.any(i % 2 ? 'plant-tall' : 'office-planter'), { front: 0 }, (x) => d.corner(x) - d.toWindow(x) * 0.1)
}
/** At a desk: a chair up to the front of it, and a computer on it. */
function sitAt(d: Doing, desk: Stood | undefined, ...not: ID[]) {
  if (!desk) return
  const chair = d.any('office-chair')
  if (chair) d.s.tryAt(chair, { ...d.s.on(desk.a, 0, desk.a.d / 2 + chair.spec.d / 2 - 0.1), angle: desk.a.angle + Math.PI }, { front: 0, not: new Set([desk.a.id, ...not]) })
  const { w, d: deep } = desk.a
  if (!d.had('computer').some((x) => ((q) => Math.abs(q.x) < w / 2 && Math.abs(q.y) < deep / 2)(onThing(desk.a, x)))) d.s.onTop(d.any('computer-set'), desk, 0, -0.1)
}

// ───────────────────────── Offices ─────────────────────────

const DESK = { chair: 1.03, off: 0.405 }
/** Two desks back to back, or four, with whoever is at them looking at one another over the top. */
const bank = (wide: number): Cell => ({
  w: 1.6 * wide,
  d: 2.75,
  parts: Array.from({ length: wide * 2 }, (_, i) => i).flatMap((i) => {
    const [x, k] = [((i >> 1) - (wide - 1) / 2) * 1.61, i % 2 ? -1 : 1]
    return [{ id: 'desk-1600', x, y: k * DESK.off, turn: k > 0 ? 0 : 2 }, { id: 'office-chair', x, y: k * DESK.chair, turn: k > 0 ? 2 : 0 }, { id: 'computer-set', x: 0, y: -0.1, on: i * 3 }]
  }),
})
function desks(d: Doing) {
  const { s } = d
  if (d.more('desk')) {
    if (s.area >= 15) {
      const n = Math.round(s.area / (s.area > 60 ? 7.5 : 8.5))
      const put = (n > 3 ? d.rows(bank(2), { gap: [1.1, 0.7], edge: 0.1, most: Math.max(1, Math.round(n / 4)) }) * 4 : 0) || d.rows(bank(1), { gap: [0.05, 0.7], edge: 0.1, most: Math.max(1, Math.round(n / 2)) }) * 2
      if (!put) for (const x of several(d, 'desk-1400', undefined, 3, (q) => 1 - Math.min(1, d.toWindow(q) * 0.3))) sitAt(d, x)
    } else {
      for (const x of several(d, s.area < 7 ? 'desk-1200' : 'desk-1400', undefined, s.area > 9.5 ? 2 : 1, (q) => 1 - Math.min(1, d.toWindow(q) * 0.3) + d.corner(q) * 0.3)) sitAt(d, x)
    }
    if (!s.planned.some((x) => x.thing.spec.code === 'DSK')) d.miss('a desk')
  } else for (const a of d.had('desk')) if (!d.satAt(a)) sitAt(d, { a, t: s.thing(a.lib ?? '') })
  if (d.more('cabinet')) {
    const low = d.lineUp(Array.from({ length: Math.min(4, Math.max(1, Math.round(s.area / 16))) }, () => (s.area > 12 ? 'office-cupboard-low' : 'filing-cabinet-3')), { front: 0.6, score: (x) => d.toDoor(x) * 0.1 })
    if (low[0] && s.area < 30) s.onTop(d.t('printer-laser'), low[0])
  }
  if (s.area > 26) s.against(d.t('photocopier'), { front: 0.7 }, (x) => near(d, x) * 0.5 + Math.min(1, x.left, x.right) * 0.2)
  if (s.area > 30) s.against(d.t('water-cooler-bottle'), { front: 0.4 }, (x) => d.corner(x) * 0.5 + near(d, x) * 0.4)
  if (s.area > 11) d.onWall(d.t(s.area > 24 ? 'whiteboard' : 'whiteboard-1200'))
  if (s.area > 18) s.against(d.t('coat-stand-steel'), { front: 0 }, (x) => d.corner(x) + near(d, x))
  sundries(d, { plants: Math.min(4, Math.floor(s.area / 14)), bin: s.area > 45 ? 'recycling-station' : 'waste-bin' })
}

function meeting(d: Doing) {
  const { s } = d
  const own = d.there('meeting') ?? d.there('dining')
  if (own) {
    if (!d.satAt(own.a)) d.chairs(d.any('meeting-chair'), own, Math.max(4, 2 * Math.floor(own.a.w / 0.75) + (own.a.w > 2 ? 2 : 0)), { round: /round/i.test(own.a.name) })
  } else {
    const table = first([['meeting-table-12', 12], ['meeting-table-8', 8], ['meeting-table-6', 6], ['meeting-table-4', 4], ['meeting-table-round', 4]] as [ID, number][], ([id, n]) => {
      const t = d.t(id)
      const at = t && s.roomiest(t.spec.w + 0.9, t.spec.d + 0.9, { most: 0.8, least: 0.3 })
      if (!t || !at) return undefined
      const one = s.put(t, at, { front: 0 })
      d.chairs(d.any('meeting-chair'), one, n, { round: id === 'meeting-table-round' })
      return one
    })
    if (!table) d.miss('a meeting table')
    s.onTop(d.t('conference-phone'), table)
    // on the wall that is looked at from both sides of the table
    if (table && d.more('tv')) d.onWall(d.t(s.area > 18 ? 'tv-wall-65' : 'tv-wall-43'), (x) => ((q) => (Math.abs(q.x) > table.a.w / 2 ? 1.5 : 0) - Math.abs(q.y))(onThing(table.a, x)))
  }
  d.onWall(d.t(s.area > 18 ? 'whiteboard' : 'whiteboard-1200'))
  if (s.area > 16) s.against(d.t('sideboard'), {}, (x) => Math.min(1, x.left, x.right) * 0.4)
  sundries(d)
}

function reception(d: Doing) {
  const { s } = d
  if (d.more('desk')) {
    const desk = first(s.area > 13 ? ['reception-desk', 'desk-1400'] : ['desk-1400', 'desk-1200'], (id) => d.served(d.t(id), 1.05, (x) => sees(d, x) + Math.min(2.5, d.toDoor(x)) * 0.3, 1))
    if (desk) {
      const own = desk.t!.id === 'reception-desk'
      const chair = d.t('office-chair')
      // whoever is on the desk looks at the door over it
      if (chair) s.tryAt(chair, { ...s.on(desk.a, own ? -0.35 : 0, -desk.a.d / 2 - chair.spec.d / 2 + 0.12), angle: desk.a.angle }, { front: 0, not: new Set([desk.a.id]) })
      s.onTop(d.t('computer-set'), desk, own ? -0.05 : 0, -0.1, { turn: 2 })
      s.onTop(d.t('desk-phone'), desk, own ? -0.35 : -0.38, -0.15, { turn: 2 })
    } else d.miss('a reception desk')
  }
  seating(d, s.area > 26 ? 2 : 1)
  s.against(d.t('leaflet-stand'), { front: 0.3 }, (x) => d.corner(x))
  if (s.area > 20) s.against(d.t('water-cooler-bottle'), { front: 0.4 }, (x) => d.corner(x))
  sundries(d, { plants: s.area > 16 ? 2 : 1 })
}
/** Somewhere for those who are waiting to sit. */
function seating(d: Doing, n: number) {
  const { s } = d
  for (let i = d.had('sofa').length; i < n; i++) {
    const sofa = s.against(d.any('reception-sofa'), { front: 0.9 }, (x) => Math.min(1.5, x.left, x.right) * 0.4 + (d.under(x, 1.4) ? 0.3 : 0))
    if (!sofa) return
    if (!i && !s.tryAt(d.t('coffee-table-square'), { ...s.on(sofa.a, 0, 1.2), angle: sofa.a.angle }, { front: 0 })) s.tryAt(d.t('side-table'), { ...s.on(sofa.a, 0.95, 0), angle: sofa.a.angle }, { front: 0 })
  }
}
function waiting(d: Doing) {
  const { s } = d
  if (!s.had.some((a) => /seats|seat\b/i.test(a.name))) {
    d.lineUp(Array.from({ length: Math.max(1, Math.min(8, Math.round(s.area / 5))) }, () => 'beam-seat-3'), { front: 0.8, gap: 0.1 })
    if (s.area > 30) d.rows({ w: 1.72, d: 1.3, parts: [{ id: 'beam-seat-3', x: 0, y: 0.33 }, { id: 'beam-seat-3', x: 0, y: -0.33, turn: 2 }] }, { gap: [0.6, 1.1], edge: 0.7, most: Math.round(s.area / 14) })
  }
  if (d.more('tv')) d.onWall(d.t('tv-wall-43'))
  s.against(d.t('leaflet-stand'), { front: 0.3 }, (x) => d.corner(x))
  s.against(d.t('water-cooler-bottle'), { front: 0.4 }, (x) => d.corner(x))
  sundries(d)
}

// ───────────────────────── Where people learn, meet and pray ─────────────────────────

function classroom(d: Doing) {
  const { s } = d
  const desk = d.t('teacher-desk')
  // the board goes on a wall with no window in it, and that is as far from the back of the room as may be
  const board = d.onWall(d.t('interactive-board'), (x) => Math.min(9, d.ahead(x, facing(x.angle))) * 0.25 - (s.windows.some((w) => w.side === x.side) ? 1 : 0) - (s.doors[0]?.side === x.side ? 0.3 : 0))
  if (!board || !desk) return d.miss('a board to teach at')
  const { a } = board
  s.keep({ ...s.on(a, 0, 1.15), w: 60, d: 2.1, angle: a.angle }, FRONT)
  for (const k of [1, -1]) {
    const one = s.tryAt(desk, { ...s.on(a, k * 2.1, 1.35), angle: a.angle + Math.PI }, { front: 0.6, not: new Set([FRONT]) })
    if (!one) continue
    sitAt(d, one, FRONT)
    break
  }
  const put = d.rows({ w: 1.1, d: 0.97, parts: [{ id: 'pupil-set', x: 0, y: 0 }] }, { gap: [0.55, 0.45], edge: 0.12, most: Math.max(2, Math.min(18, Math.round(s.area / 3.6))), turns: [a.angle], near: s.on(a, 0, 4) })
  if (!put) d.miss('tables for the class')
  d.lineUp(Array.from({ length: Math.min(3, Math.round(s.area / 25)) }, () => 'tray-store'), { front: 0.5, score: (x) => -near(d, x) })
  if (s.area > 30) s.against(d.t('bookcase-low'), {}, (x) => d.corner(x))
  d.onWall(d.t('notice-board'))
  sundries(d, { plants: 0 })
}
/** What the floor before a board or a stage is kept clear under. */
const FRONT = 'front'
/** Rows of seats that look at one end of a room, with a way up the middle. */
function rowsOfSeats(d: Doing, seat: ID, back: number, most: number): number {
  const { s } = d
  const t = d.t(seat)
  if (!t) return 0
  const door = s.doors[0]
  const mid = interiorPoint(s.r.poly)
  // they look down the length of it, and away from the door that people come in by
  const angle = s.turns
    .flatMap((g) => [g, g + Math.PI])
    .map((g) => ({ g, n: (door ? -((door.at.x - mid.x) * facing(g).x + (door.at.y - mid.y) * facing(g).y) : 0) + Math.min(20, d.ahead(mid, facing(g))) * 0.5 }))
    .sort((x, y) => y.n - x.n)[0].g
  const front = d.ahead(mid, facing(angle))
  // the end that is looked at is left clear for whoever stands there
  const deep = Math.min(3, front * 0.6)
  s.keep({ ...s.on({ ...mid, angle }, 0, front - deep / 2), w: 60, d: deep, angle }, FRONT)
  const n = d.rows({ w: t.spec.w, d: t.spec.d, parts: [{ id: seat, x: 0, y: 0 }] }, { gap: [1.2, back], edge: 0.3, most, turns: [angle], ht: 1 })
  if (!n) d.miss('rows of seats')
  const there = (x: number, out: number) => ({ ...s.on({ ...mid, angle }, x, front - out), angle: angle + Math.PI })
  if (seat === 'church-pew') s.tryAt(d.t('altar-table'), there(0, 1), { front: 0, not: new Set([FRONT]) })
  s.tryAt(d.t('lectern'), there(1.8, 0.9), { front: 0, not: new Set([FRONT]) })
  return n
}
function seats(d: Doing) {
  rowsOfSeats(d, 'hall-chairs', 0.5, Math.round(d.s.area / 4))
  sundries(d, { plants: 0, bin: 'recycling-station' })
}
function church(d: Doing) {
  rowsOfSeats(d, 'church-pew', 0.45, Math.round(d.s.area / 5))
}

// ───────────────────────── Shops, cafés and bars ─────────────────────────

/** A counter with a till on it, where whoever serves can see who comes in. */
function counter(d: Doing, id: ID): Stood | undefined {
  const { s } = d
  if (s.had.some((a) => /counter|\btill\b/i.test(a.name))) return undefined
  const one = d.served(d.t(id), 0.95, (x) => near(d, x) * 1.5 + sees(d, x) * 0.4 + d.corner(x) * 0.4, 0.9)
  if (!one) d.miss('a counter')
  s.onTop(d.t('till'), one, 0.25, -0.1, { turn: 2 })
  s.onTop(d.t('card-machine'), one, 0.02, -0.05, { turn: 2 })
  return one
}
function shop(d: Doing) {
  const { s } = d
  counter(d, s.area > 14 ? 'till-counter' : 'shop-counter')
  if (s.had.some((a) => /shelving bay/i.test(a.name))) return
  s.against(d.t('basket-stack'), { front: 0.3 }, (x) => near(d, x))
  if (d.called(/food|grocer|convenience|super|news|deli|farm|shop floor|\bshop\b/i) && s.area > 20) d.lineUp(Array.from({ length: Math.min(4, Math.round(s.area / 35)) }, () => 'display-fridge'), { front: 1, score: (x) => d.toDoor(x) * 0.2 + x.long * 0.1 })
  d.lineUp(Array.from({ length: Math.min(40, Math.round(s.area / 3.5)) }, () => 'shop-bay-wall'), { front: 1.1, score: (x) => x.long * 0.3 + d.toDoor(x) * 0.05 })
  // two or three bays in a row down the middle, and an end to each row of them
  const n = s.area > 90 ? 4 : s.area > 45 ? 3 : 2
  if (s.area > 24)
    d.rows(
      { w: n * 1.0 + 0.92, d: 0.92, parts: [...Array.from({ length: n }, (_, i) => ({ id: 'shop-bay-middle', x: i - (n - 1) / 2, y: 0 })), { id: 'shop-bay-end', x: n / 2 + 0.23, y: 0, turn: 3 }, { id: 'shop-bay-end', x: -n / 2 - 0.23, y: 0, turn: 1 }] },
      { gap: [1.5, 1.4], edge: 0.95, ht: 1.8 },
    )
  s.against(d.t('card-rack'), { front: 0.4 }, (x) => near(d, x) + d.corner(x))
}
function clothes(d: Doing) {
  const { s } = d
  counter(d, 'shop-counter')
  if (s.had.some((a) => /rail|mannequin/i.test(a.name))) return
  if (s.area > 22) d.lineUp(['changing-cubicle', ...(s.area > 40 ? ['changing-cubicle'] : [])], { front: 0.9, score: (x) => d.toDoor(x) * 0.3 })
  d.lineUp(Array.from({ length: Math.min(16, Math.round(s.area / 5)) }, (_, i) => (i % 3 === 1 ? 'folded-clothes' : 'shop-rail')), { front: 0.9, gap: 0.15 })
  d.rows({ w: 1.5, d: 1.27, parts: [{ id: s.area > 40 ? 'shop-rail-round' : 'display-table', x: 0, y: 0 }] }, { gap: [1.1, 1.1], edge: 0.9, most: Math.max(1, Math.round(s.area / 22)) })
  for (const id of ['mannequin', 'mannequin-suit']) s.against(d.t(id), { front: 0.3 }, (x) => Math.max(0, 2 - d.toWindow(x)))
}

function cafe(d: Doing) {
  const { s } = d
  if (!s.had.some((a) => /counter/i.test(a.name))) {
    const one = d.served(d.t('coffee-counter'), 1.6, (x) => sees(d, x) * 0.6 + Math.min(4, d.toDoor(x)) * 0.12, 1)
    if (one) {
      // behind it, what the coffee is made on, and the board over that
      const at = s.on(one.a, 0, -one.a.d / 2 - 1.6 + 0.3)
      const bench = s.tryAt(d.t('steel-bench-1800'), { ...s.on({ ...at, angle: one.a.angle }, 0, 0.026), angle: one.a.angle }, { front: 0.8, soft: true })
      s.onTop(d.t('espresso-2'), bench, -0.15, 0)
      s.onTop(d.t('grinder-coffee'), bench, 0.16, 0)
      s.onTop(d.t('water-boiler'), bench, 0.36, 0)
      if (bench) d.over(d.t('menu-board'), bench, 0.7)
      d.lineUp(['fridge-catering-under'], { front: 0.8, score: (x) => -Math.hypot(x.x - at.x, x.y - at.y) })
    } else d.miss('a counter')
  }
  tables(d, 'cafe-set-4', 'cafe-set-2')
  s.against(d.t('high-chair'), { front: 0 }, (x) => d.corner(x))
  sundries(d, { plants: Math.min(3, Math.round(s.area / 18)), bin: 'recycling-station' })
}
/** Tables with their chairs, as many as leave room to get to each. */
function tables(d: Doing, big: ID, small: ID) {
  const { s } = d
  if (s.had.some((a) => /\btable\b/i.test(a.name))) return
  const t = d.any(big)
  const u = d.any(small)
  const put = t ? d.rows({ w: t.spec.w, d: t.spec.d, parts: [{ id: big, x: 0, y: 0 }] }, { gap: [0.55, 0.55], edge: 0.35, most: Math.max(1, Math.round(s.area / 9)) }) : 0
  const more = u ? d.rows({ w: u.spec.w, d: u.spec.d, parts: [{ id: small, x: 0, y: 0 }] }, { gap: [0.6, 0.75], edge: 0.3, most: Math.max(put ? 0 : 1, Math.round(s.area / 16)) }) : 0
  if (!put && !more) d.miss('tables')
}

function bar(d: Doing) {
  const { s } = d
  if (!s.had.some((a) => /\bbar\b.*(counter|bottles)|bar counter/i.test(a.name))) {
    const n = d.home || s.area < 30 ? 1 : s.area < 90 ? 2 : 3
    const [back, front, stool] = [d.any('back-bar'), d.any('bar-counter'), d.any('bar-stool')]
    if (!back || !front || !stool) return
    const deep = back.spec.d + 0.95 + front.spec.d
    const at = first([n, n - 1, 1].filter((k) => k > 0), (k) => {
      const x = s
        .places(front, { size: { w: front.spec.w * k, d: deep, ht: 2.2 }, front: 1.2, soft: true, step: 0.2 })
        .filter((q) => Math.max(q.left, q.right) > 0.7)
        .sort((p, q) => sees(d, q) * 0.5 + Math.min(1.5, q.left, q.right) * 0.1 - sees(d, p) * 0.5 - Math.min(1.5, p.left, p.right) * 0.1)[0]
      return x && { x, k }
    })
    if (!at) d.miss('a bar')
    else
      for (let i = 0; i < at.k; i++) {
        const along = (i - (at.k - 1) / 2) * front.spec.w
        s.put(back, { ...s.on(at.x, along, -deep / 2 + back.spec.d / 2), angle: at.x.angle }, { front: 0.6 })
        const pumps = d.any('bar-counter-pumps')
        const one = s.put(i === 0 && pumps && !d.home ? pumps : front, { ...s.on(at.x, along, deep / 2 - front.spec.d / 2), angle: at.x.angle }, { front: 0.6, behind: true })
        for (let k = 0; k < 4; k++) s.tryAt(stool, { ...s.on(one.a, (k - 1.5) * 0.58, one.a.d / 2 + stool.spec.d / 2 + 0.04), angle: one.a.angle + Math.PI }, { front: 0, not: new Set([one.a.id]) })
        if (!i) s.onTop(d.t('till'), one, 0.4, -0.1, { turn: 2 })
      }
  }
  if (d.home) return
  if (!s.had.some((a) => /pub table|booth/i.test(a.name))) {
    if (s.area > 35) d.lineUp(Array.from({ length: Math.min(5, Math.round(s.area / 20)) }, () => 'booth'), { front: 0.8, gap: 0.05 })
    d.rows({ w: 1.7, d: 1.7, parts: [{ id: 'pub-table', x: 0, y: 0 }, ...[0, 1, 2, 3].map((k) => ({ id: 'stool-low-padded', x: [0, 0.5, 0, -0.5][k], y: [0.5, 0, -0.5, 0][k], turn: k }))] }, { gap: [0.5, 0.5], edge: 0.25, most: Math.max(1, Math.round(s.area / 9)) })
  }
}

function canteen(d: Doing) {
  const { s } = d
  // where nobody has marked out a kitchen, the tea is made in here
  if (!d.other('kitchen') && s.area > 12) tea(d)
  if (!s.had.some((a) => /\btable\b/i.test(a.name))) {
    const put = s.area > 15 ? d.rows({ w: 2.1, d: 1.5, parts: [{ id: 'canteen-table', x: 0, y: 0 }] }, { gap: [0.8, 0.8], edge: 0.55, most: Math.max(1, Math.round(s.area / 9)) }) : 0
    if (!put) tables(d, 'cafe-set-4', 'cafe-set-2')
  }
  if (s.area > 24 && !s.had.some((a) => /vending/i.test(a.name))) d.lineUp(['vending-cold', ...(s.area > 40 ? ['vending-snacks'] : [])], { front: 0.9, score: (x) => near(d, x) })
  d.onWall(d.t('notice-board'))
  sundries(d, { plants: 1, bin: 'recycling-station' })
}
/** For making the tea, and not for cooking in. */
function tea(d: Doing) {
  units(d, [{ what: 'sink', id: 'sink-unit', small: 'sink-unit-butler' }, beneath('fridge', 'fridge-under'), ...(d.s.area > 9 ? [beneath('dishwasher', 'dishwasher')] : [])], Math.max(1.8, Math.min(4.2, d.s.area * 0.3)))
  if (d.more('bin')) d.s.against(d.t('swing-bin'), { front: 0 }, (x) => d.corner(x))
}
function caterer(d: Doing) {
  const { s } = d
  if (s.had.some((a) => /restaurant|steel (bench|sink)/i.test(a.name))) return
  const big = s.area > 18
  const cookers = d.lineUp(['steel-bench-1200', 'gas-range', ...(big ? ['gas-range'] : []), 'steel-bench-1200'], { front: 0.9, score: (x) => x.long * 0.5 - (s.windows.some((w) => w.side === x.side) ? 1 : 0) })
  const range = cookers.filter((x) => x.t!.id === 'gas-range')
  if (range.length) d.over(d.t('extraction-canopy'), { a: { ...range[0].a, ...(range[1] && { x: (range[0].a.x + range[1].a.x) / 2, y: (range[0].a.y + range[1].a.y) / 2 }) } }, 0.9)
  const benches = cookers.filter((x) => x.t!.spec.top)
  s.onTop(d.t('fryer-catering'), benches[0], 0.3, 0)
  s.onTop(d.t('microwave-catering'), benches[1], 0, 0)
  const wash = d.lineUp(['dishwasher-catering', big ? 'steel-sink-double' : 'steel-sink', 'steel-bench-1200'], { front: 0.8, score: (x) => x.long * 0.3 + (s.windows.some((w) => w.side === x.side) ? 1 : 0) })
  d.lineUp(['fridge-catering-2', ...(big ? ['freezer-catering-1'] : []), 'steel-shelves'], { front: 0.8 })
  if (big) d.rows({ w: 1.8, d: 0.65, parts: [{ id: 'steel-bench-1800', x: 0, y: 0 }] }, { gap: [0.02, 1.2], edge: 0.95, most: Math.round(s.area / 14) })
  d.onWall(d.t('hand-basin-steel'), (x) => near(d, x))
  s.onTop(d.t('slicer-meat'), wash.find((x) => x.t!.spec.top), 0, 0)
  if (!s.planned.length) d.miss('a kitchen')
}

// ───────────────────────── Stores and workshops ─────────────────────────

/** Pallet racking back to back in long rows, with room for a truck between them: the first bay of a row has a frame at both ends, and each that is stood on to it one. */
function racks(d: Doing): number {
  const { s } = d
  const [one, next] = ['first', 'next'].map((x) => d.any(`racking-2700-${x}-loaded`))
  if (!one || !next || s.l.height < one.spec.ht + 0.15 || s.area < 70) return 0
  const [W, D] = [next.spec.w, next.spec.d]
  const pairs = d.grid({ w: W, d: 2 * D + 0.2 }, { gap: [0, 3], edge: 0.1, ht: one.spec.ht, most: Math.round(s.area / 14) })
  const at = new Set(pairs.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`))
  const beside = (q: (typeof pairs)[number], k: number) => ((o) => [0, 0.05, -0.05].some((i) => [0, 0.05, -0.05].some((j) => at.has(`${(o.x + i).toFixed(1)} ${(o.y + j).toFixed(1)}`))))(s.on(q, k * W, 0))
  for (const q of pairs)
    for (const k of [1, -1]) {
      const own = beside(q, -k)
      const place = s.on(q, own ? 0 : -k * 0.045, k * (D / 2 + 0.1))
      s.put(own ? next : one, { ...place, angle: k > 0 ? q.angle : q.angle + Math.PI }, { front: 0 })
    }
  return pairs.length
}
/** Nothing is put where a van comes in, for the first few metres. */
function driveIn(d: Doing, far: number) {
  const { s } = d
  for (const x of s.doors) {
    if (!x.up) continue
    const { f, face } = s.sides[x.side]
    const out = face + far / 2
    s.keep({ x: x.at.x + f.n.x * out, y: x.at.y + f.n.y * out, w: x.o.width, d: far, angle: Math.atan2(f.d.y, f.d.x) }, 'drive')
  }
}
function warehouse(d: Doing) {
  const { s } = d
  driveIn(d, 3)
  // what is packed is packed at benches, with the racking somewhere else
  if (d.called(/packing/i)) {
    const benches = Array.from({ length: Math.max(1, Math.min(8, Math.round(s.area / 16))) }, () => 'packing-bench')
    if (d.t('packing-bench') && !d.lineUp(benches, { front: 1.1, gap: 0.2 }).length) d.miss('a packing bench')
  } else if (d.more('racking')) {
    const put = racks(d)
    if (!put) stores(d)
    else {
      s.against(d.t('packing-bench'), { front: 0.9 }, (x) => near(d, x, 12))
      s.against(d.t('pallets-stack'), { front: 0 }, (x) => d.corner(x))
    }
  }
  const truck = d.t(s.area > 150 ? 'forklift' : 'pallet-truck')
  const at = truck && s.roomiest(truck.spec.w, truck.spec.d, { most: 0.8, least: 0.2, near: s.doors[0]?.at })
  if (truck && at) s.tryAt(truck, at)
  for (let i = s.had.filter((a) => /^pallet (of|with)|^pallet,/i.test(a.name)).length; i < Math.min(4, Math.round(s.area / 60)); i++) s.against(d.any(i % 2 ? 'pallet-wrapped' : 'pallet-boxes'), { front: 0 }, (x) => near(d, x, 10) + d.corner(x) * 0.2)
}
function stores(d: Doing) {
  const { s } = d
  const work = !d.home && s.area > 14
  if (d.more('racking')) {
    const id = work ? 'shelving-long-span-full' : 'shelving-boltless-full'
    const n = Math.max(1, Math.min(24, Math.round(s.area / (work ? 5 : 2.6))))
    const put = d.lineUp(Array.from({ length: n }, () => id), { front: work ? 0.9 : 0.65 })
    if (s.area > 45) d.rows({ w: 2, d: 1.24, parts: [{ id, x: 0, y: 0.31 }, { id, x: 0, y: -0.31, turn: 2 }] }, { gap: [0, 1.3], edge: 0.6, ht: 2, most: Math.round(s.area / 9) })
    if (!put.length) d.miss('shelving')
  }
  if (s.area > 6) s.against(d.t('step-ladder-6'), { front: 0 }, (x) => d.corner(x))
  if (work) s.against(d.t('sack-truck'), { front: 0 }, (x) => d.corner(x) + near(d, x))
  if (s.area > 4) s.against(d.t('packing-boxes'), { front: 0 }, (x) => d.corner(x))
}
/** `middle`: with benches out on the floor of a big one. */
function workshop(d: Doing, middle = true) {
  const { s } = d
  driveIn(d, 3)
  if (d.more('bench')) {
    const put = d.lineUp(['workbench-vice', ...Array.from({ length: Math.min(4, Math.floor(s.area / 16)) }, () => 'workbench')], { front: 0.9, score: (x) => x.long * 0.2 + (s.windows.some((w) => w.side === x.side) ? 0.5 : 0) })
    if (!put.length) d.miss('a workbench')
    if (put[0]) d.over(d.t('tool-board'), put[0], 0.05)
    s.onTop(d.t('bench-grinder'), put.find((x) => x.t!.spec.top), 0.3, 0)
    if (middle && s.area > 45) d.rows({ w: 1.5, d: 1.45, parts: [{ id: 'workbench', x: 0, y: 0.355 }, { id: 'workbench', x: 0, y: -0.355, turn: 2 }] }, { gap: [1.2, 1.4], edge: 1, most: Math.round(s.area / 30) })
  }
  s.against(d.t('tool-chest'), {}, (x) => d.corner(x) * 0.5)
  s.against(d.t('pillar-drill'), { front: 0.7 }, (x) => d.corner(x) * 0.2)
  s.against(d.t('compressor-small'), { front: 0.3 }, (x) => d.corner(x))
  if (d.more('cabinet')) s.against(d.t('cupboard-steel'), {}, (x) => d.corner(x) * 0.5)
  if (d.more('racking')) d.lineUp(Array.from({ length: Math.max(1, Math.min(4, Math.round(s.area / 15))) }, () => 'shelving-boltless-full'), { front: 0.7 })
}
/** Lifts, with room to walk round what is up on them, and the way through each the way that a car comes in. */
function motor(d: Doing) {
  const { s } = d
  const lift = d.any('car-lift-2')
  const by = [...s.doors].sort((x, y) => y.o.width - x.o.width)[0]
  const n = by && s.sides[by.side].f.n
  if (lift && s.l.height > 3.3 && !s.had.some((a) => /car lift/i.test(a.name))) if (!d.rows({ w: 3.5, d: 4.6, parts: [{ id: 'car-lift-2', x: 0, y: 0 }] }, { gap: [0.5, 1.5], edge: 0.3, ht: 2.9, most: Math.max(1, Math.round(s.area / 40)), ...(n && { turns: [Math.atan2(n.x, -n.y)] }) })) d.miss('a car lift')
  workshop(d, false)
  s.against(d.t('tyre-rack'), { front: 0.6 }, (x) => d.corner(x))
  for (const id of ['engine-crane', 'trolley-jack', 'oil-drum']) s.against(d.t(id), { front: 0 }, (x) => d.corner(x))
}

// ───────────────────────── Where people are looked after ─────────────────────────

function gym(d: Doing) {
  const { s } = d
  if (s.had.some((a) => /treadmill|exercise bike|dumbbell/i.test(a.name))) return
  const n = Math.max(1, Math.round(s.area / 14))
  const list = d.home ? ['treadmill', 'exercise-bike'] : [...Array.from({ length: n }, () => 'treadmill'), ...Array.from({ length: n }, () => 'cross-trainer'), ...Array.from({ length: n }, () => 'exercise-bike'), ...Array.from({ length: Math.round(n / 2) }, () => 'rowing-machine')]
  // looking out of the windows where there are any
  const put = d.lineUp(list, { front: 0.6, gap: 0.45, score: (x) => x.long * 0.2 + (s.windows.some((w) => w.side === x.side) ? 1 : 0) })
  if (!put.length) d.miss('machines to train on')
  s.against(d.t('dumbbell-rack'), { front: 0.9 }, (x) => Math.min(1, x.left, x.right) * 0.3)
  if (s.area > 16) for (const id of ['weights-bench', ...(s.area > 35 ? ['squat-rack'] : [])]) {
    const t = d.t(id)
    const at = t && s.roomiest(t.spec.w, t.spec.d, { most: 0.8, least: 0.3 })
    if (t && at) s.tryAt(t, at)
  }
  d.onWall(d.t('mirror-long'))
  if (!d.home) {
    s.against(d.t('water-cooler-plumbed'), { front: 0.4 }, (x) => near(d, x))
    s.against(d.t('gym-mats'), { front: 0 }, (x) => d.corner(x))
  }
}
function salon(d: Doing) {
  const { s } = d
  if (!s.had.some((a) => /mirror station|styling chair/i.test(a.name))) {
    const n = Math.max(1, Math.min(10, Math.round(s.area / 7)))
    let put = 0
    for (let i = 0; i < n; i++) {
      const one = s.against(d.any('mirror-station'), { front: 1.4, hands: 0.3 }, (x) => d.corner(x) * 0.3 + (s.windows.some((w) => w.side === x.side) ? 0 : 0.5))
      if (!one) break
      put++
      s.tryAt(d.any('styling-chair'), { ...s.on(one.a, 0, 0.98), angle: one.a.angle + Math.PI }, { front: 0, not: new Set([one.a.id]) })
    }
    if (!put) d.miss('somewhere to cut hair')
    d.lineUp(s.area > 20 ? ['hair-wash-basin', 'hair-wash-basin'] : ['hair-wash-basin'], { front: 0.5, score: (x) => d.toDoor(x) * 0.2 })
    s.against(d.t('salon-trolley'), { front: 0 }, (x) => d.corner(x))
    if (s.area > 16) s.against(d.t('dryer-hooded'), { front: 0.4 }, (x) => d.corner(x))
  }
  if (d.home) return
  if (s.area > 18) counter(d, 'glass-counter')
  if (d.more('armchair')) d.lineUp(['tub-chair', 'tub-chair'], { front: 0.6, gap: 0.1, score: (x) => near(d, x) })
  sundries(d)
}
function clinic(d: Doing) {
  const { s } = d
  if (!s.had.some((a) => /couch|hospital bed/i.test(a.name)) && !s.against(d.t('treatment-couch'), { front: 0.8, soft: true }, (x) => d.corner(x) * 0.6 + d.toDoor(x) * 0.1)) d.miss('a couch')
  if (d.more('desk')) {
    const desk = s.against(d.t(s.area > 10 ? 'desk-1400' : 'desk-1200'), { soft: true }, (x) => 1 - Math.min(1, d.toWindow(x) * 0.3) + d.corner(x) * 0.2)
    sitAt(d, desk)
    // for whoever has come to be seen, at the end of it
    if (desk) for (const k of [1, -1]) if (s.tryAt(d.t('visitor-chair'), { ...s.on(desk.a, k * (desk.a.w / 2 + 0.4), 0.15), angle: desk.a.angle }, { front: 0.3 })) break
    s.onTop(d.t('blood-pressure-monitor'), desk, 0.4, 0)
  }
  if (d.more('basin')) s.against(d.t('basin-wall'), { front: 0.6 }, (x) => near(d, x) * 0.5)
  s.against(d.t('clinical-waste-bin'), { front: 0.3 }, (x) => d.corner(x))
  s.against(d.t('dressing-trolley'), { front: 0.3 }, (x) => d.corner(x))
  if (s.area > 11) s.against(d.t('cupboard-steel'), {}, (x) => d.corner(x))
  if (s.area > 8) d.onWall(d.t('eye-chart'))
}
function dentist(d: Doing) {
  const { s } = d
  units(d, [{ what: 'sink', id: 'sink-unit', small: 'sink-unit-butler' }], 2.6, false)
  // one that is no deeper than the worktop
  const tops = s.planned.filter((x) => x.thing.spec.code === 'KUN' && x.asset.h < 0.1 && x.asset.w > 0.55)
  first(tops, (x) => s.onTop(d.t('autoclave'), { a: x.asset, t: x.thing }, 0, 0, { size: { d: 0.56 } }))
  if (!s.had.some((a) => /dentist/i.test(a.name))) {
    const t = d.t('dentist-chair')
    const at = t && s.roomiest(t.spec.w, t.spec.d, { most: 0.9, least: 0.1 })
    if (t && at) {
      const one = s.tryAt(t, at)
      if (one) for (const k of [1, -1]) if (s.tryAt(d.t('dentist-stool'), { ...s.on(one.a, k * 0.95, -0.5), angle: one.a.angle + (k * Math.PI) / 2 }, { front: 0 })) break
    } else d.miss("a dentist's chair")
  }
  if (d.more('desk')) sitAt(d, s.against(d.t('desk-1200'), { soft: true }, (x) => d.corner(x) * 0.4))
  if (d.more('basin')) s.against(d.t('basin-wall'), { front: 0.6 }, (x) => near(d, x) * 0.5)
  s.against(d.t('clinical-waste-bin'), { front: 0.3 }, (x) => d.corner(x))
}

/** Cubicles along one wall and basins along another, with urinals where it is for men. */
function toilets(d: Doing) {
  const { s } = d
  const men = d.called(/\b(gents|men|male|boys)\b/i)
  const n = Math.max(1, Math.round(s.area / (men ? 8 : 5)))
  if (d.called(/access|disabled/i) || s.area < 5.5) {
    const put = suite(d, [...(s.area > 3 ? [{ ids: ['wc-accessible', 'basin-wall'] }, { ids: ['wc-accessible', 'basin-cloakroom'] }] : []), { ids: ['wc', 'basin-wall'] }, { ids: ['wc', 'basin-cloakroom'] }, { ids: ['wc'] }])
    if (!put) d.miss('a toilet')
  } else {
    if (d.more('wc') && !d.lineUp(Array.from({ length: Math.min(12, n) }, () => 'cubicle'), { front: 0.9, score: (x) => x.long * 0.3 + d.toDoor(x) * 0.05 }).length) d.miss('a toilet')
    if (men && !s.had.some((a) => /urinal/i.test(a.name))) d.lineUp(Array.from({ length: Math.max(1, Math.min(8, n)) }, () => 'urinal'), { front: 0.6, gap: 0.35 })
    const basins = d.more('basin') ? d.lineUp(Array.from({ length: Math.max(1, Math.min(8, n)) }, () => 'basin-wall'), { front: 0.6, gap: 0.15, score: (x) => near(d, x) * 0.5 + x.long * 0.1 }) : []
    for (const x of basins) d.over(d.any('bathroom-mirror'), x, 0.15)
  }
  d.onWall(d.t('paper-towels'), (x) => -Math.min(3, ...s.planned.filter((q) => q.thing.spec.code === 'BSN').map((q) => Math.hypot(q.asset.x - x.x, q.asset.y - x.y))) * 0.6)
  if (d.more('bin')) s.against(d.t('towel-bin'), { front: 0 }, (x) => d.corner(x) + near(d, x) * 0.3)
}
function lockers(d: Doing) {
  const { s } = d
  if (s.had.some((a) => /locker/i.test(a.name))) return
  const n = Math.max(1, Math.min(14, Math.round(s.area / 4)))
  if (!d.lineUp(Array.from({ length: n }, () => 'lockers-three-2'), { front: 0.8 }).length) d.miss('lockers')
  if (s.area > 9) d.rows({ w: 1.5, d: 0.4, parts: [{ id: 'changing-bench', x: 0, y: 0 }] }, { gap: [0.05, 1.4], edge: 0.6, most: Math.max(1, Math.round(s.area / 12)), ht: 1.8 })
}
