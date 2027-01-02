// The parts of a building that go in one at a time and can be of any size, as the AI says them: pillars and posts to hold something up,
// beams, a section of a wall in another brick or render, a frame that stands out from a wall, and a piece of ceiling left open to the
// joists. They go where a tap for the same thing would put them (fabricplace.ts), up to what is over them and from wall to wall, unless it
// is said how big they are to be. A pillar can also be asked for by what it is to hold up: one goes under each corner that hangs over.

import { bbox, clearMiddle, dist, pointInPoly, v } from '../geom/geom'
import { regionArea } from '../geom/regions'
import { BRICK, fabricOf, FLUSH, isBuilt, takesFixings } from '../model/fabric'
import { fitted, fitsOf, homeOf, overhangs, type Fit } from '../model/fabricplace'
import { fromFace } from '../model/faces'
import { sidePlace } from '../model/fixings'
import { putIn } from '../model/furnish'
import { bodyFrom, bodyOf, landing, type Body, type How, type Spot } from '../model/landing'
import { inWords, uid } from '../model/ops'
import { STRUCTURE } from '../model/shelf/structure'
import { laid, type Model } from '../model/space'
import type { Asset, Building, ID, Level, Placed, Project, Vec2 } from '../model/types'
import type { Boxes } from './boxes'
import { finishTo } from './finishes'
import { looksSaid, num, placeSaid, spotOf, text, type PlanAsset, type PlanSpot, type Side } from './plan'
import { refsOf, refTo } from './refs'
import { nameKey, onWall, outsideOf, roomNamed } from './where'

export interface PlanPart extends PlanSpot, Pick<PlanAsset, 'size' | 'colours'> {
  /** Which of them it is, by its id in the library. */
  lib: ID
  n: number
  /** From one place to another: where a beam goes, or what so many pillars are spread along. */
  line?: [Vec2, Vec2]
  /** On the inside of the wall, where that is an outside wall as well. */
  inside?: true
  /** What it is to hold up, by the name of the storey, or whatever hangs over. */
  holds?: string
  fit?: Fit
  frame?: number
  name?: string
  notes?: string
  finish?: string
}

const OF = new Map(STRUCTURE.map((t) => [t.id, t as Model]))
const m = (n: number) => (Math.round(n * 1000) / 1000).toString()
const at2 = (q: Vec2) => `[${m(Math.round(q.x * 100) / 100)}, ${m(Math.round(q.y * 100) / 100)}]`

const WORDS: [RegExp, ID][] = [
  [/open.*ceiling|ceiling.*open|(joists?|beams?) (on show|showing)|(exposed|open|visible|bare) (ceiling )?joists?|^joists?$/, 'open-ceiling'],
  [/(box|plaster|downstand|bulkhead).*|beam.*box/, 'beam-plastered'],
  [/(steel|iron|metal).*(beam|joist|girder|lintel)|rsj|girder|universal beam/, 'beam-steel'],
  [/beam|rafter|lintel|(timber|wood|oak).*joist/, 'beam-timber'],
  [/(round|circular).*(pillar|column|post|pier)/, 'pillar-round'],
  [/(steel|iron|metal).*(pillar|column|post|prop|support)|stanchion|acrow|^prop$|universal column/, 'pillar-steel'],
  [/(timber|wood|oak).*(pillar|column|post|prop|support|leg)|^post$/, 'post-timber'],
  [/frame|surround|border|picture/, 'wall-frame'],
  [/section|panel|patch|band|plinth|strip|breast|buttress|feature|quoin|part of (the|a) wall/, 'wall-section'],
  [/pillar|column|pier|support|stilt|leg|post|prop/, 'pillar-square'],
]
/** Which of them is meant: by its id, by its name in the library, or by what anybody calls one. */
export function partCalled(said: unknown): ID | undefined {
  const k = nameKey(text(said) ?? '')
  if (!k) return undefined
  return STRUCTURE.find((t) => t.id === k.replaceAll(' ', '-') || nameKey(t.name) === k)?.id ?? WORDS.find(([is]) => is.test(k))?.[1]
}
/** The very name of one of them, among things that could be anything. */
export const partByName = (said: unknown): ID | undefined => ((k) => STRUCTURE.find((t) => k && (t.id === k.replaceAll(' ', '-') || nameKey(t.name) === k))?.id)(nameKey(text(said) ?? ''))

const FITS: [RegExp, Fit][] = [
  [/wall/, 'wall'],
  [/tall|top|height|high/, 'tall'],
  [/across|span|wide|length/, 'across'],
  [/up|under|ceiling/, 'up'],
  [/room|whole|all/, 'room'],
]
/** How one is to be made to fit, in the words that there are for it: a part has one way or two, and "true" is the first. */
export function fitSaid(said: unknown, lib: ID | undefined): Fit | undefined {
  const can = fitsOf({ lib } as Asset).map((f) => f.id)
  const k = nameKey(String(said ?? ''))
  if (!k || !can.length) return undefined
  if (/^(true|yes|1)$/.test(k)) return can[0]
  return can.find((f) => f === k) ?? FITS.find(([is, f]) => is.test(k) && can.includes(f))?.[1]
}

type Bag = Record<string, unknown>
export function readPart(x: Bag, where: string, wrong: string[]): PlanPart[] {
  const said = text(x.kind) ?? text(x.type) ?? text(x.part)
  const lib = partCalled(said)
  if (!lib) {
    wrong.push(`There is no part of a building called "${said ?? ''}" (${where}): kind is one of ${STRUCTURE.map((t) => t.id).join(', ')}.`)
    return []
  }
  const [a, b] = Array.isArray(x.line) ? (x.line.length === 4 ? [spotOf(x.line.slice(0, 2)), spotOf(x.line.slice(2))] : x.line.map(spotOf)) : []
  const { size, colours } = looksSaid(x)
  const [fit, frame, holds, name, notes, finish] = [fitSaid(x.fit, lib), num(x.frame), x.holds === true ? 'above' : text(x.holds), text(x.name), text(x.notes), text(x.finish)]
  const lost = (['line', 'fit', 'frame', 'size'] as const).filter((k) => x[k] !== undefined && x[k] !== null && { line: !(a && b), fit: !fit, frame: frame === undefined, size: !size }[k])
  if (lost.length) wrong.push(`The ${OF.get(lib)!.name.toLowerCase()} ${where}: ${inWords(lost)} ${lost.length > 1 ? 'were' : 'was'} not understood, and left. line is [[x, y], [x, y]], size is [wide, deep, high] in metres, and frame is how wide the border is.`)
  return [{
    ...placeSaid(x), lib, n: Math.max(1, Math.min(60, Math.round(num(x.count ?? x.n) ?? 1))),
    ...(a && b && { line: [a, b] as [Vec2, Vec2] }), ...((x.inside === true || /^(yes|true)$/i.test(String(x.inside))) && { inside: true as const }),
    ...(holds && { holds }), ...(fit && { fit }), ...(frame !== undefined && { frame }), ...(size && { size }), ...(colours && { colours }), ...(name && { name }), ...(notes && { notes }), ...(finish && { finish }),
  }]
}

// ───────────────────────── Where they go ─────────────────────────

const LOOK: Record<Side, Vec2> = { top: v(0, -1), right: v(1, 0), bottom: v(0, 1), left: v(-1, 0) }

/** The corners of what hangs over a storey that have nothing under them: where it is held up. Each is in from the corner, by half of what is to stand there. */
export function unheld(b: Building, l: Level, half: number, over?: string): { at: Vec2; level: Level }[] {
  const walls = l.rooms.filter((r) => !r.open && r.source !== 'zone')
  return overhangs(b, l)
    .filter(({ level, area }) => (!over || /^(above|over|all|yes|true|it)$/i.test(over) || nameKey(level.name).includes(nameKey(over)) || nameKey(over).includes(nameKey(level.name))) && area.length > 0)
    .flatMap(({ level, area }) =>
      // a step of a few inches is a brick course, and not something that wants a pillar
      area.filter((reg) => regionArea([reg]) > 0.5).flatMap(([ring]) =>
        ring.flatMap((q, i) => {
          const [a, c] = [ring[(i + ring.length - 1) % ring.length], ring[(i + 1) % ring.length]]
          const [d, e] = [unit(a, q), unit(q, c)]
          const turn = d.x * e.y - d.y * e.x
          if (Math.abs(turn) < 0.2) return []
          // in towards the middle of it, whichever way round the outline goes
          const pick = [v(-d.x + e.x, -d.y + e.y), v(d.x - e.x, d.y - e.y)].map((n) => v(q.x + n.x * half, q.y + n.y * half)).find((o) => pointInPoly(o, ring))
          // a corner that is on the wall below is held up by that
          return !pick || walls.some((r) => r.poly.some((f, k) => offLine(q, f, r.poly[(k + 1) % r.poly.length]) < 0.15)) ? [] : [{ at: pick, level }]
        }),
      ),
    )
}
const unit = (a: Vec2, b: Vec2) => ((L) => v((b.x - a.x) / L, (b.y - a.y) / L))(dist(a, b) || 1)
const offLine = (q: Vec2, a: Vec2, b: Vec2) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / Math.max(1e-9, dx * dx + dy * dy)))
  return Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t)
}

/** What something is to be fixed to: by its reference, by its name, or as the pillar there is. The nearest, where several are called that. */
export function hostOf(p: Project, l: Level, on: string, near?: Vec2): Asset | undefined {
  const ref = refTo(p, on, ['asset'])
  const k = nameKey(on)
  const here = p.assets.filter((a) => a.levelId === l.id && takesFixings(a))
  const named = here.filter((a) => a.id === ref?.id || nameKey(a.name) === k || nameKey(a.tag) === k)
  const all = named.length ? named : here.filter((a) => ((lib) => !!lib && fabricOf(a)?.built === fabricOf({ lib })?.built)(partCalled(on)))
  return near ? [...all].sort((a, b) => dist(a, near) - dist(b, near))[0] : all[0]
}
/** The place on the side of it that looks a certain way, for what is fixed there. In words, why there is none. */
export function onThat(p: Project, l: Level, x: PlanSpot & { on: string }, h: number): (Placed & { host: Asset; out?: Vec2 }) | string {
  const a = hostOf(p, l, x.on, x.at)
  if (!a) return `there is nothing called "${x.on}" on the ${l.name} that something can be fixed to`
  const out = x.wall && LOOK[x.wall]
  const up = Math.max(a.h, Math.min(a.h + a.ht, h))
  return { ...sidePlace(a, x.at ?? a, isBuilt(a, 'beam') ? a.h + a.ht / 2 : up, out), host: a, ...(out && { out }) }
}

/** The places for one line of them, as a tap for each would be. */
function spots(b: Building, l: Level, x: PlanPart, body: Body): Spot[] | string {
  const on = { buildingId: b.id, levelId: l.id }
  const built = body.built!.built
  const spread = (from: Vec2, to: Vec2, n: number, ends: boolean) => Array.from({ length: n }, (_, i) => ((t) => ({ ...on, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }))(n === 1 ? 0.5 : ends ? i / (n - 1) : (i + 0.5) / n))
  if (built === 'pillar' && x.holds && !x.at && !x.line && !x.room) {
    const all = unheld(b, l, Math.max(body.w, body.d) / 2, x.holds)
    return all.length ? all.map((q) => ({ ...on, ...q.at })) : `nothing over the ${l.name} hangs out past it${/^above$/i.test(x.holds) ? '' : ` from "${x.holds}"`}, so there is nothing there to hold up: say where with at: [x, y]`
  }
  if (x.line && built === 'pillar') return spread(x.line[0], x.line[1], Math.max(2, x.n), true)
  if (x.line) return spread(x.line[0], x.line[1], x.n, false)
  if (x.at && !x.wall) return x.n > 1 ? `say what line the ${x.n} of them are along: line: [[x, y], [x, y]]` : [{ ...on, x: x.at.x, y: x.at.y }]
  const r = x.room ? roomNamed(l, x.room) : undefined
  if (x.room && !r) return `there is no room called "${x.room}" on the ${l.name} (it has ${inWords(l.rooms.map((q) => q.name)) || 'none'})`
  if (!r) return 'say where: a room, and for one on a wall which wall of it, or at: [x, y]'
  if (built === 'section' || (built === 'pillar' && x.wall)) {
    if (!x.wall && !x.at) return 'say which wall of the room it is on: top, right, bottom or left'
    const to = onWall(r, x)
    if (!to) return `${r.name} has no wall on that side`
    const length = outsideOf(l, r).find((s) => dist(s.f.a, to.f.a) < 0.01 && dist(s.f.b, to.f.b) < 0.01)
    const out = !!length && !x.inside && (built === 'section' || !!x.outside)
    const [s0, s1] = out ? [length.s0, length.s1] : [0, to.f.L]
    const off = (body.built!.built === 'section' ? 0.3 : 0.1 + Math.min(body.w, body.d) / 2) * (out ? -1 : 1)
    return Array.from({ length: x.n }, (_, i) => {
      const s = x.n > 1 ? s0 + ((i + 0.5) / x.n) * (s1 - s0) : x.along !== undefined || x.at ? to.s : (s0 + s1) / 2
      const q = fromFace(to.f, s)
      const n = v(to.f.n.x * (out ? -1 : 1), to.f.n.y * (out ? -1 : 1))
      return { ...on, x: q.x + to.f.n.x * off, y: q.y + to.f.n.y * off, ...(built === 'section' && { surface: 'wall' as const, out: n }) }
    })
  }
  if (built === 'beam' && x.n > 1) {
    const bb = bbox(r.poly)
    const [mid, across] = [v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2), bb.maxX - bb.minX >= bb.maxY - bb.minY]
    // they go the shorter way over, one after another along the longer
    return across ? spread(v(bb.minX, mid.y), v(bb.maxX, mid.y), x.n, false) : spread(v(mid.x, bb.minY), v(mid.x, bb.maxY), x.n, false)
  }
  return [{ ...on, ...clearMiddle(r.poly) }]
}

/** All that was said of the parts of one storey, put in. */
export function putParts(p: Project, b: Building, l: Level, list: readonly PlanPart[], out: { made: string[]; look: string[] }, mine?: unknown) {
  const made: string[] = []
  const ref = (id: ID) => refsOf(p)('asset', id)
  for (const x of list) {
    const t = OF.get(x.lib)!
    const built = fabricOf({ lib: t.id })!
    const size = { w: x.size?.w ?? t.spec.w, d: built.form === 'round' ? (x.size?.w ?? t.spec.w) : (x.size?.d ?? (built.built === 'pillar' && x.size?.w ? x.size.w : t.spec.d)), ht: x.size?.ht ?? t.spec.ht }
    const how = built.built === 'beam' ? x.size?.w : x.size?.ht
    const body: Body = { ...bodyFrom(t, size), ...(how !== undefined && { fit: false as const }), ...(x.h !== undefined && { h: x.h }) }
    const where = spots(b, l, x, body)
    if (typeof where === 'string') {
      out.look.push(`The ${t.name.toLowerCase()} on the ${l.name} was not put in: ${where}.`)
      continue
    }
    const done: Asset[] = []
    for (const s of where) {
      const home = homeOf(p, built, s)
      const turn: How = {}
      // from one place to the other, where it was said as a line
      const line = built.built === 'beam' && x.line && x.n === 1 ? x.line : undefined
      const to = landing(p, body, home, turn)
      if (!to) continue
      const at = line ? { ...to, x: (line[0].x + line[1].x) / 2, y: (line[0].y + line[1].y) / 2, angle: Math.atan2(line[1].y - line[0].y, line[1].x - line[0].x) } : to
      const real = { ...size, ...to.size, ...(line && !x.size?.w && { w: dist(line[0], line[1]) }) }
      const asset = laid(t, { buildingId: home.buildingId, levelId: home.levelId, ...at }, { size: real, ...(x.name && { name: x.name }), ...(x.colours && { tints: t.spec.tints?.map((q, i) => x.colours![i] ?? q.tone) }) }, uid())
      const frame = x.frame ?? (t.id === 'wall-frame' ? BRICK : undefined)
      if (built.built === 'section' && frame && frame > 0.01) asset.frame = frame
      if (x.notes) asset.notes = x.notes
      const [id] = putIn(p, [{ thing: t, asset, room: '' }])
      const a = p.assets.find((q) => q.id === id)!
      // on a ceiling with only the room said, it is all of it
      const fit = x.fit ?? (built.built === 'open' && !x.size && !x.at ? 'room' : undefined)
      const big = fit && fitted(p, a, fit)
      if (big) Object.assign(a, big)
      done.push(a)
    }
    if (!done.length) {
      out.look.push(`The ${t.name.toLowerCase()} on the ${l.name} was not put in: ${built.built === 'section' ? 'there is no wall there' : built.built === 'open' ? 'there is no flat ceiling there to open' : 'there is no place for it there'}.`)
      continue
    }
    if (done.length < where.length) out.look.push(`Only ${done.length} of the ${where.length} went in of the ${t.name.toLowerCase()} on the ${l.name}.`)
    if (x.finish) {
      const got = done.map((a) => finishTo(p, { t: 'asset', id: a.id }, x.finish, mine))
      if (got[0].no) out.look.push(`${t.name}: ${got[0].no}.`)
    } else if (t.id === 'wall-section' && done[0].d <= FLUSH + 0.001) out.look.push(`The section ${ref(done[0].id)} is flush with its wall and has no finish of its own, so it cannot be seen: give it one with finish.`)
    const a = done[0]
    made.push(`${done.length > 1 ? `${done.length} × ` : ''}${a.name} ${m(a.w)} × ${m(a.d)} × ${m(a.ht)} high ${inWords(done.map((q) => `${ref(q.id)} at ${at2(q)}`))}`)
  }
  if (made.length) out.made.push(`Put in on the ${l.name}: ${made.join('; ')}`)
}

/** Where one that is there already goes when it is moved, at the size that it is. In words, why it cannot. */
export function partPlace(p: Project, a: Asset, b: Building, l: Level, x: PlanSpot & Pick<PlanPart, 'inside' | 'holds'>): Placed | string {
  const body: Body = { ...bodyOf(p, a), built: fabricOf(a)!, fit: false }
  // on another wall of the room that it is in, where only the wall was said
  const r = x.room || x.at || x.holds ? undefined : l.rooms.find((q) => pointInPoly(a, q.poly)) ?? [...l.rooms].filter((q) => q.poly.length > 2).sort((q, t) => away(q.poly, a) - away(t.poly, a))[0]
  const where = spots(b, l, { ...x, ...(r && { room: r.name }), lib: a.lib!, n: 1 }, { ...body, ...(x.h !== undefined && { h: x.h }) })
  if (typeof where === 'string') return where
  const home = homeOf(p, body.built!, where[0])
  const to = landing(p, { ...body, ...(x.h !== undefined && { h: x.h }) }, home, { turn: a.angle, not: new Set([a.id]) })
  return to ? { buildingId: home.buildingId, levelId: home.levelId, x: to.x, y: to.y, h: x.h ?? to.h, angle: to.angle } : 'there is no place for it there'
}
const away = (poly: readonly Vec2[], q: Vec2) => Math.min(...poly.map((a, i) => offLine(q, a, poly[(i + 1) % poly.length])))

/** What is changed of one besides its size and its name: the finish, the border of a section, and how it fits where it is. */
export function changePart(p: Project, a: Asset, set: Boxes, said: string[], no: (why: string) => void, mine?: unknown) {
  const built = fabricOf(a)
  if (set.has('finish')) {
    const words = set.take('finish')
    const got = built ? finishTo(p, { t: 'asset', id: a.id }, words, mine) : { no: 'only a pillar, a beam or a section of a wall takes a finish: what it is coloured in is colours' }
    if (got.said) said.push(got.said)
    if (got.no) no(got.no)
  }
  if (set.has('fit')) {
    const words = set.take('fit')
    const fit = fitSaid(words, a.lib)
    const to = fit && fitted(p, a, fit)
    if (to) {
      Object.assign(a, to)
      said.push(`${fitsOf(a).find((f) => f.id === fit)!.label.toLowerCase()}, ${m(a.w)} wide, ${m(a.d)} deep and ${m(a.ht)} high`)
    } else no(fit ? 'there is nothing there for it to fit to' : `fit is ${built ? inWords(fitsOf(a).map((f) => `${f.id} (${f.label.toLowerCase()})`)) : 'for pillars, beams, sections and open ceilings'}`)
  }
  if (set.has('frame') && built?.built !== 'section') {
    set.take('frame')
    no('only a section of a wall has a border')
  }
  set.num('frame', (n) => {
    if (n > 0.01) a.frame = n
    else delete a.frame
    said.push(n > 0.01 ? `a border ${m(n)} m wide` : 'filled in')
  }, 0, 20)
}

/** Whether what hangs over a storey there has something under it that holds it up. */
export const held = (p: Project, l: Level, ring: readonly Vec2[]): boolean => p.assets.some((a) => a.levelId === l.id && isBuilt(a, 'pillar') && (pointInPoly(a, ring as Vec2[]) || ring.some((q) => dist(q, a) < 0.4)))
