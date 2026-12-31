// So many of one thing in a room, each where somebody who carried it in would put it down: chairs up to a table, a kettle on a worktop, a
// mirror over a basin, a wardrobe against a wall, lockers in a row, a table out on the floor. Where it was said where it goes, it goes there,
// or as near to there as there is room for it. As much is kept clear as when a whole room is furnished: see space.ts.
//
// It wants the shelf, as furnish.ts does.

import { bbox, interiorPoint, v } from '../geom/geom'
import { putInRoom } from './assets'
import { facing, sortOf, type Doing } from './fitout'
import { doingIn, type At } from './furnish'
import { bodyFrom, landing } from './landing'
import { libOf } from './library'
import type { Ask, Model, Place, Planned, Size, Stood } from './space'
import type { Asset, Project, Vec2 } from './types'

/** Where it was said to go. With nothing said it goes where one of those is most likely to be. */
export interface Where {
  /** Against, or on, the walls of the room that look this way: down the page for the wall along the top of it. */
  wall?: Vec2
  /** The middle of it so far along that side of the room, from the left of it as it is drawn, or from the top. */
  along?: number
  /** The middle of it here. */
  at?: Vec2
  /** The way that its front looks. */
  look?: Vec2
  /** How high its foot is. */
  h?: number
  size?: Size
  tints?: readonly string[]
  name?: string
}

const QUARTER = Math.PI / 2
const SEATS = new Set(['CHR', 'OCH', 'STL'])
/** What goes in rows out on the floor when there are many of it. How far apart they are, along the row and from row to row: as far as there is room for, the most first. */
const ROWS: Record<string, [number, number][]> = {
  CHR: [[0.05, 0.5], [0.03, 0.35]],
  OCH: [[0.15, 0.6], [0.05, 0.4]],
  STL: [[0.3, 0.6], [0.1, 0.4]],
  BEN: [[0.4, 0.6], [0.1, 0.45]],
  TBL: [[0.9, 1.5], [0.7, 1.1], [0.5, 0.8]],
  DSK: [[0.6, 1.1], [0.1, 0.95]],
}
/** What has the next one of it beside it, and how far off. The rest are put wherever there is room, one after another. */
const NEXT: Record<string, number> = { STG: 0, SHF: 0, CBD: 0, WRD: 0, CHD: 0, KUN: 0, SNK: 0, SST: 0, RCK: 0, CTR: 0, BAR: 0, DSP: 0, SAF: 0.02, BIN: 0.02, TLS: 0.02, WKB: 0, CHR: 0.04, OCH: 0.1, STL: 0.15, BEN: 0.1, ARM: 0.25, URN: 0.36, WC: 0.5, BSN: 0.25, DSK: 0.6, BED: 0.9 }
/** What stands out on the floor, with room to get round it. */
const MIDDLE = /\btable\b|\bisland\b|treatment couch|massage|baby grand|drum kit/i
const BY_A_WALL = /console|dressing|bedside|side table|changing/i
/** What belongs in the middle of a length of wall. The rest is least in the way in a corner. */
const CENTRE = new Set(['SOF', 'BED', 'CBD', 'FIR', 'RAD', 'DSK', 'WHB'])

/** What a thing that is put on top of something would be put on, the likeliest first: by what it is, or by the shelf it comes from. */
const ONTO: [RegExp, RegExp][] = [
  [/^tv\b|sound bar|set-top|dvd|games console/i, /tv unit|chest of|sideboard|console/i],
  [/bedside|clock radio|baby monitor|electric blanket/i, /bedside|\bbed\b|chest of/i],
  [/lamp/i, /bedside|side table|console|\bdesk|chest of|sideboard/i],
  [/^till|card machine|cash counter|barcode|scales with/i, /counter|\bdesk/i],
  [/^computers|^leads|^monitor|letter trays|desk screen|globe on/i, /\bdesk|meeting table|filing|office cupboard|counter/i],
  [/^kitchen/i, /worktop|kitchen (base|drawers|island)|steel bench|filing|dining table/i],
  [/^catering/i, /steel bench|counter|worktop|kitchen (base|drawers|island)/i],
  [/^tools|^garden tools|bench vice|small parts|tool box/i, /workbench|\btool|bench/i],
  [/^personal|^health/i, /dressing|vanity|chest of|bedside|trolley|steel bench/i],
  [/^laundry/i, /worktop|washing|dryer|table/i],
  [/^sound|^play/i, /tv unit|sideboard|bookcase|chest of|\bdesk/i],
  [/^decor|^plants/i, /coffee table|sideboard|console|side table|chest of|dining table/i],
]
/** Those that are served at from behind, and what whoever serves there looks at: that is turned to them, and not to the customer. */
const SERVED = /reception desk|(till|shop|bar|coffee|serving) counter|^counter/i
const LOOKED_AT = /^till|^computer|^monitor|^laptop|card machine|cash counter|telephone/i

/** What is hung by something else, and whether it is right over that. */
const BY: { is: RegExp; at: RegExp; over?: true }[] = [
  { is: /bathroom mirror|mirror cabinet|^mirror, (round|arched)/i, at: /\bbasin|vanity/i, over: true },
  { is: /soap dispenser|paper towel|towel ring/i, at: /\bbasin|vanity/i },
  { is: /toilet roll|grab rail|drop-down/i, at: /^toilet\b(?! roll)|^wc\b/i },
  { is: /wall unit|kitchen shelves|steel shelf/i, at: /worktop|kitchen (base|drawers)|steel bench/i, over: true },
  { is: /extraction canopy|cooker hood/i, at: /cooker(?! hood)|\bhob\b|\brange\b|\boven\b/i, over: true },
  { is: /^tv\b/i, at: /tv unit|sideboard/i, over: true },
  { is: /^pictures?\b|picture light/i, at: /\bsofa\b|\bbed\b(?!side)|fireplace|sideboard|console/i, over: true },
]
const AT_THE_DOOR = /coat|\bkey (safe|cabinet)|clocking|fire exit/i
/** What everybody in a row looks at. */
const BOARD = /whiteboard|blackboard|interactive board|projector screen|lectern|pulpit|\bstage\b|\baltar\b|video wall/i
/** What people sit before, and where they sit to look at it. */
const WATCHED = /tv unit|\btv\b|fireplace|^fire\b|\bstove\b/i

/** So many of a thing in a room, as many as there is room for. They are put in the room's own list of what is planned as they are found a place. */
export function setDown(d: Doing, t: Model, n = 1, where: Where = {}): Stood[] {
  const { s } = d
  const was = s.planned.length
  const left = () => n - (s.planned.length - was)
  const { stands, code } = t.spec
  const go = stands === 'top' ? onSomething : stands === 'wall' ? onAWall : stands === 'ceiling' ? overhead : onTheFloor
  if (code === 'CUR' && !where.at && where.along === undefined) d.dress(/curtain/i.test(t.name) ? 'curtains' : 'blinds', { t, ...(where.wall && { side: (i) => same(s.sides[i].f.n, where.wall!) }), ...askOf(where) })
  else {
    if (stands === 'floor' && !where.at && !where.wall) {
      if (SEATS.has(code) && !where.look) satAt(d, t, n, where)
      if (ROWS[code] && left() > 5) inRows(d, t, left(), where)
    }
    for (let last: Stood | undefined; left() > 0; ) {
      const one: Stood | undefined = (last && nextTo(d, t, last, where)) ?? go(d, t, where)
      if (!one) break
      last = one
    }
  }
  return s.planned.slice(was).map((x) => ({ a: x.asset, t: x.thing }))
}

/** One more of a thing in a room, to go on the job with `putIn`: where one of those would be, or out on the floor if there is no room left for it there. Give it the job itself, and not a draft of it. */
export function oneMore(p: Project, at: At, t: Model): Planned {
  const copy = { ...p, assets: [...p.assets] }
  const d = doingIn(copy, at)
  if (!setDown(d, t).length) putInRoom(copy, d.s.put(t, { ...interiorPoint(at.r.poly), angle: 0 }, { front: 0 }).a.id, at.l.id, at.r.id)
  return d.s.planned[0]
}

const askOf = (w: Where, more: Ask = {}): Ask => ({ ...(w.size && { size: w.size }), ...(w.h !== undefined && { h: w.h }), ...(w.tints && { tints: w.tints }), ...(w.name && { name: w.name }), ...more })
/** The way round that something is for its front to look a way. */
const turned = (look: Vec2): number => Math.atan2(-look.x, look.y) + 0
const back = (a: Vec2): Vec2 => v(-a.x, -a.y)
const same = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y > 0.9
const far = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)
const sizeOf = (t: Model, w: Where) => ({ w: w.size?.w ?? t.spec.w, d: w.size?.d ?? t.spec.d, ht: w.size?.ht ?? t.spec.ht })
/** All that is in the room, with what has been put in it so far. */
const there = (d: Doing): Asset[] => [...d.s.had, ...d.s.planned.map((x) => x.asset)]

/** How well a place against a wall does for where it was said to go, or nothing if it is not there at all. */
function said(d: Doing, w: Where, usual: (x: Place) => number): (x: Place) => number | undefined {
  const { minX, minY } = bbox(d.s.r.poly)
  return (x) => {
    const { n } = d.s.sides[x.side].f
    if (!same(n, w.wall ?? w.look ?? n)) return undefined
    if (w.along !== undefined) return -Math.abs((Math.abs(n.y) > 0.7 ? x.x - minX : x.y - minY) - w.along)
    return w.at ? -far(x, w.at) : usual(x)
  }
}

/** The next one along from the last, in line with it. */
function nextTo(d: Doing, t: Model, last: Stood, w: Where): Stood | undefined {
  const { s } = d
  const { code, stands } = t.spec
  const gap = NEXT[code] ?? (stands === 'floor' && t.spec.elec && t.spec.w > 0.4 ? 0.02 : w.at ? 0.1 : undefined)
  if (gap === undefined || (stands !== 'floor' && stands !== 'wall')) return undefined
  const by = last.a.w + gap
  const on = stands === 'wall' ? s.behind(last.a) : undefined
  for (const hand of [1, -1]) {
    const one = stands === 'floor' ? s.tryAt(t, { ...s.on(last.a, hand * by, 0), angle: last.a.angle }, askOf(w)) : on && s.hang(t, on.side, on.s + hand * by, askOf(w))
    if (one) return one
  }
  return undefined
}

function onAWall(d: Doing, t: Model, w: Where): Stood | undefined {
  const { s } = d
  const clear = (x: Place) => Math.min(1, x.left, x.right) * 0.8
  const by = w.at || w.along !== undefined ? undefined : BY.find((x) => x.is.test(t.name))
  const bases = by ? there(d).filter((a) => by.at.test(a.name)) : []
  if (by?.over)
    for (const a of bases) {
      const at = s.behind(a)
      if (!at || (w.wall && !same(s.sides[at.side].f.n, w.wall))) continue
      const one = s.hang(t, at.side, at.s, askOf(w, { h: w.h ?? Math.max(t.spec.h ?? 1, a.h + a.ht + 0.15) }))
      if (one) return one
    }
  const usual = bases.length ? (x: Place) => clear(x) * 0.2 - Math.min(...bases.map((a) => far(a, x))) : AT_THE_DOOR.test(t.name) ? (x: Place) => -d.toDoor(x) : clear
  return s.against(t, askOf(w, { front: 0 }), said(d, w, usual))
}

/** Hung from the ceiling, over the middle of the room, and the next ones along from there. */
function overhead(d: Doing, t: Model, w: Where): Stood | undefined {
  const { s } = d
  const { w: wd, d: dp, ht } = sizeOf(t, w)
  const h = Math.max(0, s.l.height - ht)
  const free = w.at && !s.had.concat(s.planned.map((x) => x.asset)).some((a) => a.h + a.ht > h + 0.02 && far(a, w.at!) < (wd + dp) / 4 + (a.w + a.d) / 4)
  const at = free ? { ...w.at!, angle: 0 } : s.roomiest(wd + 0.4, dp + 0.4, { most: 0.2, ...(w.at && { near: w.at }) })
  return at && s.put(t, { x: at.x, y: at.y, angle: w.look ? turned(w.look) : at.angle, h }, askOf(w, { front: 0, h }))
}

/** On top of what is there to stand it on, or on the floor where there is nothing. */
function onSomething(d: Doing, t: Model, w: Where): Stood | undefined {
  const { s } = d
  const all = there(d).filter((a) => {
    const spec = libOf(s.p, a.lib)?.spec
    return spec?.t === 'model' && !!spec.top && spec.stands !== 'top'
  })
  const likes = ONTO.filter(([is]) => is.test(t.name) || is.test(t.group)).map(([, on]) => on)
  const rank = (a: Asset) => {
    const i = likes.findIndex((on) => on.test(a.name))
    // not in the sink, nor on what is boiling
    return (i < 0 ? 20 : i * 2) + (/\bsink\b|\bhob\b|cooker/i.test(a.name) ? 9 : 0)
  }
  const wall = (a: Asset) => {
    const at = s.behind(a)
    return !!at && same(s.sides[at.side].f.n, w.wall!)
  }
  const bases = w.at ? all.filter((a) => far(a, w.at!) < Math.hypot(a.w, a.d) / 2 + 0.6).sort((a, b) => far(a, w.at!) - far(b, w.at!)) : all.filter((a) => !w.wall || wall(a)).sort((a, b) => rank(a) - rank(b))
  const steps = [0, 0.18, -0.18, 0.34, -0.34, 0.42, -0.42]
  for (const a of bases) {
    const own = w.at && s.on({ x: 0, y: 0, angle: -a.angle }, w.at.x - a.x, w.at.y - a.y)
    const tries = own ? [[own.x / a.w, own.y / a.d], [own.x / a.w, 0], ...steps.map((x) => [x, 0])] : steps.map((x) => [x, 0])
    const turn = w.look ? Math.round((turned(w.look) - a.angle) / QUARTER) : SERVED.test(a.name) && LOOKED_AT.test(t.name) ? 2 : undefined
    for (const [x, y] of tries) {
      const one = Math.abs(x) <= 0.6 && Math.abs(y) <= 0.6 ? s.onTop(t, { a }, x, y, askOf(w, { turn })) : undefined
      if (one) return one
    }
  }
  const floor = askOf(w, { front: 0, soft: true })
  return s.against(t, floor, said(d, w, (x) => d.corner(x) - d.toPoint(x, 'socket2', 'socket1', 'socket-usb') * 0.2)) ?? (w.at && nearest(d, t, w.at, [0], floor))
}

function onTheFloor(d: Doing, t: Model, w: Where): Stood | undefined {
  const { s } = d
  const size = sizeOf(t, w)
  const { w: wd, d: dp } = size
  const free = askOf(w, { front: 0, soft: true })
  const turns = w.look ? [turned(w.look)] : s.turns
  if (w.at) {
    // against the wall or in the row that it is beside, and just where it was said if it is by nothing
    const to = w.look ? { ...w.at, angle: turns[0] } : landing(s.p, bodyFrom(t, size), { buildingId: s.b.id, levelId: s.l.id, ...w.at }, {})
    const one = to && far(to, w.at) < 0.8 ? s.tryAt(t, to, free) : undefined
    if (one) return one
    const beside = s
      .places(t, free)
      .filter((x) => far(x, w.at!) < 0.8 && (!w.look || same(s.sides[x.side].f.n, w.look)))
      .sort((a, b) => far(a, w.at!) - far(b, w.at!))
    for (const x of beside.slice(0, 8)) {
      const put = s.tryAt(t, x, free)
      if (put) return put
    }
    return nearest(d, t, w.at, turns, free)
  }
  const usual = watching(d, t) ?? ((x: Place) => (CENTRE.has(t.spec.code) ? Math.min(1.2, x.left, x.right) * 0.5 : d.corner(x) * 0.5 + Math.min(3, d.toDoor(x)) * 0.05))
  const byWall = () => s.against(t, askOf(w), said(d, w, usual)) ?? s.against(t, free, said(d, w, usual))
  if (w.wall) return byWall()
  if (size.ht < 0.06) return nearest(d, t, middleOf(d), turns, free, 9)
  const near = beside(d, t, w)
  if (near) return near
  if (!w.look && ((MIDDLE.test(t.name) && !BY_A_WALL.test(t.name)) || t.spec.code === 'GAM')) {
    const at = s.roomiest(wd, dp, { most: 0.9, least: 0.3, turns }) ?? s.roomiest(wd, dp, { most: 0.9, turns })
    const one = at && s.tryAt(t, at, free)
    if (one) return one
  }
  const one = byWall()
  if (one) return one
  const at = s.roomiest(wd, dp, { most: 0.6, turns })
  return at && s.tryAt(t, at, free)
}

/** Sofas are before the television or the fire, and that is before them. */
function watching(d: Doing, t: Model): ((x: Place) => number) | undefined {
  const sits = (name: string) => ['sofa', 'armchair'].includes(sortOf(name) ?? '')
  const others = WATCHED.test(t.name) ? there(d).filter((a) => sits(a.name)) : sits(t.name) ? there(d).filter((a) => WATCHED.test(a.name) || (a.lib === undefined && a.kind === 'fire')) : []
  if (!others.length) return undefined
  return (x) => {
    const f = facing(x.angle)
    return Math.max(
      ...others.map((a) => {
        const to = v(a.x - x.x, a.y - x.y)
        const [out, off] = [to.x * f.x + to.y * f.y, Math.abs(to.x * f.y - to.y * f.x)]
        return (same(back(facing(a.angle)), f) ? 2 : 0) + (out > 1.2 ? 1 : 0) - off * 0.6 - Math.abs(out - 3) * 0.1
      }),
    )
  }
}

/** What goes with something else that is there: a table before the sofa, and one on either side of the bed. */
function beside(d: Doing, t: Model, w: Where): Stood | undefined {
  const { s } = d
  const all = (...sorts: string[]) => there(d).filter((a) => sorts.includes(sortOf(a.name) ?? ''))
  const ask = askOf(w, { front: 0 })
  if (sortOf(t.name) === 'coffee')
    for (const a of all('sofa')) {
      const one = s.tryAt(t, { ...s.on(a, 0, a.d / 2 + 0.42 + sizeOf(t, w).d / 2), angle: a.angle }, ask)
      if (one) return one
    }
  const by = sortOf(t.name) === 'bedside' ? all('bed') : /side table|(floor|standard|tall|reading) lamp|lamp, (floor|standard)/i.test(t.name) ? all('sofa', 'armchair') : []
  for (const a of by) for (const hand of [1, -1] as const) {
    const one = d.beside(t, { a }, hand, ask)
    if (one) return one
  }
  return undefined
}

const isDesk = (a: Asset) => sortOf(a.name) === 'desk'
const isTable = (a: Asset) => a.ht > 0.6 && a.ht < 1 && (/(dining|meeting|canteen|café|kitchen|breakfast|card|trestle|training|garden|round|square) table|^table\b|^picnic/i.test(a.name)) && !/with (two|four|six|eight|chairs|benches)|side table|coffee/i.test(a.name)

/** Chairs and stools up to what there is to sit at, so many to each. One is enough for a desk. */
function satAt(d: Doing, t: Model, n: number, w: Where) {
  const { s } = d
  const was = s.planned.length
  const left = () => n - (s.planned.length - was)
  const all = there(d)
  if (/bar stool/i.test(t.name)) {
    for (const a of all.filter((x) => /bar counter|island|high table|poseur|breakfast bar/i.test(x.name))) {
      // along the side of it that the customers are on
      const each = Math.max(1, Math.floor((a.w - 0.06) / (t.spec.w + 0.15)))
      for (let i = 0; i < each && left() > 0; i++) s.tryAt(t, { ...s.on(a, ((i + 0.5) / each - 0.5) * a.w, a.d / 2 + t.spec.d / 2 - 0.1), angle: a.angle + Math.PI }, { front: 0, not: new Set([a.id]) })
    }
  } else {
    // a chair for a desk goes to a desk, and one for a table to a table, as long as there is one
    const office = t.spec.code === 'OCH'
    const seats = all.filter((a) => /\bchair\b|\bstool\b/i.test(a.name))
    const desks = all.filter((a) => isDesk(a) && !seats.some((x) => far(x, s.on(a, 0, a.d / 2 + 0.3)) < 0.6))
    const tables = all.filter(isTable)
    const atDesks = () => desks.forEach((a) => left() > 0 && d.chairs(t, { a }, 1, { tuck: office ? 0.1 : 0.15 }))
    const atTables = () => {
      const round = (a: Asset) => ({ round: /round/i.test(a.name) })
      tables.forEach((a, i) => left() > 0 && d.chairs(t, { a }, Math.ceil(left() / (tables.length - i)), round(a)))
      // those that one had no room for go wherever there is a side of another to sit at
      tables.forEach((a) => left() > 0 && d.chairs(t, { a }, left(), round(a)))
    }
    for (const go of office ? [atDesks, atTables] : [atTables, atDesks]) go()
  }
  if (w.tints || w.name) for (const x of s.planned.slice(was)) Object.assign(x.asset, w.tints && { tints: [...w.tints] }, w.name && { name: w.name })
}

/** Rows of them on the floor, all looking one way, with a way through between the rows. */
function inRows(d: Doing, t: Model, n: number, w: Where) {
  const { s } = d
  const size = sizeOf(t, w)
  const { code } = t.spec
  const table = code === 'TBL'
  // they look at whatever there is to look at, or else down the room with their backs to the door. A desk is sat at from the front of it
  const board = there(d).find((a) => BOARD.test(a.name))
  const door = s.doors[0]
  const ahead = board ? back(facing(board.angle)) : door && s.sides[door.side].f.n
  const look = w.look ?? (ahead && (code === 'DSK' ? back(ahead) : ahead))
  const turns = look && !table ? [turned(look)] : s.turns
  let best: { x: number; y: number; angle: number }[] = []
  for (const gap of ROWS[code]) {
    const at = d.grid(size, { gap, edge: SEATS.has(code) ? 0.02 : table ? 0.45 : 0.3, most: n, turns, ht: Math.max(size.ht, 1) })
    if (at.length > best.length) best = at
    if (best.length >= n) break
  }
  for (const q of best) s.tryAt(t, q, askOf(w, { front: 0 }))
}

/** Where people are in the room: before the sofa or beside the bed, or in the middle of it. */
function middleOf(d: Doing): Vec2 {
  const a = there(d).find((x) => ['sofa', 'bed'].includes(sortOf(x.name) ?? ''))
  if (a) return ((f) => v(a.x + f.x * (a.d / 2 + 0.6), a.y + f.y * (a.d / 2 + 0.6)))(facing(a.angle))
  return d.s.roomiest(0.6, 0.6, { most: 3, ht: 3 }) ?? d.s.r.poly[0]
}

/** As near to a place as there is room for it, and no further off than so much. */
function nearest(d: Doing, t: Model, at: Vec2, turns: readonly number[], ask: Ask, most = 1.5): Stood | undefined {
  const step = most > 3 ? 0.2 : 0.1
  let tries = 0
  for (let r = 0; r <= most; r += step) {
    const round = r ? Math.max(8, Math.round((2 * Math.PI * r) / 0.2)) : 1
    for (let i = 0; i < round; i++) {
      const k = (i / round) * 2 * Math.PI
      const q = { x: at.x + Math.cos(k) * r, y: at.y + Math.sin(k) * r }
      for (const angle of turns) {
        if (!d.s.clear(t, { ...q, angle }, ask)) continue
        const one = d.s.tryAt(t, { ...q, angle }, ask)
        // there is room for it all over, and wherever it stands somebody could not get past
        if (one || ++tries > 60) return one
      }
    }
  }
  return undefined
}
