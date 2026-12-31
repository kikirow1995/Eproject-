// The one door by which a thing for the library comes in: from the AI, a file, the account, somebody else's job, or a job of one's own
// that is being opened. Whoever wrote it, it is taken apart here and put together again out of what is known, or what is wrong with it is
// said in words. What has once been let in is let in for ever: a rule made stricter would take the chairs out of the jobs that people have
// already.
//
// It is no part of what the first page waits for. It is fetched with the shelf, which hands it to library.ts to read with.

import { ROOM_TYPES } from './catalog'
import { bag, colour, fields, isId, number, plain, spare, words, type Bag, type Rule, type Rules, type Say } from './fields'
import { LIMITS, type ConservatoryPart, type LibThing, type ModelSpec, type OpeningPart, type PartSpec, type PiecePart, type WallPart } from './library'
import { bake, crossed, measure, mm, tidyLine, type Again, type P2, type Shape, type V3 } from './look3'
import { asStyle, STYLES } from './openstyles'
import { readTexture } from './surfaces'
import type { Elec, ID, Opening, Roof, Vec2 } from './types'

/** What the reader is told by whoever asks, beyond what is in the thing. */
export interface Know {
  /** The kinds of wired item that there are. */
  kinds?: ReadonlySet<string>
  /** Letters that are spoken for: listed equipment and wired items are numbered with them. */
  codes?: ReadonlySet<string>
  /** It is from the account itself, which says how it stands. */
  account?: true
}
/** `thing`: only where nothing is wrong with it. `eased`: what was left out of it, or taken as something else, which is no reason not to have it. */
export interface Read {
  thing?: LibThing
  wrong: string[]
  eased: string[]
}
/** Something with more than this wrong with it is wrong altogether. */
const ENOUGH = 12

/** Words that there have to be, and `what` for. */
function must(v: unknown, most: number, at: string, what: string, say: Say): string {
  let bad = false
  const w = words(v, most, at, { ...say, wrong: (q) => ((bad = true), say.wrong(q)) })
  if (!w && !bad) say.wrong(`${at}: ${what}`)
  return w
}

/** Whatever has come from outside, made into a thing that is safe to keep and quick to draw, or into words that say what is wrong with it. */
export function readThing(raw: unknown, know: Know = {}): Read {
  try {
    return readPlain(bag(plain(raw)), know)
  } catch (e) {
    return { wrong: [e instanceof RangeError ? `there is far too much in it: ${LIMITS.letters} letters is the most, all of it written down` : 'it cannot be read: it has to be words, numbers and lists, and nothing else'], eased: [] }
  }
}

function readPlain(x: Bag, know: Know): Read {
  const wrong: string[] = []
  const eased: string[] = []
  const put = (list: string[]) => (w: string) => void (list.length < ENOUGH && !list.includes(w) && list.push(w))
  const say: Say = { wrong: put(wrong), eased: put(eased) }
  const spec = bag(x.spec)
  const { kind } = fields({ kind: x.kind }, { kind: ['item', 'asset', 'texture', 'part'] }, '', say) as Pick<LibThing, 'kind'>
  if (!isId(x.id)) say.wrong('id: letters and numbers, no more than 60 of them')
  const v = x.v === undefined ? 1 : number(x.v, 1, 1e9)
  if (!v || v % 1) say.wrong('v: a whole number, from 1 up')
  const updated = typeof x.updated === 'string' && /^\d{4}-\d\d-\d\d[\dT:.Z+-]{0,25}$/.test(x.updated) ? x.updated : undefined
  if (x.updated !== undefined && !updated) say.eased('updated: that is no date')
  const [name, about, group] = [must(x.name, LIMITS.name, 'name', 'what it is called', say), words(x.words, LIMITS.words, 'words', say), must(x.group, LIMITS.group, 'group', 'what it is filed under', say)]
  // who made it, how it stands and what was said of it are no part of the thing, which is as good without them
  const beside: Say = { ...say, wrong: say.eased }
  const { made, state } = fields({ made: x.made, state: know.account && x.state }, { made: ['?', 'app', 'ai', 'you'], state: ['?', 'mine', 'offered', 'taken', 'no', 'shared'] }, '', beside) as Pick<LibThing, 'made' | 'state'>
  const [by, answer] = [words(x.by, LIMITS.name, 'by', beside, true), know.account ? words(x.answer, LIMITS.words, 'answer', beside, true) : '']
  spare(x, { id: 0, v: 0, kind: 0, name: 0, words: 0, group: 0, spec: 0, made: 0, by: 0, state: 0, answer: 0, updated: 0 }, '', say)
  const t = kind === 'texture' || kind === 'part' ? kind : 'model'
  if (kind && spec.t !== undefined && spec.t !== t) say.wrong(`spec.t: ${t}, or left out`)
  const got = !kind ? undefined : t === 'texture' ? readTexture(spec, say) : t === 'part' ? readPart(spec, say) : readModel(spec, know, say)
  const letters = got ? JSON.stringify(got).length : 0
  if (letters > LIMITS.letters) say.wrong(`it is ${letters} letters written down, and ${LIMITS.letters} is the most`)
  if (wrong.length || !got) return { wrong: wrong.length ? wrong : ['there is nothing in it'], eased }
  const plugs = got.t === 'model' && !!got.elec
  if (plugs && kind !== 'asset') say.eased('kind: it plugs in, so it is an asset')
  return {
    thing: { id: x.id as ID, v: v!, kind: plugs ? 'asset' : kind, name, ...(about ? { words: about } : {}), group, spec: got, ...(made ? { made } : {}), ...(by ? { by } : {}), ...(state ? { state } : {}), ...(answer ? { answer } : {}), ...(updated ? { updated } : {}) },
    wrong,
    eased,
  }
}

const BIG = LIMITS.size
const SIZE = { many: 3, of: [0.001, BIG] } as const
/** What each of a shape may be, and then what every one of them has. Whoever is to write one is told it off these. */
export const SHAPES: Record<Shape['s'], Record<string, Rule>> = {
  box: { size: SIZE, r: [0, 1, '?'] },
  rod: { r: [0, BIG / 2], top: [0, BIG / 2, '?'], h: [0.001, BIG] },
  ball: { size: SIZE },
  lathe: {},
  push: { d: [0.001, BIG] },
}
export const EACH: Record<string, Rule> = { at: { many: 3, of: [-BIG, BIG], may: true }, turn: { many: 3, of: [-360, 360], may: true }, glow: [0, 1, '?'], is: ['?', 'mark', 'lamp'], skin: 'id?' }

/** Places on a drawing, [across, up], or nothing where any of them is not one. */
function points(v: unknown, least: number, across: number): P2[] | undefined {
  if (!Array.isArray(v) || v.length < least || v.length > LIMITS.pts) return undefined
  const out = v.map((q: unknown) => (Array.isArray(q) && q.length === 2 ? [number(q[0], across, BIG), number(q[1], -BIG, BIG)] : []))
  return out.every((q): q is P2 => q.length === 2 && q.every((n) => n !== undefined)) ? out : undefined
}
/** Whether an outline goes round something, once, and there is no more to be said about what is inside it. One that ends at the point that it started from is as good as one that is left to be closed. */
function sound(ps: P2[]): boolean {
  const line = tidyLine(ps)
  return line.length > 2 && !crossed(line)
}

function readShape(raw: unknown, tints: number, at: string, say: Say): Shape | undefined {
  const { s, tone, again, pts, ...x } = bag(raw)
  if (typeof s !== 'string' || !Object.hasOwn(SHAPES, s)) return say.wrong(`${at}s: one of ${Object.keys(SHAPES).join(', ')}`), undefined
  let good = true
  const mine: Say = { wrong: (w) => ((good = false), say.wrong(`${at}${w}`)), eased: (w) => say.eased(`${at}${w}`) }
  const got = fields(x, { ...SHAPES[s as Shape['s']], ...EACH }, '', mine)
  if (s === 'rod' && got.r === 0 && !got.top) mine.wrong('r: a rod is thick at one end at least')
  const no = /^t([1-4])$/.exec(typeof tone === 'string' ? tone : '')?.[1]
  const said = no ? (tone as string) : colour(tone)
  if (!said) mine.wrong('tone: a colour like #8a5a3c, or t1 to t4 for one that can be chosen')
  else if (no && +no > tints) mine.wrong(`tone: there is no colour ${no} in tints`)
  let line: P2[] | undefined
  if (s === 'lathe') {
    line = points(pts, 2, 0)
    if (!line) mine.wrong(Array.isArray(pts) && pts.length < 2 ? 'pts: a lathe needs at least two points' : `pts: from 2 to ${LIMITS.pts} of [out from the middle, up], and none of them less than nothing out`)
    else if (!line.some((q) => q[0] > 0) || line.every((q) => q[0] === line![0][0] && q[1] === line![0][1])) mine.wrong('pts: a lathe has to come out from the middle somewhere')
  } else if (s === 'push') {
    line = points(pts, 3, -BIG)
    if (!line) mine.wrong(Array.isArray(pts) && pts.length < 3 ? 'pts: an outline needs at least three points' : `pts: from 3 to ${LIMITS.pts} of [across, up]`)
    else if (!sound(line)) mine.wrong('pts: an outline goes round once, and does not cross or touch itself')
  } else if (pts !== undefined) mine.eased('pts is not used')
  const rows = Array.isArray(again) ? again : again ? [again] : []
  if (rows.length > 3) mine.wrong('again: three of them at the most')
  const more = rows.slice(0, 3).flatMap((q: unknown, i): Again[] => {
    const row = bag(q)
    const which = rows.length > 1 ? `again ${i + 1}, ` : 'again, '
    const k = fields(row, { n: { whole: [2, 60] }, round: 'yes', ...(row.round === true ? {} : { by: { many: 3, of: [-BIG, BIG] } }) }, which, mine) as { n: number; by: V3 }
    // all of them in one place are one of them
    if (k.by && !k.by.some((e) => e)) return mine.eased(`${which}by: no further on each time, so there is only the one`), []
    return [k]
  })
  if (!good) return undefined
  const { at: where, turn, ...rest } = got as { at?: V3; turn?: V3 }
  return { s, ...(line ? { pts: line } : {}), ...rest, at: where ?? [0, 0, 0], ...(turn?.some((q) => q) ? { turn } : {}), tone: said, ...(more.length ? { again: more } : {}) } as Shape
}

export const FUSES = [1, 2, 3, 5, 7, 10, 13]
export const ELEC = { cls: ['I', 'II', 'III'], watts: [0, 50000, '?'], sort: ['?', 'hand-held', 'portable', 'movable', 'stationary', 'fixed', 'IT', 'lead'] } satisfies Partial<Rules<Elec>>
function readElec(raw: unknown, say: Say): Elec {
  const { fuse, plug, lead, ...x } = bag(raw)
  const got = fields(x, ELEC, 'elec.', say) as unknown as Elec
  if (FUSES.includes(fuse as number)) got.fuse = fuse as number
  else if (fuse !== undefined && fuse !== null) say.wrong(`elec.fuse: one of ${FUSES.join(', ')}, or left out`)
  if (typeof plug === 'boolean') got.plug = plug
  else if (plug !== undefined && plug !== null) say.wrong('elec.plug: true or false, or left out')
  if (lead !== undefined && lead !== null) {
    const l = fields(bag(lead), { m: [0.1, 100, '?'], csa: [0.1, 35, '?'], detachable: 'yes' }, 'elec.lead.', say)
    if (lead !== bag(lead)) say.wrong('elec.lead: { m, csa, detachable }, or left out')
    if (Object.keys(l).length) got.lead = l
  }
  return got
}

function readModel(x: Bag, know: Know, say: Say): ModelSpec | undefined {
  const before = { n: 0 }
  const mine: Say = { ...say, wrong: (w) => (before.n++, say.wrong(w)) }
  const own = fields(
    { stands: x.stands ?? 'floor', h: x.h, top: x.top, solid: x.solid, kw: x.kw },
    { stands: ['floor', 'wall', 'ceiling', 'top'], h: [0, BIG, '?'], top: 'yes', solid: 'yes', kw: [0, 100, '?'] },
    '',
    mine,
  ) as Pick<ModelSpec, 'stands' | 'h' | 'top' | 'solid' | 'kw'>
  spare(x, { t: 0, w: 0, d: 0, ht: 0, stands: 0, h: 0, top: 0, solid: 0, code: 0, elec: 0, like: 0, kw: 0, above: 0, parts: 0, tints: 0 }, '', say)
  const elec = x.elec === undefined || x.elec === null ? undefined : readElec(x.elec, mine)
  // all that plugs in is numbered in one run, for whoever goes round testing it
  const code = elec ? 'APP' : typeof x.code === 'string' && /^[A-Z]{1,4}$/.test(x.code) ? x.code : ''
  if (!code) mine.wrong('code: one to four capital letters for its number to start with, such as OCH for an office chair')
  else if (!elec && know.codes?.has(code)) mine.wrong(`code: ${code} is what other equipment goes by, so it has to be something else`)
  else if (elec && x.code !== undefined && x.code !== code) say.eased('code: all that plugs in is numbered under APP')
  const like = x.like === undefined || x.like === null ? undefined : x.like
  if (like !== undefined && !(isId(like) && (!know.kinds || know.kinds.has(like)))) mine.wrong('like: the kind of wired item that it is, and there is none of that name')

  const colours = Array.isArray(x.tints) ? x.tints : []
  if (x.tints !== undefined && x.tints !== null && x.tints !== colours) mine.wrong('tints: a list of { name, tone }, or left out')
  if (colours.length > LIMITS.tints) mine.wrong(`tints: ${LIMITS.tints} colours at the most`)
  const tints = colours.slice(0, LIMITS.tints).map((q: unknown, i) => {
    const [name, tone] = [must(bag(q).name, LIMITS.group, `tints ${i + 1}, name`, 'what the colour is of, such as Seat', mine), colour(bag(q).tone)]
    if (!tone) mine.wrong(`tints ${i + 1}, tone: a colour like #8a5a3c, which it is until somebody chooses`)
    spare(bag(q), { name: 0, tone: 0 }, `tints ${i + 1}, `, say)
    return { name, tone: tone! }
  })
  const list = Array.isArray(x.parts) ? x.parts : []
  if (!list.length) mine.wrong('parts: there are none')
  if (list.length > LIMITS.parts) mine.wrong(`parts: ${list.length} of them, and ${LIMITS.parts} is the most. Use again for what there are several of`)
  const shapes = list.slice(0, LIMITS.parts).map((q: unknown, i) => readShape(q, tints.length, `part ${i + 1}, `, mine))
  const rings = x.above === undefined || x.above === null ? undefined : Array.isArray(x.above) && x.above.length && x.above.length <= LIMITS.parts ? x.above.map((q: unknown) => points(q, 3, -BIG)) : []
  if (rings && (!rings.length || !rings.every((q) => q && sound(q)))) mine.wrong(`above: outlines, each from 3 to ${LIMITS.pts} of [across, down the page]`)
  if (before.n) return undefined

  let parts = shapes as Shape[]
  const pieces = parts.reduce((n, q) => n + (q.again ?? []).reduce((k, g) => k * g.n, 1), 0)
  if (pieces > LIMITS.pieces) return say.wrong(`parts: they come to ${pieces} with every row counted, and ${LIMITS.pieces} is the most`), undefined
  const forms = bake({ parts })
  const corners = forms.reduce((n, q) => n + q.form.at.length / 3, 0)
  if (corners > LIMITS.corners) return say.wrong(`parts: they come to ${corners} corners, and ${LIMITS.corners} is the most: fewer balls and lathes, or fewer of them again`), undefined
  let m = measure(forms)
  // it stands on its foot with its middle over it, however it was drawn. What goes round in a ring does so about the middle, and cannot be
  // moved from there: such a one is taken to be as big as it would be if it went as far the other way
  const ring = parts.some((q) => q.again?.some((g) => 'round' in g))
  const by: V3 = [ring ? 0 : -m.x, -m.foot, ring ? 0 : -m.z]
  const moved = by.some((q) => Math.abs(q) > 0.0015)
  if (moved) {
    parts = parts.map((q) => ({ ...q, at: q.at.map((n, i) => mm(n + by[i])) as V3 }))
    // measured as it is kept, so that it comes to the same every time that it is read
    m = measure(bake({ parts }))
  }
  const both = (size: number, off: number) => (ring && Math.abs(off) > 0.0015 ? mm(size + 2 * Math.abs(off)) : size)
  const [w, d, ht] = [both(m.w, m.x), both(m.d, m.z), mm(m.ht - m.foot)]
  const [least, most] = [Math.min(w, d, ht), Math.max(w, d, ht)]
  if (most > BIG) return say.wrong(`parts: it is ${most} m the longest way, and ${BIG} is the most`), undefined
  if (least < 0.001) return say.wrong(`parts: it is ${w} across, ${d} deep and ${ht} high, and nothing is less than 0.001 any way`), undefined
  const far = parts.findIndex((q) => q.at.some((n) => Math.abs(n) > BIG))
  if (far >= 0) return say.wrong(`part ${far + 1}, at: too far out, once the thing has its middle over its foot. Draw its pts about their own middle, and let at say where that is`), undefined
  for (const [k, is] of Object.entries({ w, d, ht })) if (x[k] !== undefined && !(Math.abs((x[k] as number) - is) < 0.002)) say.eased(`${k}: it measures ${is}`)
  if (moved) say.eased(`parts: moved by ${by.map((q) => mm(q)).join(', ')}, to have its foot at 0 and its middle over it`)
  const above = (rings as P2[][] | undefined)?.map((q) => (moved ? q.map(([a, b]): P2 => [mm(a + by[0]), mm(b + by[2])]) : q))
  const out = above?.flat().find(([a, b]) => Math.abs(a) > w / 2 + 1 || Math.abs(b) > d / 2 + 1)
  if (out) return say.wrong(`above: ${out.join(', ')} is more than a metre outside of it, which is ${w} across and ${d} deep`), undefined
  return { t: 'model', w, d, ht, ...own, code, ...(elec ? { elec } : {}), ...(like ? { like: like as string } : {}), parts, ...(tints.length ? { tints } : {}), ...(above ? { above } : {}) }
}

const styles = (of: 'door' | 'window') => STYLES.filter((s) => s.of === of).map((s) => s.id)
const LEAVES = { whole: [1, 8], may: true } as const
const BARS = { whole: [0, 6], may: true } as const
/** What can be chosen of each part, and how much of it there may be. The menus and whoever writes one go by the table that the reader does. */
export const PARTS = {
  door: { style: styles('door'), width: [0.4, 8], height: [1.2, 6], sill: [0, 12], open: [0, 1, '?'], panels: LEAVES, bars: BARS, colour: 'colour?', frosted: 'yes' } satisfies Rules<Omit<OpeningPart, 'of' | 'out'>>,
  window: { style: styles('window'), width: [0.2, 12], height: [0.2, 6], sill: [0, 12], panels: LEAVES, bars: BARS, out: [0, 1.5, '?'], colour: 'colour?', frosted: 'yes' } satisfies Rules<Omit<OpeningPart, 'of' | 'open'>>,
  wall: { dwarf: [0, 2, '?'], tall: [1, 6, '?'], pane: [0.3, 2, '?'], colour: 'colour?' } satisfies Rules<Omit<WallPart, 'of' | 'glass'>>,
  conservatory: {
    style: ['leanto', 'edwardian', 'victorian', 'gable'],
    width: [1.5, 12],
    depth: [1, 8],
    dwarf: [0, 1.5],
    top: [1.8, 3.5],
    doors: ['french', 'bifold', 'sliding', 'single', 'none'],
    roof: ['glass', 'poly', 'solid'],
    colour: 'colour?',
  } satisfies Rules<Omit<ConservatoryPart, 'of'>>,
}
/** What a conservatory is until somebody says. */
export const CONSERVATORY: Omit<ConservatoryPart, 'of'> = { style: 'edwardian', width: 4, depth: 3, dwarf: 0.6, top: 2.1, doors: 'french', roof: 'glass' }

/** What is said of it. What is said to be nothing is as good as left out. */
const told = (x: Bag): Bag => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== null))

/** The size of a door or a window goes with its style until it is given one of its own. `rules`: what it may be. */
function readOpening(x: Bag, of: 'door' | 'window', at: string, say: Say, rules: Record<string, Rule> = PARTS[of]): Bag {
  const style = PARTS[of].style.find((s) => s === x.style)
  const usual = style ? asStyle(style) : {}
  // the leaves that are usual for it are so at its usual width
  if (told(x).width !== undefined) delete (usual as Partial<Opening>).panels
  return fields({ ...usual, ...told(x) }, rules, at, say)
}

export const ROOF: Rules<Roof> = { kind: ['flat', 'gable', 'hip', 'mono'], pitch: [0, 75], overhang: [0, 2], turn: { whole: [0, 3], may: true }, cover: 'id?', clear: 'yes', facets: 'yes', lantern: 'yes' }
const place = (v: unknown): Vec2 | undefined => {
  const [x, y] = (Array.isArray(v) ? v : [bag(v).x, bag(v).y]).map((n: unknown) => number(n, -BIG, BIG))
  return x === undefined || y === undefined ? undefined : { x, y }
}

function readPart(x: Bag, say: Say): PartSpec | undefined {
  let good = true
  const mine: Say = { ...say, wrong: (w) => ((good = false), say.wrong(w)) }
  const { t: _, of, ...given } = x
  const part = (): Bag | undefined => {
    if (of === 'door' || of === 'window') return readOpening(given, of, '', mine)
    if (of === 'wall') return readMake(given, '', mine)
    if (of === 'conservatory') return fields({ ...CONSERVATORY, ...told(given) }, PARTS.conservatory, '', mine)
    if (of === 'piece') return readPiece(given, mine)
    return mine.wrong('of: one of door, window, wall, conservatory, piece'), undefined
  }
  const got = part()
  return good && got ? ({ t: 'part', of, ...got } as PartSpec) : undefined
}

/** A wall of glass: there is no other sort that says what it is made of. */
function readMake(x: Bag, at: string, say: Say): Bag {
  const got = fields(x, { glass: 'yes', ...PARTS.wall }, at, say)
  const { dwarf = 0, tall = Infinity } = got as Partial<WallPart>
  if (x.glass === false) say.wrong(`${at}glass: true. A wall that is not glass is an ordinary one, with nothing said of what it is made of`)
  if (dwarf > tall - 0.2) say.wrong(`${at}dwarf: lower than tall by 0.2 at least, or there is no glass over it`)
  return { glass: true, ...got }
}

/** What is said of a piece of a building besides what is in it. */
export const PIECE: Rules<Pick<PiecePart, 'against' | 'clad' | 'high'>> = { against: ['wall', 'open'], clad: 'id?', high: [1.5, 8, '?'] }
function readPiece(x: Bag, say: Say): Bag {
  /** A list of things that each have rules of their own, no more than `most` of them. */
  const each = (k: 'rooms' | 'walls' | 'openings', least: number, one: (q: Bag, at: string) => Bag): Bag => {
    const list = x[k] === undefined || x[k] === null ? [] : x[k]
    if (!Array.isArray(list) || list.length < least || list.length > LIMITS[k]) return say.wrong(`${k}: a list of ${least} to ${LIMITS[k]}`), {}
    return list.length ? { [k]: list.map((q: unknown, i) => one(bag(q), `${k} ${i + 1}, `)) } : {}
  }
  const make = (v: unknown, at: string): Bag => (v === undefined || v === null ? {} : { make: readMake(bag(v), `${at}make.`, say) })
  const { rooms: _rooms, walls: _walls, openings: _openings, roof: _roof, ...rest } = x
  return {
    ...fields(rest, PIECE, '', say),
    ...each('rooms', 1, ({ name, poly, make: glass, ...q }, at) => {
      const ps = Array.isArray(poly) && poly.length <= LIMITS.pts ? poly.map(place) : []
      const line = ps.every((p) => p) ? tidyLine(ps.map((p): P2 => [p!.x, p!.y])) : []
      if (line.length < 3 || crossed(line)) say.wrong(`${at}poly: its outline, from 3 to ${LIMITS.pts} of { x, y }, which does not cross or touch itself`)
      return { name: must(name, LIMITS.group, `${at}name`, 'what it is called', say), ...fields(q, { type: ROOM_TYPES.map((r) => r.id), unwalled: 'yes', floor: 'id?', walls: 'id?', ceiling: 'id?' }, at, say), poly: line.map(([a, b]) => ({ x: a, y: b })), ...make(glass, at) }
    }),
    ...each('walls', 0, ({ a, b, make: glass, ...q }, at) => {
      const [p, r] = [place(a), place(b)]
      if (!p || !r || Math.hypot(p.x - r.x, p.y - r.y) < 0.05) say.wrong(`${at}a and b: where it starts and ends, each { x, y }`)
      return { a: p, b: r, ...fields(q, { thickness: [0.03, 1, '?'], clad: 'id?' }, at, say), ...make(glass, at) }
    }),
    ...each('openings', 0, ({ kind, x: across, y: out, angle, hinge, swing, ...q }, at) => {
      const where = fields({ kind, x: across, y: out, angle, hinge, swing }, { kind: ['door', 'window', 'gap'], x: [-BIG, BIG], y: [-BIG, BIG], angle: [-6.3, 6.3], hinge: ['?', 'other'], swing: ['?', 'other'] }, at, say, 1e6)
      if (kind === 'gap') return { ...where, ...fields(q, { width: PARTS.door.width, height: [0.2, 6], sill: PARTS.door.sill }, at, say) }
      const of = kind === 'window' ? kind : 'door'
      // one of no style is the plain one that goes with where it is, as it is on any job
      return { ...where, ...readOpening(q, of, at, say, { ...PARTS[of], style: ['?', ...PARTS[of].style] }) }
    }),
    ...(x.roof === undefined || x.roof === null ? {} : { roof: fields(bag(x.roof), ROOF, 'roof.', say) }),
  }
}
