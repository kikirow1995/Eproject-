// Something for the library made by hand out of another that is there: the same, but for what it is called, how big it is, what colours it
// has, and what is filled in about a finish or a piece of a building. The shape of a thing is worked out afresh from the one that it is
// made from each time that a size or a colour is changed, so that going to another and back again leaves it as it was.

import { ASSET_CATEGORY, POINT_KINDS } from './catalog'
import { CONSERVATORIES, DOORS_OUT, GLASS_ROOFS } from './conservatory'
import type { Rule } from './fields'
import type { LibThing, ModelSpec, PartSpec } from './library'
import { bake, CLEAR, measure, mm, stands, type P2, type Shape, type V3 } from './look3'
import { anotherName } from './made'
import { asStyle, STYLE, STYLES } from './openstyles'
import { PARTS, readThing, type Know, type Read } from './readthing'
import { ASSET_TYPES, typeCode } from './site'
import { LAYERS, LOOKS, tileOf, type Layer, type Look, type TextureSpec } from './surfaces'
import type { AssetCategory } from './types'

export interface Size {
  w: number
  d: number
  ht: number
}

/** One that is being made: what has been said of it so far. Nothing of it is in the library before it is kept. */
export interface Making {
  /** What it is made from. Its sizes and its colours are worked out from this. */
  from: LibThing
  /** It is `from` itself that is to be so from now on, and not another one. */
  same?: true
  id: string
  name: string
  words: string
  group: string
  /** As it was, but for what is filled in about it. The shapes of a model are left alone here: see `size` and `tones`. */
  spec: LibThing['spec']
  size?: Size
  /** What each of its colours that nobody was meant to choose is to be instead. */
  tones?: Record<string, string>
}

/** Another like one of them, or that one to be changed: as it stands before anything has been said. */
export function likeIt(from: LibThing, same?: true): Making {
  const { id, name, words = '', group, spec } = from
  return { from, ...(same ? { same, id } : { id: crypto.randomUUID() }), name: same ? name : anotherName(name), words, group, spec: structuredClone(spec) }
}

let known: Know | undefined
/** What there is of wired items, and the letters that they and listed equipment go by. */
const know = (): Know =>
  (known ??= {
    kinds: new Set(POINT_KINDS.map((k) => k.id)),
    codes: new Set([...ASSET_TYPES.map((t) => t.code), ...POINT_KINDS.map((k) => k.short), ...(Object.keys(ASSET_CATEGORY) as AssetCategory[]).map((category) => typeCode({ category })), 'APP']),
  })
/** Whether a number may start with these: some are what listed equipment and wired items go by. */
export const freeLetters = (code: string): boolean => /^[A-Z]{1,4}$/.test(code) && !know().codes!.has(code)

/** What it comes to, read as anything else for the library is: or what is wrong with it. */
export function comesTo({ from, same, id, name, words, group, spec, size, tones }: Making): Read {
  const said = spec.t === 'model' && from.spec.t === 'model' ? { ...spec, ...recoloured(size ? sized(from.spec, size) : from.spec, tones) } : spec
  return readThing({ id, v: same ? from.v + 1 : 1, kind: from.kind, name, words, group, spec: said, made: same && from.made === 'ai' ? 'ai' : 'you' }, know())
}

// ───────────────────────── The size of a thing ─────────────────────────

const WAYS = [0, 1, 2] as const
/** Of what there is one way, a leg or a door of this much is thin: it stays as thick as it is, however long the whole of it is made. So does what is left between two of them, or from one to the end of it, where that is next to nothing: the edge of a table over its legs. */
const THIN = 0.12
const SLIGHT = 0.05

/** The block that a shape fills before it is turned or put anywhere: the middle of it, and half of it each way. */
function blockOf(x: Shape): { mid: V3; half: V3 } {
  if (x.s === 'box' || x.s === 'ball') return { mid: [0, 0, 0], half: x.size.map((n) => n / 2) as V3 }
  if (x.s === 'rod') {
    const r = Math.max(x.r, x.top ?? x.r)
    return { mid: [0, 0, 0], half: [r, x.h / 2, r] }
  }
  const [xs, ys] = [x.pts.map((p) => p[0]), x.pts.map((p) => p[1])]
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)]
  if (x.s === 'lathe') return { mid: [0, (y0 + y1) / 2, 0], half: [Math.max(...xs), (y1 - y0) / 2, Math.max(...xs)] }
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
  return { mid: [(x0 + x1) / 2, (y0 + y1) / 2, 0], half: [(x1 - x0) / 2, (y1 - y0) / 2, x.d / 2] }
}
/** Where the middle of that block is, and how far it goes from there each way, once it is turned and put in its place. */
function placeOf(m: readonly number[], { mid, half }: { mid: V3; half: V3 }): { at: V3; far: V3 } {
  const sum = (a: number, f: (i: number) => number) => WAYS.reduce<number>((n, i) => n + f(a * 3 + i), 0)
  return { at: WAYS.map((a) => m[9 + a] + sum(a, (i) => m[i] * mid[i % 3])) as V3, far: WAYS.map((a) => sum(a, (i) => Math.abs(m[i]) * half[i % 3])) as V3 }
}

type Move = (n: number) => number
/** Where each place along one way of it goes when all of it is made `to` long: what is thin stays as thick as it was, and what is between takes the difference. */
function stretch(spans: readonly [number, number][], lo: number, hi: number, to: number, evenly: boolean): Move {
  const long = hi - lo
  const k = to / long
  const thin: [number, number][] = [[lo, lo]]
  if (!evenly)
    for (const [a, b] of [...spans.filter(([a, b]) => b - a <= long * THIN), [hi, hi] as const].sort((p, q) => p[0] - q[0])) {
      const last = thin.at(-1)!
      if (a <= last[1] + long * SLIGHT) last[1] = Math.max(last[1], b)
      else thin.push([a, b])
    }
  const kept = thin.reduce((n, [a, b]) => n + b - a, 0)
  const by = (to - kept) / (long - kept)
  // there has to be something left to take it. Where there is not, all of it does
  if (long - kept < long * 0.3 || by < 0.4) return (n) => n * k
  return (n) => lo * k + by * (n - lo) + (1 - by) * thin.reduce((s, [a, b]) => s + Math.max(0, Math.min(n, b) - a), 0)
}

/** Whether it is round, seen from above, so that it is only ever as much deeper as it is wider. */
export function isRound({ w, d, parts }: ModelSpec): boolean {
  const most = Math.max(w, d) * 0.6
  return parts.some((x) => x.again?.some((g) => 'round' in g) || ((x.s === 'rod' || x.s === 'lathe') && Math.abs(stands({ ...x, again: undefined })[0][4]) > 0.999 && blockOf(x).half[0] * 2 >= most))
}

/** Nothing is thinner than this. */
const least = (n: number) => Math.max(0.001, n)
/** Places along an outline so many times as far apart, to the millimetre that they are kept to: any two that were apart are so still, or an outline with a narrow slot in it would touch itself. */
function apart(ns: readonly number[], by: number): number[] {
  const to = new Map<number, number>()
  let last = -Infinity
  for (const n of [...new Set(ns)].sort((a, b) => a - b)) to.set(n, (last = Math.max(last + 0.001, Math.round(n * by * 1000) / 1000)))
  return ns.map((n) => to.get(n)!)
}
const dot = (p: readonly number[], q: readonly number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
/** Which way round a shape stands once all of it has been made `by` as long each way, and how many times as long it then is along each of its own. A leg that leans leans more or less than it did, and its ends are where they should be: the longest of its ways comes first, and the others stay square to that. */
function leaning(m: readonly number[], by: V3, half: V3, first?: number): { turn: V3 | undefined; k: V3 } {
  const ways = WAYS.map((i) => WAYS.map((a) => m[a * 3 + i]))
  const order = [...WAYS].sort((i, j) => (j === first ? 1 : 0) - (i === first ? 1 : 0) || half[j] - half[i])
  const out: number[][] = []
  const k: V3 = [1, 1, 1]
  for (const i of order) {
    let v = ways[i].map((n, a) => n * by[a])
    for (const u of out.filter(Boolean)) {
      const on = dot(u, v)
      v = v.map((n, a) => n - u[a] * on)
    }
    k[i] = Math.hypot(...v)
    out[i] = v.map((n) => n / (k[i] || 1))
  }
  const [x, y, z] = out
  const deg = (n: number) => (n * 180) / Math.PI
  const flat = Math.abs(x[2]) > 0.99999
  const turn = [flat ? Math.atan2(-z[1], y[1]) : Math.atan2(y[2], z[2]), Math.asin(Math.max(-1, Math.min(1, -x[2]))), flat ? 0 : Math.atan2(x[1], x[0])].map(deg) as V3
  return { turn: turn.some((n) => Math.abs(n) > 0.05) ? turn : undefined, k }
}

function resized(spec: ModelSpec, to: V3, round: boolean): ModelSpec {
  const all = spec.parts.map((x) => ({ x, block: blockOf(x), each: stands(x) }))
  const spans = all.flatMap(({ block, each }) => each.map((m) => placeOf(m, block)))
  const from: [number, number][] = [[-spec.w / 2, spec.w / 2], [0, spec.ht], [-spec.d / 2, spec.d / 2]]
  const move = WAYS.map((a) => stretch(spans.map(({ at, far }) => [at[a] - far[a], at[a] + far[a]]), ...from[a], to[a], round && a !== 1))
  const parts = all.map(({ x, block, each: [m] }): Shape => {
    const { at, far } = placeOf(m, block)
    const put = (a: number, on = 0) => {
      const [p, q] = [move[a](at[a] + on - far[a]), move[a](at[a] + on + far[a])]
      return { mid: (p + q) / 2, by: far[a] > 1e-6 ? (q - p) / 2 / far[a] : 1 }
    }
    const now = WAYS.map((a) => put(a))
    const { turn, k } = leaning(m, now.map((n) => n.by) as V3, block.half, x.s === 'rod' || x.s === 'lathe' ? 1 : undefined)
    // what is turned on a lathe is as round as it was, and no wider than there is room for
    const out = Math.min(k[0], k[2])
    const middle = block.mid.map((n, i) => n * (x.s === 'lathe' && i !== 1 ? out : k[i]))
    const [stood] = stands({ ...x, at: [0, 0, 0], turn, again: undefined })
    const more = {
      ...(turn ? { turn } : { turn: undefined }),
      at: WAYS.map((a) => now[a].mid - WAYS.reduce<number>((n, i) => n + stood[a * 3 + i] * middle[i], 0)) as V3,
      ...(x.again ? { again: x.again.map((g) => ('round' in g ? g : { ...g, by: g.by.map((n, a) => (put(a, n * (g.n - 1)).mid - now[a].mid) / (g.n - 1)) as V3 })) } : {}),
    }
    if (x.s === 'box' || x.s === 'ball') return { ...x, ...more, size: x.size.map((n, i) => least(n * k[i])) as V3 }
    if (x.s === 'rod') return { ...x, ...more, r: x.r && least(x.r * out), ...(x.top === undefined ? {} : { top: x.top && least(x.top * out) }), h: least(x.h * k[1]) }
    if (x.s === 'lathe') return { ...x, ...more, pts: x.pts.map(([p, q]): P2 => [p * out, q * k[1]]) }
    const [xs, ys] = [apart(x.pts.map((p) => p[0]), k[0]), apart(x.pts.map((p) => p[1]), k[1])]
    return { ...x, ...more, pts: xs.map((n, i): P2 => [n, ys[i]]), d: least(x.d * k[2]) }
  })
  return { ...spec, parts, ...(spec.above ? { above: spec.above.map((r) => r.map(([p, q]): P2 => [move[0](p), move[2](q)])) } : {}) }
}

/** A shape as the library keeps it: every number in it to the thousandth. */
const kept = <T,>(x: T): T => (typeof x === 'number' ? mm(x) : Array.isArray(x) ? x.map(kept) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, kept(v)])) : x) as T

/** A thing in another size: as near to it as it can be had, for what is round stays round. */
export function sized(spec: ModelSpec, { w, d, ht }: Size): ModelSpec {
  const round = isRound(spec)
  const want: V3 = [w, ht, round ? (spec.d * w) / spec.w : d]
  if ([spec.w, spec.ht, spec.d].every((n, a) => Math.abs(n - want[a]) < 0.0005)) return spec
  let aim = want
  let best = { off: Infinity, spec }
  // what leans, or is round, comes out a little longer or shorter than it was asked to be, and is asked again for as much as it was out. The
  // last millimetre is in how each part of it is rounded, and a whole one more or less would only go past it
  for (let i = 0; i < 12; i++) {
    const near = resized(spec, aim, round)
    const now = { ...near, parts: near.parts.map(kept) }
    const got = measure(bake(now))
    const off = [got.w, got.ht - got.foot, got.d].map((n, a) => want[a] - n)
    const most = Math.max(...off.map((n, a) => Math.abs(n) / want[a]))
    if (most < best.off) best = { off: most, spec: now }
    if (off.every((n, a) => Math.abs(n) < 0.0004 || (round && a === 2))) break
    aim = aim.map((n, a) => Math.max(n / 2, n + off[a] * (Math.abs(off[a]) < 0.003 ? 0.4 : 1))) as V3
    if (round) aim[2] = (spec.d * aim[0]) / spec.w
  }
  return best.spec
}

// ───────────────────────── Colours ─────────────────────────

/** The colours of a thing that nobody was meant to choose, what there is most of first. What is glass stays glass. */
export function tonesIn(spec: ModelSpec): string[] {
  const all = new Map<string, number>()
  for (const x of spec.parts) {
    if (!x.tone.startsWith('#') || x.tone.toLowerCase() === CLEAR) continue
    const [a, b, c] = blockOf(x).half
    all.set(x.tone, (all.get(x.tone) ?? 0) + (a * b + b * c + c * a) * (x.again ?? []).reduce((n, g) => n * g.n, 1))
  }
  return [...all].sort((p, q) => q[1] - p[1]).map(([tone]) => tone)
}
const recoloured = (spec: ModelSpec, tones: Record<string, string> = {}): Pick<ModelSpec, 'parts' | 'above'> => ({ parts: spec.parts.map((x) => (Object.hasOwn(tones, x.tone) ? { ...x, tone: tones[x.tone] } : x)), ...(spec.above ? { above: spec.above } : {}) })

const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
const hex = (c: readonly number[]) => `#${c.map((n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join('')}`
const mean = (tones: readonly string[]) => hex([0, 1, 2].map((i) => tones.reduce((n, c) => n + rgb(c)[i], 0) / tones.length))

/** Bricks, tiles, blocks or boards, however the finish that is made of them is drawn. */
export type Laid = Extract<Look, { kind: 'units' | 'boards' | 'zigzag' }> | Extract<Layer, { l: 'units' }>
export function laidIn(look: Look): Laid | undefined {
  if (look.kind === 'layers') return look.layers.find((x) => x.l === 'units')
  return look.kind === 'units' || look.kind === 'boards' || look.kind === 'zigzag' ? look : undefined
}

/** The colours of a finish that go with it when it is had in another. What is between bricks is not one of them. */
const DYED = ['tones', 'colours', 'gaps', 'to', 'veins', 'tone']
/**
 * A finish in another colour altogether: each of those in it is as far from the new one as it was from the old. `from`: what it was made from,
 * which says how far that was. White has nothing lighter than itself, and what had been that way once would have come out all of one colour.
 */
export function inColour(spec: TextureSpec, to: string, from: TextureSpec = spec): TextureSpec {
  const like = from.look.kind === spec.look.kind ? from : spec
  const by = rgb(to).map((n, i) => n - rgb(like.base)[i])
  const moved = (c: string) => hex(rgb(c).map((n, i) => n + by[i]))
  const dyed = <T extends object>(x: T, y: object): T => {
    const out = { ...x } as Record<string, unknown>
    for (const [k, v] of Object.entries(y)) if (DYED.includes(k) && k in x) out[k] = Array.isArray(v) ? (v as string[]).map(moved) : moved(v as string)
    return out as T
  }
  const { look } = spec
  const { look: was } = like
  return { ...spec, base: to.toLowerCase(), look: look.kind === 'layers' && was.kind === 'layers' ? { ...look, layers: look.layers.map((x, i) => dyed(x, was.layers[i]?.l === x.l ? was.layers[i] : x)) } : dyed(look, was) }
}

// ───────────────────────── What a finish is laid in ─────────────────────────

/** As much of it as is drawn before it comes round again, for bricks or boards that are now of another size: a whole number of them, or the last would be cut. */
function tiled(look: Extract<Look, { kind: 'layers' }>): Look {
  const units = look.layers.find((x) => x.l === 'units')
  if (!units) return look
  const turns = units.bond === 'herringbone' || units.bond === 'basket'
  const one = turns ? units.h * 2 * Math.max(2, Math.round(units.w / units.h)) : units.w
  const rows = turns ? one : units.h * (units.bond === 'half' ? 2 : units.bond === 'third' ? 3 : 1)
  const fit = (step: number, was: number, few: number) => step * Math.max(1, Math.min(Math.floor(12 / step), Math.max(few, Math.round(was / step))))
  const tile: [number, number] = [fit(one, look.tile[0], turns ? 1 : 4), fit(rows, look.tile[1], turns ? 1 : 2)]
  const more = (tile[0] * tile[1]) / (look.tile[0] * look.tile[1])
  if (Math.abs(more - 1) < 1e-6 && Math.abs(tile[0] - look.tile[0]) < 1e-6) return look
  const layers = look.layers.map((x): Layer => {
    // a coat of one colour is a stripe as wide as all that is drawn
    if (x.l === 'stripes' && x.wide >= x.every - 1e-6) return { ...x, every: Math.min(3, x.up ? tile[0] : tile[1]), wide: Math.min(3, x.up ? tile[0] : tile[1]) }
    return x.l === 'speckle' ? { ...x, n: Math.max(1, Math.min(6000, Math.round(x.n * more))) } : x
  })
  return { ...look, tile, layers }
}

/** A finish with whatever does not go together put right: a joint is less than the brick, and the biggest grain is no smaller than the smallest. */
export function agreed(look: Look): Look {
  if (look.kind === 'units') return { ...look, joint: Math.min(look.joint, Math.min(look.w, look.h) - 0.002) }
  if (look.kind === 'boards') return { ...look, gap: Math.min(look.gap, look.w - 0.002) }
  if (look.kind === 'ribs') return { ...look, wide: Math.min(look.wide, look.every) }
  if (look.kind === 'zigzag') return { ...look, long: Math.max(look.w * 2, Math.min(look.w * 8, look.long)), joint: Math.min(look.joint, look.w - 0.002) }
  if (look.kind === 'grains') {
    const max = Math.max(look.min, look.max)
    return { ...look, max, many: Math.max(10, Math.min(look.many, Math.floor(49 / max ** 2))) }
  }
  if (look.kind !== 'layers') return look
  const [w, h] = look.tile
  const layers = look.layers.map((x): Layer => {
    if (x.l === 'units') return { ...x, gap: Math.min(x.gap, Math.min(x.w, x.h) - 0.002) }
    if (x.l === 'stripes') return { ...x, wide: Math.min(x.wide, x.every) }
    return x.l === 'speckle' ? { ...x, n: Math.max(1, Math.min(x.n, Math.floor((49 * w * h) / x.size[1] ** 2))) } : x
  })
  return tiled({ ...look, layers })
}

/** Every number of it no less and no more than there may be of that. */
function within<T extends object>(x: T, rules: Record<string, Rule>): T {
  const out = { ...x } as T & Record<string, unknown>
  for (const [k, r] of Object.entries(rules)) if (Array.isArray(r) && typeof r[0] === 'number' && typeof out[k] === 'number') (out as Record<string, unknown>)[k] = Math.max(r[0], Math.min(r[1] as number, out[k]))
  return out
}
const bounded = (look: Look): Look => (look.kind === 'picture' ? look : look.kind === 'layers' ? { ...look, layers: look.layers.map((x) => within(x, LAYERS[x.l])) } : within(look, LOOKS[look.kind]))

/** A finish with something else said of what it is laid in. */
export function relaid(spec: TextureSpec, to: Partial<Record<string, unknown>>): TextureSpec {
  const { look } = spec
  const now = agreed(bounded(look.kind === 'layers' ? { ...look, layers: look.layers.map((x) => (x.l === 'units' ? ({ ...x, ...to } as Layer) : x)) } : ({ ...look, ...to } as Look)))
  const tones = to.tones ? (laidIn(now) as { tones: string[] } | undefined)?.tones : undefined
  return { ...spec, look: now, ...(tones ? { base: mean(tones) } : {}) }
}

/** How big what it is laid in is, metres, without the joint: a brick is known by its own size. */
export function pieceOf(x: Laid): { w: number; h?: number; joint: number } {
  if ('l' in x) return { w: x.w - x.gap, h: x.h - x.gap, joint: x.gap }
  if (x.kind === 'units') return { w: x.w - x.joint, h: x.h - x.joint, joint: x.joint }
  return x.kind === 'boards' ? { w: x.w, joint: x.gap } : { w: x.long, h: x.w, joint: x.joint }
}
/** The same said the other way about: what has to be put down for a brick of that size. */
export function ofPiece(x: Laid, to: { w?: number; h?: number; joint?: number }): Partial<Record<string, number>> {
  const { w, h = 0, joint } = { ...pieceOf(x), ...to }
  if ('l' in x) return { w: w + joint, h: h + joint, gap: joint }
  if (x.kind === 'units') return { w: w + joint, h: h + joint, joint }
  return x.kind === 'boards' ? { w, gap: joint } : { long: w, w: h, joint }
}

// ───────────────────────── What there is to fill in ─────────────────────────

/** One thing that can be filled in: what it is called, and what may be put there. */
export type Box = { k: string; label: string } & (
  | { as: 'mm' | 'm' | 'whole'; least: number; most: number; may?: boolean }
  | { as: 'part' }
  | { as: 'yes' }
  | { as: 'colours' }
  | { as: 'colour'; may?: boolean }
  | { as: 'pick'; of: { value: string; label: string }[] }
)
type Said = Record<string, string | [label: string, more: 'm' | 'part' | Record<string, string>]>

/** What there is to fill in of those that something is said for here, by the same rules as the reader goes by. */
function boxesOf(rules: Record<string, Rule>, said: Said): Box[] {
  return Object.entries(said).flatMap(([k, x]): Box[] => {
    const [label, more] = typeof x === 'string' ? [x, undefined] : x
    const r = rules[k]
    if (!r) return []
    if (r === 'yes') return [{ k, label, as: 'yes' }]
    if (r === 'colours') return [{ k, label, as: 'colours' }]
    if (r === 'colour' || r === 'colour?') return [{ k, label, as: 'colour', ...(r === 'colour?' ? { may: true } : {}) }]
    if (r === 'id?' || 'many' in r) return []
    if ('whole' in r) return [{ k, label, as: 'whole', least: r.whole[0], most: r.whole[1], ...(r.may ? { may: true } : {}) }]
    if (typeof r[0] === 'string') return [{ k, label, as: 'pick', of: (r as readonly string[]).filter((v) => v !== '?').map((value) => ({ value, label: (more as Record<string, string> | undefined)?.[value] ?? value })) }]
    const [least, most, may] = r as readonly [number, number, '?'?]
    if (more === 'part') return [{ k, label, as: 'part' }]
    return [{ k, label, as: more === 'm' ? 'm' : k === 'many' ? 'whole' : 'mm', least, most, ...(may ? { may: true } : {}) }]
  })
}

const PART = 'part' as const
/** How bricks and tiles are laid over one another, in the words of whoever lays them. */
export const BONDS: Record<string, string> = {
  stretcher: 'Half over the one below',
  half: 'Half over the one below',
  third: 'A third over the one below',
  stack: 'One straight over another',
  random: 'As they come, no two alike',
  header: 'End on, all of them',
  flemish: 'Flemish bond',
  english: 'English bond',
  herringbone: 'Herringbone',
  basket: 'Basket weave',
}
/** Those that a finish of its sort can be laid in. */
export const bondsOf = (x: Laid): { value: string; label: string }[] | undefined => {
  const all: readonly string[] | undefined = 'l' in x ? (LAYERS.units.bond as readonly string[]) : x.kind === 'units' ? (LOOKS.units.bond as readonly string[]) : undefined
  return all?.map((value) => ({ value, label: BONDS[value] }))
}

const LOOK_SAID: Record<keyof typeof LOOKS, Said> = {
  plain: {},
  grains: { colours: 'Colours of the grains', min: 'The smallest of them', max: 'The biggest of them', many: 'How many to a square metre' },
  units: { vary: ['How unlike each other', PART], edge: ['Light on their edges', PART], odd: ['Odd lengths', PART], turns: 'Their colours take turns' },
  boards: { long: ['Length of each', 'm'], up: 'Upright', gaps: 'Colour between them', grain: ['Grain', PART], lap: 'Each laps over the one below' },
  ribs: { every: 'From one rib to the next', wide: 'Width of a rib', form: ['Shape', { box: 'Square', roll: 'Rolled, like corrugated iron', seam: 'A thin seam standing up' }], deep: ['How deep', PART], up: 'Upright' },
  zigzag: { joints: 'Colour between them', grain: ['Grain', PART] },
  clouds: { to: 'The colour it clouds to', deep: ['How strong', PART], size: ['How big the clouds are', 'm'], veins: 'Lines through it' },
}
const LAYER_SAID: { [K in Layer['l']]: [name: string, said: Said] } = {
  units: ['How even they are', { vary: ['How unlike each other', PART], edge: ['Light on their edges', PART] }],
  grain: ['Grain', { tone: 'Colour', alpha: ['How strong', PART], fine: 'How far apart' }],
  speckle: ['Specks', { tones: 'Colours', alpha: ['How strong', PART] }],
  stripes: ['Stripes', { tone: 'Colour', alpha: ['How strong', PART], every: 'From one to the next', wide: 'How wide' }],
  veins: ['Veins', { tone: 'Colour', alpha: ['How strong', PART], size: ['How far apart', 'm'], wide: 'How wide' }],
  cloud: ['Cloudy patches', { tone: 'Colour', alpha: ['How strong', PART], size: ['How big they are', 'm'] }],
  weave: ['Weave', { tone: 'Colour', alpha: ['How strong', PART], every: 'From thread to thread' }],
}

/** What there is to fill in about how a finish is drawn, besides what it is laid in: all in one, or for each layer of it by its name. `at`: which layer. */
export function boxesIn(look: Look): { name?: string; at?: number; boxes: Box[] }[] {
  if (look.kind === 'picture') return []
  if (look.kind !== 'layers') return [{ boxes: boxesOf(LOOKS[look.kind], LOOK_SAID[look.kind]) }]
  return look.layers.map((x, at) => {
    const [name, said] = LAYER_SAID[x.l]
    // a coat of one colour under all the rest is no stripe
    const coat = x.l === 'stripes' && x.wide >= x.every - 1e-6
    return { name: coat ? 'Colour under the rest' : name, at, boxes: boxesOf(LAYERS[x.l], coat ? { tone: 'Colour' } : said) }
  })
}
/** A finish with one of those filled in. */
export function drawnSo(spec: TextureSpec, at: number | undefined, k: string, v: unknown): TextureSpec {
  const set = <T extends object>(x: T): T => {
    const out = { ...x, [k]: v } as T & Record<string, unknown>
    if (v === undefined || v === false) delete (out as Record<string, unknown>)[k]
    return out
  }
  const { look } = spec
  const now = look.kind === 'layers' && at !== undefined ? { ...look, layers: look.layers.map((x, i) => (i === at ? set(x) : x)) } : set(look)
  return { ...spec, look: agreed(bounded(now)) }
}

const PARTS_SAID: { [K in Exclude<PartSpec['of'], 'piece'>]: Said } = {
  door: { style: ['Style', Object.fromEntries(STYLES.map((s) => [s.id, s.label]))], width: ['Width', 'm'], height: ['Height', 'm'], sill: ['Up off the floor', 'm'], panels: 'Leaves', bars: 'Glazing bars', colour: 'Colour', frosted: 'Frosted glass' },
  window: { style: ['Style', Object.fromEntries(STYLES.map((s) => [s.id, s.label]))], width: ['Width', 'm'], height: ['Height', 'm'], sill: ['Up off the floor', 'm'], out: ['Stands out', 'm'], panels: 'Lights', bars: 'Glazing bars', colour: 'Colour', frosted: 'Frosted glass' },
  wall: { dwarf: ['Low wall under the glass', 'm'], tall: ['How high it goes', 'm'], pane: ['From one upright to the next', 'm'], colour: 'Frames' },
  conservatory: {
    style: ['Style', Object.fromEntries(CONSERVATORIES.map((s) => [s.id, s.label]))],
    width: ['Width, along the house', 'm'],
    depth: ['Depth, out from the house', 'm'],
    dwarf: ['Low wall under the glass', 'm'],
    top: ['Glass up to', 'm'],
    doors: ['Doors out', Object.fromEntries(DOORS_OUT.map((s) => [s.id, s.label]))],
    roof: ['Roof', Object.fromEntries(GLASS_ROOFS.map((s) => [s.id, s.label]))],
    colour: 'Frames',
  },
}
/** What there is to fill in about a piece of a building. A porch or a garage is altered once it is up, as any room is. */
export function partBoxes(spec: PartSpec): Box[] {
  if (spec.of === 'piece') return []
  const s = spec.of === 'door' || spec.of === 'window' ? STYLE[spec.style] : undefined
  return boxesOf(PARTS[spec.of], PARTS_SAID[spec.of]).filter(({ k }) => {
    if (k === 'out') return s?.out !== undefined
    if (k === 'panels') return s?.moves !== 'up'
    if (k === 'bars' || k === 'frosted') return !s || s.of === 'window' || s.glass || s.id === 'half' || (k === 'bars' && !!s.shut && s.id !== 'roller')
    return true
  })
}
/** A piece of a building with one of those filled in. A door of another style is as big as those are, and keeps its colour. */
export function builtSo(spec: PartSpec, k: string, v: unknown): PartSpec {
  if (k === 'style' && (spec.of === 'door' || spec.of === 'window')) {
    const { of, colour, frosted } = spec
    return { t: 'part', of, ...asStyle(v as typeof spec.style), ...(colour ? { colour } : {}), ...(frosted ? { frosted } : {}) } as PartSpec
  }
  const out = { ...spec, [k]: v } as PartSpec & Record<string, unknown>
  if (v === undefined || v === false) delete out[k]
  if (out.of === 'wall' && out.tall !== undefined && (out.dwarf ?? 0) > out.tall - 0.2) out.dwarf = Math.max(0, out.tall - 0.2)
  if (out.of === 'conservatory') out.top = Math.max(out.top, Math.min(3.5, out.dwarf + 0.3))
  return out
}

/** How much of a finish is worth seeing from side to side while it is being changed, metres: a few courses of it. */
export const across = (look: Look): number => Math.min(tileOf(look)[0], 2.4)
