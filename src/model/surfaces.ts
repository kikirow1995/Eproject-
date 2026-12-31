// What walls, floors, ceilings, roofs and the ground can be faced with. Each is a few numbers and colours that say how its pattern is
// drawn, and nothing that could be run: the app's own, somebody's, and those that the AI makes for them are all alike. The app's own are
// in surfaceList.ts, and three/drawSurface.ts draws them.

import { bag, colour, fields, spare, type Bag, type Rules, type Say } from './fields'
import { libOf, type LibThing } from './library'
import type { ID, Project, WallFinish } from './types'

export type SurfaceUse = 'outside' | 'inside' | 'floor' | 'ceiling' | 'roof' | 'ground'
export const USES: { id: SurfaceUse; label: string }[] = [
  { id: 'outside', label: 'Outside walls' },
  { id: 'inside', label: 'Inside walls' },
  { id: 'floor', label: 'Floors' },
  { id: 'ceiling', label: 'Ceilings' },
  { id: 'roof', label: 'Roofs' },
  { id: 'ground', label: 'Ground' },
]
/** How bricks, blocks and tiles are laid over one another. */
export type Bond = 'stretcher' | 'third' | 'stack' | 'header' | 'flemish' | 'english'
const BONDS = ['stretcher', 'third', 'stack', 'header', 'flemish', 'english'] satisfies Bond[]

/** One thing laid over another, for what is made of more than one: cloth, leather, brushed steel, granite, boards with a grain of their own. */
export type Layer =
  /** Bricks, tiles, boards, blocks: laid in rows with a joint between, each in one of `tones`, and no two quite alike. `edge`: how much the light catches one edge and not the other. */
  | { l: 'units'; w: number; h: number; gap: number; joint: string; bond: 'stack' | 'half' | 'third' | 'random' | 'herringbone' | 'basket'; tones: string[]; vary?: number; edge?: number }
  /** The grain of wood, or of brushed metal: along each unit if there are units, else along the tile. */
  | { l: 'grain'; tone: string; fine: number; alpha: number; up?: true }
  | { l: 'speckle'; tones: string[]; n: number; size: [number, number]; alpha: number }
  | { l: 'stripes'; every: number; wide: number; tone: string; alpha: number; up?: true }
  /** Marble and the like: thin wandering lines. */
  | { l: 'veins'; tone: string; size: number; wide: number; alpha: number }
  /** Cloudy patches: plaster, leather, rust, moss, old concrete. */
  | { l: 'cloud'; tone: string; size: number; alpha: number }
  /** Threads over and under one another. */
  | { l: 'weave'; tone: string; every: number; alpha: number }

/** All sizes are in metres, and every colour is '#rrggbb'. */
export type Look =
  /** One colour, and no more: paint. */
  | { kind: 'plain' }
  /** Grains thrown over it: render, carpet, gravel, tarmac. `many`: to a square metre. */
  | { kind: 'grains'; colours: string[]; many: number; min: number; max: number }
  /** Bricks, blocks, tiles, slates, stone. `w` and `h` take in the joint. `turns`: the colours come in turn, and are not mixed; `odd`: how unlike in length they are. */
  | { kind: 'units'; w: number; h: number; joint: number; joints: string; tones: string[]; bond: Bond; vary?: number; edge?: number; odd?: number; turns?: boolean }
  /** Boards and planks, along or (`up`) upright. `long`: how long one is before the next; `lap`: each over the one under it. */
  | { kind: 'boards'; w: number; long?: number; up?: boolean; gap: number; gaps: string; tones: string[]; grain?: number; lap?: boolean }
  /** Sheeting: a rib every so often, square, rolled like corrugated iron, or a thin seam standing up. */
  | { kind: 'ribs'; every: number; wide: number; form: 'box' | 'roll' | 'seam'; up?: boolean; deep: number }
  /** Blocks or strips laid in a herringbone. */
  | { kind: 'zigzag'; w: number; long: number; joint: number; joints: string; tones: string[]; grain?: number }
  /** Clouded all over: polished concrete, marble. `veins`: a colour for lines through it. */
  | { kind: 'clouds'; to: string; deep: number; size: number; veins?: string }
  /** A small picture, kept with the photos. `w` and `h`: how much of the real thing it shows. */
  | { kind: 'picture'; pic: string; w: number; h: number }
  /** One thing laid over another. `tile`: how much of the real thing there is before it comes round again. */
  | { kind: 'layers'; tile: [number, number]; layers: Layer[] }

export interface TextureSpec {
  t: 'texture'
  /** What it is for. It can be used anywhere: this is where it is offered. */
  use: SurfaceUse[]
  /** The colour it is from a way off: on the plan, on a button, and until its pattern is drawn. */
  base: string
  look: Look
  /** Seen through: how much of it there is to see, from 0.05 to 0.6. */
  clear?: number
}
/** A finish by itself, with what it goes by. */
export type Surface = { id: ID; name: string } & TextureSpec

// ───────────────────────── Read ─────────────────────────

/** What each field of a look may be. The most there can be of anything is as much as is still quick to draw on a phone. */
export const LOOKS: { [K in Exclude<Look['kind'], 'layers' | 'picture'>]: Rules<Omit<Extract<Look, { kind: K }>, 'kind'>> } = {
  plain: {},
  grains: { colours: 'colours', many: [10, 20000], min: [0.0005, 0.2], max: [0.0005, 0.3] },
  units: { w: [0.015, 3], h: [0.015, 3], joint: [0, 0.05], joints: 'colour', tones: 'colours', bond: BONDS, vary: [0, 1, '?'], edge: [0, 1, '?'], odd: [0, 0.8, '?'], turns: 'yes' },
  boards: { w: [0.02, 1.5], long: [0.2, 8, '?'], up: 'yes', gap: [0, 0.05], gaps: 'colour', tones: 'colours', grain: [0, 1, '?'], lap: 'yes' },
  ribs: { every: [0.03, 1.5], wide: [0.002, 1.5], form: ['box', 'roll', 'seam'], up: 'yes', deep: [0, 1] },
  zigzag: { w: [0.03, 0.5], long: [0.06, 4], joint: [0, 0.02], joints: 'colour', tones: 'colours', grain: [0, 1, '?'] },
  clouds: { to: 'colour', deep: [0, 1], size: [0.1, 3], veins: 'colour?' },
}
export const LAYERS: { [K in Layer['l']]: Rules<Omit<Extract<Layer, { l: K }>, 'l'>> } = {
  units: { w: [0.01, 3], h: [0.01, 3], gap: [0, 0.05], joint: 'colour', bond: ['stack', 'half', 'third', 'random', 'herringbone', 'basket'], tones: 'colours', vary: [0, 1, '?'], edge: [0, 1, '?'] },
  grain: { tone: 'colour', fine: [0.001, 0.1], alpha: [0, 1], up: 'yes' },
  speckle: { tones: 'colours', n: { whole: [1, 6000] }, size: { many: 2, of: [0.0005, 0.1] }, alpha: [0, 1] },
  stripes: { every: [0.005, 3], wide: [0.001, 3], tone: 'colour', alpha: [0, 1], up: 'yes' },
  veins: { tone: 'colour', size: [0.01, 3], wide: [0.0005, 0.1], alpha: [0, 1] },
  cloud: { tone: 'colour', size: [0.01, 3], alpha: [0, 1] },
  weave: { tone: 'colour', every: [0.001, 0.2], alpha: [0, 1] },
}
/** The most layers there may be to one, and how much of the real thing one tile of it may be. */
export const MOST_LAYERS = 8
const TILE = [0.05, 12] as const
/** Sizes of a finish are kept finer than those of furniture: a joint in a parquet floor is a millimetre and a half. */
const FINE = 10000

/** What does not go together in one: a joint as wide as the brick leaves no brick. */
function apart(x: Bag, at: string, say: Say) {
  const n = (k: string) => (typeof x[k] === 'number' ? (x[k] as number) : undefined)
  for (const [a, b] of [['joint', 'w'], ['joint', 'h'], ['gap', 'w'], ['gap', 'h']]) if ((n(a) ?? 0) >= (n(b) ?? Infinity)) say.wrong(`${at}${a}: less than ${b}, which is ${n(b)}`)
  for (const [a, b] of [['min', 'max'], ['wide', 'every']]) if ((n(a) ?? 0) > (n(b) ?? Infinity)) say.wrong(`${at}${a}: no more than ${b}, which is ${n(b)}`)
}

/** How many times over what is thrown on a finish may cover it. The thickest of the app's own does so seven times. */
const THICK = 50
/** Whether what is thrown on it could ever be drawn: so many of them, up to so big, on so much of it. What covers it over and over looks no different for it, and would keep whoever has it waiting every time. */
function thick(many: unknown, size: unknown, area: number, at: string, say: Say) {
  const times = ((many as number) * (size as number) ** 2) / area
  if (times > THICK) say.wrong(`${at}: ${many} of them up to ${size} across would cover it ${Math.round(times)} times over, and ${THICK} is the most`)
}

/** How a finish is drawn, as far as it can be: what is wrong with it is said. */
export function readLook(raw: unknown, say: Say, at = 'look.'): Look | undefined {
  const x = bag(raw)
  const { kind, ...rest } = x
  let wrong = false
  const mine: Say = { wrong: (w) => ((wrong = true), say.wrong(w)), eased: say.eased }
  if (kind === 'picture') {
    const pic = typeof x.pic === 'string' && /^[\w-]{1,60}$/.test(x.pic) ? x.pic : undefined
    if (!pic) mine.wrong(`${at}pic: the id of a picture`)
    const { pic: _, ...size } = rest
    const got = fields(size, { w: [0.05, 10], h: [0.05, 10] }, at, mine, FINE)
    return wrong ? undefined : ({ kind, pic, ...got } as Look)
  }
  if (kind === 'layers') {
    const { layers, ...tile } = rest
    const got = fields(tile, { tile: { many: 2, of: TILE } }, at, mine, FINE)
    const list = Array.isArray(layers) ? layers : []
    if (!list.length || list.length > MOST_LAYERS) mine.wrong(`${at}layers: a list of 1 to ${MOST_LAYERS}`)
    const each = list.slice(0, MOST_LAYERS).map((q, i) => {
      const { l, ...of } = bag(q)
      const here = `${at}layers ${i + 1}, `
      if (typeof l !== 'string' || !Object.hasOwn(LAYERS, l)) return mine.wrong(`${here}l: one of ${Object.keys(LAYERS).join(', ')}`)
      const one = fields(of, LAYERS[l as Layer['l']], here, mine, FINE)
      apart(one, here, mine)
      if (l === 'speckle' && Array.isArray(one.size)) {
        const [least, most] = one.size as [number, number]
        const [across, down] = (got.tile ?? []) as number[]
        if (least > most) mine.wrong(`${here}size: the smallest and then the biggest`)
        thick(one.n, most, across * down, `${here}n`, mine)
      }
      return { l, ...one }
    })
    return wrong ? undefined : ({ kind, ...got, layers: each } as Look)
  }
  if (typeof kind !== 'string' || !Object.hasOwn(LOOKS, kind)) return mine.wrong(`${at}kind: one of ${[...Object.keys(LOOKS), 'layers'].join(', ')}`), undefined
  const got = fields(rest, LOOKS[kind as keyof typeof LOOKS], at, mine, FINE)
  apart(got, at, mine)
  thick(got.many, got.max, 1, `${at}many`, mine)
  if (kind === 'zigzag' && !((got.long as number) >= (got.w as number) * 2 - 1e-9 && (got.long as number) <= (got.w as number) * 8 + 1e-9)) mine.wrong(`${at}long: from twice w to eight times`)
  return wrong ? undefined : ({ kind, ...got } as Look)
}

/** A finish as it was sent, made into one that is safe to keep and quick to draw, or nothing: what is wrong with it is said. */
export function readTexture(raw: unknown, say: Say): TextureSpec | undefined {
  const x = bag(raw)
  let wrong = false
  const mine: Say = { wrong: (w) => ((wrong = true), say.wrong(w)), eased: say.eased }
  const base = colour(x.base)
  if (!base) mine.wrong('base: a colour like #b06a4f, which is what it is from a way off')
  const use = Array.isArray(x.use) && x.use.length && x.use.length <= USES.length && x.use.every((u) => USES.some((q) => q.id === u)) ? [...new Set(x.use as SurfaceUse[])] : []
  if (!use.length) mine.wrong(`use: at least one of ${USES.map((u) => u.id).join(', ')}, and nothing else`)
  const look = readLook(x.look, mine)
  const { clear } = fields({ clear: x.clear }, { clear: [0.05, 0.6, '?'] }, '', mine)
  spare(x, { t: 0, use: 0, base: 0, look: 0, clear: 0 }, '', say)
  if (wrong || !base || !look) return undefined
  // `use` stays in the order that it was said in: what it is most used for comes first
  return { t: 'texture', use, base, look, ...(clear === undefined ? {} : { clear: clear as number }) }
}

// ───────────────────────── Used ─────────────────────────

const flat = new WeakMap<LibThing, Surface>()
/** One out of the library as whatever draws it has it: the same again for the same one, so that it is known to be. */
export function surfaceFrom(t: LibThing | undefined): Surface | undefined {
  if (t?.spec.t !== 'texture') return undefined
  let s = flat.get(t)
  if (!s) flat.set(t, (s = { id: t.id, name: t.name, ...t.spec }))
  return s
}
/** The finish that goes by an id: one of the app's own, or one that the job has a copy of. Undefined where it is not to be had here, and what has it is then drawn in what is usual there. */
export const surfaceOf = (id: ID | undefined, p?: Pick<Project, 'lib'>): Surface | undefined => surfaceFrom(libOf(p, id))

/** Which of the five facings that there have always been is most like it: for a copy of the app from before there were any others, and for whatever goes by those. */
export function nearestFinish({ look }: Pick<TextureSpec, 'look'>): WallFinish {
  const layers = look.kind === 'layers' ? look.layers : []
  const units = look.kind === 'units' ? look : layers.find((x) => x.l === 'units')
  // boards with a grain to each of them, or metal that has been brushed
  if (layers.some((x) => x.l === 'grain')) return units ? 'timber' : 'metal'
  // a sheet a metre wide is a panel, and a course far longer than it is high is slate
  if (units) return units.w >= 1 && units.h >= 0.5 ? 'metal' : units.h < 0.1 && units.w < units.h * 5 ? 'brick' : 'stone'
  return look.kind === 'boards' ? 'timber' : look.kind === 'ribs' ? 'metal' : 'render'
}

/** How much of a pattern there is before it comes round again, along it and up it: always a whole number of what it is made of, so that there is no seam. */
export function tileOf(x: Look): [number, number] {
  const fit = (one: number, want: number, by = 1) => one * by * Math.max(1, Math.round(want / (one * by)))
  // enough of them for no one to be noticed coming round again, and never so many that it is slow to draw
  const want = (one: number) => Math.max(0.3, Math.min(1.8, one * 20))
  switch (x.kind) {
    case 'plain':
      return [1, 1]
    case 'grains':
      return [1.2, 1.2]
    case 'units': {
      const turns = x.turns ? x.tones.length : 1
      return [fit(x.bond === 'flemish' ? x.w * 1.5 : x.w, want(x.w), turns), fit(x.h, want(x.h), Math.max(turns, x.bond === 'stack' ? 1 : x.bond === 'third' ? 3 : 2))]
    }
    case 'boards': {
      const across = fit(x.w, want(x.w))
      const along = x.long ? fit(x.long, 2.4) : 2.4
      return x.up ? [across, along] : [along, across]
    }
    case 'ribs':
      return x.up ? [fit(x.every, 1), 1] : [1, fit(x.every, 1)]
    case 'zigzag': {
      const side = fit(x.w * Math.max(2, Math.round(x.long / x.w)) * 2, 1)
      return [side, side]
    }
    case 'clouds':
      return [2.4, 2.4]
    case 'picture':
      return [x.w, x.h]
    case 'layers':
      return x.tile
  }
}

/** The same number for the same name on every device: a pattern is as mixed as it was the last time. */
export const seedOf = (id: string): number => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483645, 7) + 1
