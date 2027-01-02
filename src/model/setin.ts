// Setting a door or a window into a wall, and making one that is there another style or another thing: what is written on it, how big it is,
// which way it opens and that all of it is in its wall. The tools, its panel and the AI all do it by these. Where in a wall there is the room
// for one, and how big the last one like it was, is in openings.ts.

import { riseOf, usualRise } from '../geom/arch'
import { headUnder } from '../geom/attic'
import { closestOnSeg, levelWalls, v } from '../geom/geom'
import { roofForm } from '../geom/roof'
import { sideOut } from './doormarks'
import { fitOpening, lastLike, sizeLike } from './openings'
import { asStyle, isGarageDoor, STYLE } from './openstyles'
import type { ArchShape, Building, Level, Opening, OpeningStyle, Project, Vec2 } from './types'

/** Those that open out of the building as a rule. The rest open in, as they do between rooms. */
const OUTWARDS = new Set<OpeningStyle>(['french', 'bifold', 'steel', 'sidehung'])
/** Whether a door has to be turned round to open the way that one of its style does. Between rooms there is no right way. */
function turned(l: Level, o: Vec2 & { angle: number }, style: OpeningStyle): boolean {
  if (STYLE[style]?.of !== 'door' || STYLE[style].moves === 'up' || STYLE[style].moves === 'slide') return false
  const out = sideOut(levelWalls(l), o)
  return !!out && out > 0 !== OUTWARDS.has(style)
}
/** How high there is room for it where it is: under the ceiling, and in a wall of glass under the rail along the top of that. */
const topAt = (l: Level, o: Vec2): number => Math.min(l.height, ...levelWalls(l).flatMap((w) => (w.make?.tall && closestOnSeg(o, w.a, w.b).d < 0.06 ? [w.make.tall] : [])))

/** How high something in a wall may go that somebody has said the height of: a garage door right up to the ceiling, and anything else with a bit of the wall left over it. */
export const mostHigh = (o: Pick<Opening, 'kind' | 'style'>, ceiling: number): number => (isGarageDoor(o) ? ceiling : ceiling - 0.05)

type Made = Partial<Omit<Opening, 'id' | 'kind' | 'style' | 'x' | 'y' | 'angle'>>

/** In the end wall of an attic it goes under the rafters: lower down, then not so high, and in the end not so wide. Where there is no room for one at all it is as it was asked for. */
function underSlope(b: Building | undefined, l: Level, o: Omit<Opening, 'id'>): Omit<Opening, 'id'> {
  if (!b || !l.attic) return o
  const form = roofForm(b)
  const [low, least] = [Math.min(o.sill, 0.3), o.height * (o.kind === 'door' ? 0.85 : 0.6)]
  for (let w = o.width; w > Math.min(o.width, 0.4) - 0.01; w -= 0.05) {
    const head = Math.min(...[-0.5, 0.5].map((k) => headUnder(form, l, v(o.x + Math.cos(o.angle) * w * k, o.y + Math.sin(o.angle) * w * k)))) - 0.15
    if (head - low < least) continue
    const height = Math.floor(Math.min(o.height, head - low) * 100 + 0.01) / 100
    return { ...o, width: Math.round(w * 1000) / 1000, height, sill: Math.max(0, Math.min(o.sill, Math.floor((head - height) * 100 + 0.01) / 100)) }
  }
  return o
}

/** One of a style at a place on a wall: as those usually are, but for what has been asked for besides, and turned to open the way that they do. */
export function ofStyle(l: Level, at: Vec2 & { angle: number }, style: OpeningStyle, made?: Made): Omit<Opening, 'id'> {
  const high = topAt(l, at)
  const o: Omit<Opening, 'id'> = { kind: STYLE[style]?.of ?? 'door', x: at.x, y: at.y, angle: at.angle, ...asStyle(style, high), ...made }
  const top = made?.height === undefined ? high - 0.05 : mostHigh(o, high)
  o.height = Math.min(o.height, top)
  o.sill = Math.max(0, Math.min(o.sill, top - o.height))
  const fit = fitOpening(l, o)
  // of another width than usual, or cut down to a short length of wall, it has as many leaves as there is the width for
  if (STYLE[style]?.each && Math.abs(fit.width - (made?.panels === undefined ? STYLE[style].w : o.width)) > 0.01) delete o.panels
  if (!made?.swing && turned(l, { ...at, ...fit }, style)) o.swing = 'other'
  return { ...o, ...fit }
}

/**
 * All that is written on a door or a window that is put in at a place on a wall. A plain one is the size of the last. One of a style is just
 * as the last one of those was made, or as they usually are. `made`: what has been asked for besides. What comes from the library is as it is
 * there. `alone`: that is all there is to say of it, whatever the last one was like.
 */
export function nextOpening(p: Pick<Project, 'buildings'>, l: Level, at: Vec2 & { angle: number }, kind: 'door' | 'window', style?: OpeningStyle, made?: Made, alone?: boolean): Omit<Opening, 'id'> {
  const to = { kind, x: at.x, y: at.y, angle: at.angle }
  const b = l.attic && p.buildings.find((x) => x.levels.some((y) => y.id === l.id))
  if (!style) {
    const o = { ...to, ...sizeLike(p, l, to), ...made }
    const height = Math.min(o.height, l.height - 0.05)
    return underSlope(b, l, { ...o, ...fitOpening(l, o), height, sill: Math.max(0, Math.min(o.sill, l.height - 0.05 - height)) })
  }
  const like = alone || made?.lib ? undefined : lastLike(p, l, to, style)
  const as = like && Object.fromEntries((['width', 'height', 'sill', 'panels', 'bars', 'out', 'colour'] as const).flatMap((k) => (like[k] !== undefined ? [[k, like[k]]] : [])))
  return underSlope(b, l, ofStyle(l, at, style, { ...as, ...made }))
}

const inGlass = (l: Level, o: Vec2): boolean => levelWalls(l).some((w) => w.make && closestOnSeg(o, w.a, w.b).d < 0.06)
/** How big a way through is where nobody has said, its arch and all. */
const WAY = { width: 1.2, height: 2.1 }
/** A way through with nothing in it, at a place on a wall. `as`: the shape of the top of it. */
export function wayThrough(l: Level, at: Vec2 & { angle: number }, as: ArchShape | 'square', size: { width?: number; height?: number } = {}): Omit<Opening, 'id'> {
  const o: Omit<Opening, 'id'> = { kind: 'gap', x: at.x, y: at.y, angle: at.angle, width: size.width ?? WAY.width, height: Math.min(size.height ?? WAY.height, l.height), sill: 0 }
  Object.assign(o, fitOpening(l, o))
  return as === 'square' || inGlass(l, o) ? o : { ...o, arch: { as, rise: usualRise(as, o) } }
}
/**
 * Arch the top of what is in a wall, or square it off again. A door keeps the height that it has, with the arch over it, for as far as the wall
 * goes up: anything else has the arch in what there is of it.
 */
export function archOver(l: Level, o: Opening, as: ArchShape | 'square') {
  const was = riseOf(o)
  // a frame of glass has nothing for an arch to be cut in
  if (as === 'square' || inGlass(l, o)) {
    if (o.arch && o.kind === 'door') o.height = Math.round((o.height - was) * 1000) / 1000
    delete o.arch
    return
  }
  const high = topAt(l, o) - 0.05
  if (o.kind !== 'door') {
    o.height = Math.min(o.height, Math.max(0.4, high - o.sill))
    o.arch = { as, rise: usualRise(as, o) }
    return
  }
  // what it is hung in, without the arch that is over it now
  const leaf = o.height - was
  const rise = Math.max(0.08, Math.min(usualRise(as, { width: o.width, height: 9 }), high - o.sill - leaf))
  o.height = Math.round(Math.min(leaf + rise, Math.max(leaf, high - o.sill)) * 1000) / 1000
  o.arch = { as, rise: Math.round(rise * 1000) / 1000 }
}

/** How wide each style may be and still be one of those. Wider or narrower, it is given the usual size when it is made into one. */
const WIDE: Partial<Record<OpeningStyle, [number, number]>> = {
  french: [1, 2.4],
  bifold: [1.4, 8],
  sliding: [1.4, 8],
  steel: [0.6, 4.5],
  roller: [1.5, 8],
  upover: [1.9, 5],
  sectional: [1.9, 6],
  sidehung: [1.6, 5],
  sash: [0.4, 3],
  tilt: [0.4, 4],
  louvre: [0.3, 2],
  shopfront: [1.4, 12],
  bay: [1.2, 5],
  bow: [1.2, 5],
}
/** Doors that people go through one at a time, on their own or as a pair. */
const PEOPLE: [number, number] = [0.5, 2.2]

/** Make a door or a window another style, or plain again, where it is and hung as it was: at the size that it has, if there are such ones, and all of it in its wall. */
export function restyle(l: Level, o: Opening, style: OpeningStyle | undefined) {
  if (o.style === style) return
  const [was, now] = [o.style && STYLE[o.style], style && STYLE[style]]
  // what was only so for being the style that it was
  for (const k of ['panels', 'out', 'lib'] as const) delete o[k]
  if (!!was?.shut !== !!now?.shut) for (const k of ['open', 'bars'] as const) delete o[k]
  if (!style || !now) {
    for (const k of ['style', 'bars', 'frosted', 'colour'] as const) delete o[k]
    return
  }
  const of = asStyle(style, topAt(l, o))
  const [least, most] = WIDE[style] ?? (now.of === 'door' ? PEOPLE : [0.2, 12])
  if (o.arch) archOver(l, o, 'square')
  const keep = o.width >= least - 1e-6 && o.width <= most + 1e-6 && (now.of === 'window' || o.height >= 1.8)
  o.style = style
  if (now.shut && o.open === undefined) o.open = 0
  if (of.out) o.out = of.out
  if (!now.glass && style !== 'half') delete o.frosted
  if (!keep) Object.assign(o, { width: of.width, height: of.height, sill: of.sill })
  if (of.panels && (!keep || !now.each)) o.panels = of.panels
  const wide = o.width
  Object.assign(o, fitOpening(l, o))
  if (o.width < wide - 0.01 && now.each) delete o.panels
  // one that opens out as a rule is turned to do that; any other is left as it was hung
  if (OUTWARDS.has(style) && !(was && OUTWARDS.has(was.id))) {
    if (turned(l, o, style)) o.swing = 'other'
    else if (sideOut(levelWalls(l), o)) delete o.swing
  }
}

/** Make what is in a wall a door, a window or an open way through, where it is. What it was as the other is gone. */
export function retype(l: Level, o: Opening, kind: Opening['kind']) {
  if (o.kind === kind) return
  const filled = o.kind === 'gap' && kind === 'door'
  for (const k of ['style', 'panels', 'out', 'open', 'bars', 'frosted', 'colour', 'lib', 'arch'] as const) delete o[k]
  o.kind = kind
  const high = topAt(l, o)
  if (kind === 'window') Object.assign(o, { height: Math.min(1.2, high - 0.05), sill: Math.max(0, Math.min(0.9, high - 0.05 - 1.2)) })
  else Object.assign(o, { sill: 0, height: kind === 'gap' ? l.height : filled && o.height < high - 0.02 ? o.height : Math.min(2, high - 0.05) })
}
