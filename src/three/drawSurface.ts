// Draws a finish: one tile of it, the same one whoever draws it, on a canvas or in plain dots. Only squares of colour are put down, or
// dots for one that is made of layers, and all of it comes from numbers that have been read (see model/surfaces.ts). There is nothing of
// three.js in it, so that the menus have it without the 3D view.

import { seedOf, tileOf, type Bond, type Layer, type Look, type Surface } from '../model/surfaces'

/** As much of a canvas as is wanted here. */
export interface Pen {
  fillStyle: string | CanvasGradient | CanvasPattern
  fillRect(x: number, y: number, w: number, h: number): void
}

const chances = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const parts = (c: string) => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16))
/** Lighter (more than nothing) or darker, by so much of the way. */
const wash = (by: number) => (by >= 0 ? `rgba(255,244,226,${Math.min(0.6, by).toFixed(3)})` : `rgba(26,18,12,${Math.min(0.7, -by).toFixed(3)})`)

/** How each course of a bond is set out: the lengths that come round in it, and where the first one starts, as parts of a whole brick. */
export function course(bond: Bond, row: number): { run: number[]; from: number } {
  const odd = row % 2 === 1
  switch (bond) {
    case 'stack':
      return { run: [1], from: 0 }
    case 'third':
      return { run: [1], from: (row % 3) / 3 }
    case 'header':
      return { run: [0.5], from: odd ? 0.25 : 0 }
    case 'english':
      return odd ? { run: [0.5], from: 0.25 } : { run: [1], from: 0 }
    case 'flemish':
      return { run: [1, 0.5], from: odd ? 0.75 : 0 }
    default:
      return { run: [1], from: odd ? 0.5 : 0 }
  }
}

/** Into how many equal parts a brick is cut by the joints over it and under it. */
const CUT: Record<Bond, number> = { stack: 1, stretcher: 2, third: 3, header: 4, english: 4, flemish: 6 }
/** How many of whatever it is made of there are to a tile, across it and down it. A long brick and the short one after it count as one. */
function made(x: Look): [number, number] {
  const [w, h] = tileOf(x)
  const n = (length: number, one: number) => Math.max(1, Math.round(length / one))
  if (x.kind === 'units') return [n(w, x.bond === 'flemish' ? x.w * 1.5 : x.w), n(h, x.h)]
  if (x.kind === 'zigzag') return [n(w, x.w), n(h, x.w)]
  if (x.kind === 'layers') {
    const units = x.layers.find((l) => l.l === 'units')
    if (units) return setOut(units, w, h)
    const stripes = (up: boolean) => x.layers.find((l) => l.l === 'stripes' && !!l.up === up) as Extract<Layer, { l: 'stripes' }> | undefined
    return [n(w, stripes(true)?.every ?? w), n(h, stripes(false)?.every ?? h)]
  }
  if (x.kind !== 'boards' && x.kind !== 'ribs') return [1, 1]
  const one = x.kind === 'boards' ? x.w : x.every
  return x.up ? [n(w, one), 1] : [1, n(h, one)]
}

/** A tile of a metre or less that is made of layers is never drawn in more than this many dots a side: more would not show. */
const SMALL = 256
/** How many dots a tile of it is drawn in, across and down, and how many go to a metre: `most` along its longer side, and no finer than there is anything to see. */
export function dotsOf(s: Surface, most = 512): [w: number, h: number, k: number] {
  const x = s.look
  if (x.kind === 'plain') return [8, 8, 8]
  const [w, h] = tileOf(x)
  // what is worked out dot by dot is dear: it is drawn small, unless a tile of it is big enough for that to show
  const side = Math.max(w, h)
  const k = x.kind === 'layers' ? Math.min(side > 1 ? most : Math.min(most, SMALL), 2200 * side) / side : Math.min(570, most / side)
  // each brick is a whole number of dots, or one joint is sharp and the next is a smear. From a way off it is seen at a half of its size, or a
  // quarter or an eighth: where it is still a whole number then, no course stands out from the rest as a line across the wall
  const whole = (length: number, n: number, cut: number) => {
    const one = (length * k) / n
    for (const by of [16, 8, 4, 2]) {
      const q = by * cut
      const near = [Math.ceil(one / q - 0.1) * q, Math.floor(one / q) * q].find((x) => x >= one * 0.8 && x <= one * 1.4 && n * x <= most)
      if (near) return n * near
    }
    return n * Math.max(1, Math.floor(one / cut)) * cut
  }
  const [across, down] = made(x)
  return [whole(w, across, x.kind === 'units' ? CUT[x.bond] : 1), whole(h, down, 1), k]
}

/** Draw a tile of it `W` by `H` dots, `k` of them to a metre. A picture, and what is made of layers, is no more than its own colour here (see `surfaceDots` and `surfaceCanvas`). */
export function drawSurface(g: Pen, W: number, H: number, k: number, s: Surface) {
  const x = s.look
  const [across, down] = made(x)
  const joint = (m: number) => (m ? Math.max(1, Math.round(m * k)) : 0)
  const rnd = chances(seedOf(s.id))
  const any = <T,>(list: T[]) => list[Math.floor(rnd() * list.length)]
  /** Put down again at every side of the tile that it laps over, so that there is no seam. */
  const round = (px: number, py: number, w: number, h: number) => {
    for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) if (px + ox < W && px + ox + w > 0 && py + oy < H && py + oy + h > 0) g.fillRect(px + ox, py + oy, w, h)
  }
  const put = (style: string, px: number, py: number, w: number, h: number) => {
    if (w <= 0 || h <= 0) return
    g.fillStyle = style
    round(px, py, w, h)
  }
  g.fillStyle = s.base
  g.fillRect(0, 0, W, H)
  /** The grain of wood along a length of it. */
  const grain = (px: number, py: number, w: number, h: number, deep: number, up = false) => {
    const n = Math.round(6 + 10 * deep)
    for (let i = 0; i < n; i++) {
      const [at, from, long] = [rnd(), rnd() * 0.7, 0.2 + rnd() * 0.5]
      const style = wash((rnd() > 0.45 ? -1 : 1) * (0.05 + rnd() * 0.12) * deep)
      if (up) put(style, px + at * (w - 1), py + from * h, Math.max(1, k * 0.0015), Math.min(long, 1 - from) * h)
      else put(style, px + from * w, py + at * (h - 1), Math.min(long, 1 - from) * w, Math.max(1, k * 0.0015))
    }
  }
  switch (x.kind) {
    case 'plain':
    case 'picture':
    case 'layers':
      return
    case 'grains': {
      const n = Math.min(6000, Math.round((x.many * W * H) / (k * k)))
      for (let i = 0; i < n; i++) {
        const r = Math.max(1, (x.min + rnd() * (x.max - x.min)) * k)
        put(any(x.colours), rnd() * W, rnd() * H, r, r)
      }
      return
    }
    case 'units': {
      const j = joint(x.joint)
      g.fillStyle = x.joints
      g.fillRect(0, 0, W, H)
      const [h, one] = [H / down, W / across / (x.bond === 'flemish' ? 1.5 : 1)]
      for (let r = 0; r < down; r++) {
        const { run, from } = course(x.bond, r)
        const n = Math.round(W / (one * run.reduce((a, b) => a + b, 0))) * run.length
        const cuts: number[] = [0]
        for (let i = 0; i < n; i++) cuts.push(cuts[i] + run[i % run.length] * one)
        // no two of a length, but the course is as long as it was, and no two courses start in line
        const out = () => (x.odd ? (rnd() - 0.5) * x.odd * one : 0)
        const at = cuts.map((c, i) => (i && i < n ? c + out() : c))
        const start = from * one + out()
        for (let i = 0; i < n; i++) {
          const [px, w] = [start + at[i], at[i + 1] - at[i] - j]
          put(x.turns ? x.tones[(i + r) % x.tones.length] : any(x.tones), px, r * h, w, h - j)
          const vary = x.vary ?? 0.4
          put(wash((rnd() - 0.5) * 0.36 * vary), px, r * h, w, h - j)
          // grit and pits, each of a size of its own, and as many to the square metre on a slab as on a brick. What is all alike has none to be seen: it is glazed, or painted
          for (let q = 0; q < Math.min(60, Math.round((800 * vary * w * h) / (k * k))); q++) {
            const [a, b] = [Math.min(w * 0.14, k * (0.003 + rnd() * 0.009)), Math.min(h * 0.16, k * (0.003 + rnd() * 0.004))]
            put(wash((rnd() > 0.5 ? 0.14 : -0.17) * Math.min(1, vary * 2)), px + rnd() * (w - a), r * h + rnd() * (h - j - b), a, b)
          }
          const edge = x.edge ?? 0.5
          if (edge) {
            const lip = Math.max(1, k * 0.0035)
            put(wash(0.3 * edge), px, r * h, w, lip)
            put(wash(-0.42 * edge), px, r * h + h - j - lip, w, lip)
          }
        }
      }
      return
    }
    case 'boards': {
      const n = x.up ? across : down
      const [h, along] = x.up ? [W / n, H] : [H / n, W]
      const box = (style: string, a: number, c: number, long: number, deep: number) => (x.up ? put(style, c, a, deep, long) : put(style, a, c, long, deep))
      const gap = joint(x.gap)
      const each = x.long ? Math.max(1, Math.round(tileOf(x)[x.up ? 1 : 0] / x.long)) : 1
      const L = along / each
      for (let i = 0; i < n; i++) {
        const from = x.long ? rnd() * L : 0
        for (let q = 0; q < each; q++) {
          box(any(x.tones), from + q * L, i * h, L, h)
          // no two boards of bare wood are alike. Those that are painted are as like as their paint
          box(wash((rnd() - 0.5) * 0.27 * (x.grain ?? 0)), from + q * L, i * h, L, h)
          if (x.grain) grain(x.up ? i * h : from + q * L, x.up ? from + q * L : i * h, x.up ? h : L, x.up ? L : h, x.grain, x.up)
          if (x.long) box(x.gaps, from + q * L, i * h, gap, h)
        }
        if (x.lap) {
          // each stands over the one under it, and throws a shadow on it
          const dark = Math.max(2, k * 0.006)
          const edge = Math.max(1, k * 0.004)
          box('rgba(20,12,6,.5)', 0, i * h, along, dark)
          box('rgba(20,12,6,.16)', 0, i * h + dark, along, Math.max(2, k * 0.01))
          box('rgba(255,240,216,.16)', 0, (i + 1) * h - edge, along, edge)
        } else if (gap) box(x.gaps, 0, i * h, along, gap)
      }
      return
    }
    case 'ribs': {
      const n = x.up ? across : down
      const e = (x.up ? W : H) / n
      const w = Math.min(e, Math.max(1.5, (x.wide * e) / x.every))
      const strip = (by: number, at: number, wide: number) => (x.up ? put(wash(by * x.deep), at, 0, wide, H) : put(wash(by * x.deep), 0, at, W, wide))
      for (let i = 0; i < n; i++) {
        const at = i * e
        if (x.form === 'roll') for (let q = 0; q < 12; q++) strip(0.42 * Math.sin(((q + 0.5) / 12) * Math.PI * 2), at + (q * e) / 12, e / 12 + 0.6)
        else if (x.form === 'seam') {
          strip(0.4, at, w * 0.5)
          strip(-0.7, at + w * 0.5, w * 0.5)
          strip(-0.16, at + w, w)
        } else {
          strip(-0.6, at, w * 0.22)
          strip(0.22, at + w * 0.22, w * 0.56)
          strip(0.5, at + w * 0.78, w * 0.22)
        }
      }
      return
    }
    case 'zigzag': {
      const n = Math.max(2, Math.round(x.long / x.w))
      const c = W / across
      const j = joint(x.joint)
      g.fillStyle = x.joints
      g.fillRect(0, 0, W, H)
      for (let y = 0; y < down; y++)
        for (let i = 0; i < across; i++) {
          const d = (((i - y) % (2 * n)) + 2 * n) % (2 * n)
          // each is put down once, from the end it starts at: along in the first half of a turn, and upright in the other
          if (d !== 0 && d !== 2 * n - 1) continue
          const [w, h] = d ? [c - j, n * c - j] : [n * c - j, c - j]
          put(any(x.tones), i * c, y * c, w, h)
          put(wash((rnd() - 0.5) * 0.2), i * c, y * c, w, h)
          if (x.grain) grain(i * c, y * c, w, h, x.grain, d !== 0)
          else put(wash(0.12), i * c, y * c, w, Math.max(1, k * 0.003))
        }
      return
    }
    case 'clouds': {
      // soft blots of the other colour, big ones and then smaller: the same strength each, so that where they lap it is deeper
      const to = parts(x.to).join()
      for (const [size, n, by] of [[1, 26, 0.05], [0.5, 60, 0.045], [0.22, 160, 0.04]] as const) {
        const count = Math.min(260, Math.round((n * (W * H)) / (k * k) / (x.size * x.size) / 5.76) + 6)
        for (let i = 0; i < count; i++) {
          const [px, py, d] = [rnd() * W, rnd() * H, x.size * k * size * (0.6 + rnd() * 0.8)]
          // a blot is a pile of squares, each smaller than the last and turned to a cross: there is no hard edge to it
          for (let q = 0; q < 5; q++) {
            const [a, c] = [d * (1 - q * 0.17), d * (0.62 - q * 0.1)]
            g.fillStyle = `rgba(${to},${(by * x.deep).toFixed(3)})`
            round(px - a / 2, py - c / 2, a, c)
            round(px - c / 2, py - a / 2, c, a)
          }
        }
      }
      if (!x.veins) return
      const vein = parts(x.veins).join()
      for (let i = 0; i < 7; i++) {
        let [px, py] = [rnd() * W, rnd() * H]
        let way = rnd() * Math.PI * 2
        const deep = 0.15 + rnd() * 0.35
        for (let q = 0; q < 220; q++) {
          way += (rnd() - 0.5) * 0.5
          px = (px + Math.cos(way) * 3 + W) % W
          py = (py + Math.sin(way) * 3 + H) % H
          g.fillStyle = `rgba(${vein},${(deep * (0.5 + rnd() * 0.5)).toFixed(3)})`
          round(px, py, 2 + rnd() * 1.6, 2 + rnd() * 1.6)
        }
      }
    }
  }
}

// ───────────────────────── In plain dots ─────────────────────────

/** Dots with nothing of the browser about them: squares of colour go down on them with soft edges, where they fall between two. */
export class Dots implements Pen {
  fillStyle: string | CanvasGradient | CanvasPattern = '#000000'
  /** Three numbers to a dot, each from 0 to 255. */
  readonly px: Float32Array
  /** How many squares have been put down. */
  n = 0
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.px = new Float32Array(w * h * 3)
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.n++
    const f = String(this.fillStyle)
    const [r, g, b, a] = f[0] === '#' ? [...parts(f), 1] : f.slice(5, -1).split(',').map(Number)
    const [x1, y1] = [Math.min(this.w, x + w), Math.min(this.h, y + h)]
    for (let j = Math.max(0, Math.floor(y)); j < y1; j++) {
      const down = Math.min(y1, j + 1) - Math.max(y, j)
      for (let i = Math.max(0, Math.floor(x)); i < x1; i++) this.mix(j * this.w + i, r, g, b, a * down * (Math.min(x1, i + 1) - Math.max(x, i)))
    }
  }
  /** One dot, so much of the way to a colour. */
  mix(at: number, r: number, g: number, b: number, k: number) {
    if (!(k > 0)) return
    const o = at * 3
    this.px[o] += (r - this.px[o]) * k
    this.px[o + 1] += (g - this.px[o + 1]) * k
    this.px[o + 2] += (b - this.px[o + 2]) * k
  }
  /** As a picture is kept, four numbers to a dot. */
  data(): Uint8ClampedArray<ArrayBuffer> {
    const out = new Uint8ClampedArray(this.w * this.h * 4)
    for (let i = 0; i < this.w * this.h; i++) {
      for (let c = 0; c < 3; c++) out[i * 4 + c] = this.px[i * 3 + c]
      out[i * 4 + 3] = 255
    }
    return out
  }
}

/** A number from 0 to 1 that is always the same for the same place. */
const chance = (x: number, y: number, seed: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483629)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const wrap = (n: number, m: number) => ((n % m) + m) % m
const ease = (t: number) => t * t * (3 - 2 * t)
/** From nothing to all of it, and no further either way. */
const upTo = (t: number) => ease(Math.min(1, Math.max(0, t)))
/** How much of a tile is drawn: all of it, or as much as is seen through a small window. */
interface View {
  /** How many dots there are to the whole tile, across it and down it. */
  pw: number
  ph: number
  /** Which of those is the first, and how many are drawn from there on. Past the edge of the tile they come round again. */
  x: number
  y: number
  w: number
  h: number
  /** How far across the tile the middle of each dot of a line is, and how far down it that of each line is, from 0 to 1. */
  over: Float64Array
  down: Float64Array
  all: boolean
}
function viewOf(pw: number, ph: number, x = 0, y = 0, w = pw, h = ph): View {
  const along = (first: number, n: number, of: number) => Float64Array.from({ length: n }, (_, i) => (wrap(first + i, of) + 0.5) / of)
  return { pw, ph, x, y, w, h, over: along(x, w, pw), down: along(y, h, ph), all: w === pw && h === ph }
}

/** Smooth hills and hollows, `nx` by `ny` of them to the tile, that meet at its edges: how high each dot is, from 0 to 1, or that much of `by` on top of what is there already. */
function hills(v: View, nx: number, ny: number, seed: number, by = 1, out = new Float32Array(v.w * v.h)): typeof out {
  const { w, h } = v
  // all of a line of dots lies between the same two lines of heights: they are put together once for the line, and not again for every dot of it.
  // And where a dot lies between two heights of that is the same in every line
  const left = new Int32Array(w)
  const part = new Float64Array(w)
  for (let i = 0; i < w; i++) {
    const u = v.over[i] * nx
    left[i] = Math.floor(u)
    part[i] = ease(u - left[i])
  }
  // of a small part of a tile no more heights are wanted than there are in it
  const past = v.all || left[w - 1] < left[0] ? nx : Math.min(nx, left[w - 1] + 2)
  const line = new Float64Array(nx + 1)
  for (let j = 0, n = 0; j < h; j++) {
    const down = v.down[j] * ny
    const top = Math.floor(down)
    const b = ease(down - top)
    for (let p = 0; p < past; p++) line[p] = by * (chance(p, top, seed) * (1 - b) + chance(p, (top + 1) % ny, seed) * b)
    line[nx] = line[0]
    for (let i = 0; i < w; i++, n++) {
      const p = left[i]
      out[n] += line[p] + (line[p + 1] - line[p]) * part[i]
    }
  }
  return out
}
/** The same with smaller ones on them, and smaller again. */
function rough(v: View, nx: number, ny: number, seed: number): Float32Array {
  const out = hills(v, nx, ny, seed, 0.55)
  hills(v, nx * 2, ny * 2, seed + 7, 0.29, out)
  return hills(v, nx * 4, ny * 4, seed + 13, 0.16, out)
}
/** The same again, at any place that is asked for: 16 of them along and 512 across, which come round again past that. For the grain of boards, each of which starts from somewhere else. */
function tree(seed: number, all: boolean): (x: number, y: number) => number {
  const size = (k: number, s: number) => {
    const [nx, ny] = [16 * k, 512 * k]
    const at = new Float32Array(nx * ny)
    if (all) for (let j = 0, n = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) at[n] = chance(i, j, s)
    /** Of a few dots only, the heights are worked out when a board comes to them: most of a tree is in none. */
    const grow = (n: number) => (at[n] ||= chance(n & (nx - 1), Math.floor(n / nx), s))
    return (x: number, y: number) => {
      const i = Math.floor(x * k)
      const j = Math.floor(y * k)
      const a = ease(x * k - i)
      const b = ease(y * k - j)
      // both are powers of two, and so this brings a place round again from either side
      const left = i & (nx - 1)
      const right = (i + 1) & (nx - 1)
      const top = (j & (ny - 1)) * nx
      const under = ((j + 1) & (ny - 1)) * nx
      if (!all) {
        grow(top + left)
        grow(top + right)
        grow(under + left)
        grow(under + right)
      }
      const over = at[top + left] + (at[top + right] - at[top + left]) * a
      return over + (at[under + left] + (at[under + right] - at[under + left]) * a - over) * b
    }
  }
  const [big, mid, small] = [size(1, seed), size(2, seed + 7), size(4, seed + 13)]
  return (x, y) => big(x, y) * 0.55 + mid(x, y) * 0.29 + small(x, y) * 0.16
}
/** How many of a size there are to a length, one at least: sizes are eased until a whole number of them fit, so that the tile meets itself. */
const whole = (length: number, one: number, by = 1) => Math.max(1, Math.round(length / one / by)) * by
/** How much of a dot at `at`, which goes `half` of its size each way, is between `from` and `to`. What is thinner than a dot is that much fainter: or it would be there in one place, and gone in the next. */
const cover = (at: number, half: number, from: number, to: number) => Math.max(0, Math.min(at + half, to) - Math.max(at - half, from)) / (half * 2)

/** Which of the units each dot is in, how far across it and down it, whether it is one that stands on its end, and how much of the dot is not joint. */
interface Units {
  no: Int32Array
  over: Float32Array
  down: Float32Array
  tall: Uint8Array
  own: Float32Array
}

/** How many of the units of a layer there are to the tile, across it and down it: of those that turn, how many squares of the size of their short side. */
function setOut(x: Extract<Layer, { l: 'units' }>, W: number, H: number): [cols: number, rows: number] {
  const turns = x.bond === 'herringbone' || x.bond === 'basket' ? 2 * longer(x) : 0
  return [turns ? whole(W, x.h, turns) : whole(W, x.w), whole(H, x.h, turns || (x.bond === 'half' ? 2 : x.bond === 'third' ? 3 : 1))]
}
/** How many times as long as it is wide one is, for those that turn. */
const longer = (x: Extract<Layer, { l: 'units' }>) => Math.max(2, Math.round(x.w / x.h))

/** What is made of layers, worked out dot by dot: a tile of it, or as much of one as `v` says. */
function drawLayers(d: Dots, x: Extract<Look, { kind: 'layers' }>, base: string, seed: number, v = viewOf(d.w, d.h)) {
  const { px } = d
  const { pw, ph, w, h } = v
  const [W, H] = x.tile
  const under = parts(base)
  for (let o = 0; o < px.length; o++) px[o] = under[o % 3]
  /** For what is laid over the units, and not over the joints. */
  let units: Units | undefined
  x.layers.forEach((l, li) => {
    const s = (seed % 65521) * 31 + li * 101
    if (l.l === 'units') units = layUnits(d, v, l, W, H, s)
    else if (l.l === 'speckle') {
      const tones = l.tones.map(parts)
      // as far as the biggest of them goes from its middle, and a dot more
      const most = Math.max(0.75, (l.size[1] / W) * pw * 0.66) * 1.2 + 2
      for (let q = 0; q < l.n; q++) {
        const [cx, cy] = [chance(q, 6, s) * pw, chance(q, 7, s) * ph]
        if (!v.all && (wrap(cx - v.x + most, pw) > w + most * 2 || wrap(cy - v.y + most, ph) > h + most * 2)) continue
        const [r, g, b] = tones[Math.floor(chance(q, 4, s) * tones.length)]
        const size = l.size[0] + chance(q, 5, s) * (l.size[1] - l.size[0])
        // no two chips of stone are of a shape: each is longer than it is wide by so much, lies its own way, and is a round one or one with corners
        const long = 1 + chance(q, 8, s) * 0.7
        const way = chance(q, 9, s) * Math.PI
        const square = chance(q, 10, s) > 0.5
        const far = Math.max(0.75, (size / W) * pw * 0.5 * Math.sqrt(long))
        const near = far / long
        const [c, e] = [Math.cos(way), Math.sin(way)]
        const reach = far * (square ? 1.2 : 1) + 0.5
        const [first, last] = [Math.floor(cx - reach), cx + reach]
        const start = wrap(first - v.x, pw)
        for (let j = Math.floor(cy - reach); j <= cy + reach; j++) {
          const row = wrap(j - v.y, ph)
          if (row >= h) continue
          const y = j + 0.5 - cy
          for (let i = first, at = start; i <= last; i++, at = at === pw - 1 ? 0 : at + 1) {
            if (at >= w) continue
            const x = i + 0.5 - cx
            const a = ((x * c + y * e) / far) ** 2
            const o = ((y * c - x * e) / near) ** 2
            // from the middle to the edge of it, which is soft
            const out = Math.sqrt(square ? Math.sqrt(a * a + o * o) : a + o)
            const much = (1 - out) * near + 0.5
            if (much > 0) d.mix(row * w + at, r, g, b, l.alpha * Math.min(1, much))
          }
        }
      }
    } else {
      const [r, g, b] = parts(l.tone)
      const much = laid(l, v, W, H, s, units)
      for (let n = 0; n < much.length; n++) d.mix(n, r, g, b, l.alpha * much[n] * (units ? units.own[n] : 1))
    }
  })
}

/** How much of a layer there is on each of the dots, from 0 to 1. All of them are worked out in one go: to ask for each by itself takes twice as long. */
function laid(l: Exclude<Layer, { l: 'units' | 'speckle' }>, v: View, W: number, H: number, s: number, units?: Units): Float32Array {
  const { w, h } = v
  const all = w * h
  switch (l.l) {
    case 'grain': {
      const shown = (t: number) => upTo((t - 0.32) * 2.4)
      if (units) {
        // each board is cut from another part of the tree, well away from where the one beside it came from, or the grain of the two would be one
        // pattern. The grain goes the long way of the board, lying or standing, and up in shingles, which are split, however wide they are
        const at = tree(s, v.all)
        const { no, over, down, tall } = units
        const much = new Float32Array(all)
        for (let n = 0; n < all; n++) {
          const up = l.up || tall[n]
          much[n] = shown(at((up ? down[n] : over[n]) * 1.2 + no[n] * 5.37, (up ? over[n] : down[n]) / l.fine + no[n] * 61.8034))
        }
        return much
      }
      const [along, across] = [Math.max(1, Math.round((l.up ? H : W) * 1.2)), Math.max(2, Math.round((l.up ? W : H) / l.fine))]
      const much = l.up ? rough(v, across, along, s) : rough(v, along, across, s)
      for (let n = 0; n < all; n++) much[n] = shown(much[n])
      return much
    }
    case 'cloud': {
      const much = rough(v, whole(W, l.size), whole(H, l.size), s)
      for (let n = 0; n < all; n++) much[n] = upTo((much[n] - 0.3) * 2.2)
      return much
    }
    case 'veins': {
      // lines that lean one way or the other, so far from the next, and are shaken out of true. A whole number of them cross each side, or they would stop at the edge of the tile
      const [nx, ny] = [whole(W, l.size), whole(H, l.size)]
      const lean = Math.max(1, Math.round(ny * 0.6)) * (s % 2 ? 1 : -1)
      // how fast one follows another across the tile and down it
      const [over, under] = [nx / W, lean / H]
      const steep = Math.sqrt(over * over + under * under)
      const [shake, some] = [rough(v, nx, ny, s), hills(v, nx * 2, ny * 2, s + 3)]
      const [across, down] = [(0.65 * v.pw) / W, (0.65 * v.ph) / H]
      const much = new Float32Array(all)
      for (let j = 0, n = 0; j < h; j++)
        for (let i = 0; i < w; i++, n++) {
          const at = v.over[i] * nx + v.down[j] * lean + shake[n] * 1.3
          const off = Math.abs(at - Math.round(at))
          if (off > steep * l.wide * 6) continue
          // and how fast just here, now that they are shaken. Where that is hardly at all, as on the top of a hill, the whole of the place would be in the vein and make a smudge of it
          // (a whole tile meets itself, and so what is past its edge is on the other side of it: past that of a part of one nothing is known)
          const a = over + (shake[i < w - 1 ? n + 1 : v.all ? n - i : n] - shake[i ? n - 1 : v.all ? n + w - 1 : n]) * across
          const b = under + (shake[n + w < all ? n + w : v.all ? i : n] - shake[n >= w ? n - w : v.all ? n + all - w : n]) * down
          const here = Math.max(Math.sqrt(a * a + b * b), steep * 0.2)
          // they come and go along their length, and are thicker where there is more of them
          const deep = upTo((some[n] - 0.2) * 1.8)
          much[n] = Math.max(0, 1 - off / (here * l.wide * (0.4 + 0.9 * deep))) * (0.1 + 0.9 * deep)
        }
      return much
    }
    case 'stripes': {
      const long = l.up ? W : H
      const each = long / whole(long, l.every)
      const half = long / (l.up ? v.pw : v.ph) / 2
      const line = Float32Array.from(l.up ? v.over : v.down, (far) => {
        const at = wrap(far * long, each)
        return Math.min(1, cover(at, half, 0, l.wide) + cover(at, half, each, each + l.wide))
      })
      const much = new Float32Array(all)
      for (let j = 0; j < h; j++) {
        if (l.up) much.set(line, j * w)
        else much.fill(line[j], j * w, (j + 1) * w)
      }
      return much
    }
    case 'weave': {
      const [nx, ny] = [whole(W, l.every, 2), whole(H, l.every, 2)]
      const much = new Float32Array(all)
      for (let j = 0, n = 0; j < h; j++)
        for (let i = 0; i < w; i++, n++) {
          const [a, b] = [v.over[i] * nx, v.down[j] * ny]
          const over = (Math.floor(a) + Math.floor(b)) % 2 === 0
          much[n] = (over ? 0.35 : 1) * (0.35 + 1.3 * Math.abs((over ? a % 1 : b % 1) - 0.5))
        }
      return much
    }
  }
}

/** Bricks, tiles, boards or blocks, dot by dot: what is laid over them later has to know which of them it is on. */
function layUnits(d: Dots, view: View, x: Extract<Layer, { l: 'units' }>, W: number, H: number, s: number): Units {
  const { w, h } = view
  const all = w * h
  const units: Units = { no: new Int32Array(all), over: new Float32Array(all), down: new Float32Array(all), tall: new Uint8Array(all), own: new Float32Array(all) }
  const joint = parts(x.joint)
  const tones = x.tones.map(parts)
  const angled = x.bond === 'herringbone' || x.bond === 'basket'
  const k = longer(x)
  const [cols, rows] = setOut(x, W, H)
  const [cw, ch] = [W / cols, H / rows]
  const [half, gap] = [W / view.pw / 2, x.gap / 2]
  // how much room there is round each, for its size, tells what it is. Bricks, tiles and boards lie close, and are square at the corners. What has
  // more room round it is not: a stud, a blister, a hole. Rough stones have a wide joint too, but no two of those are of a length
  const least = Math.min(x.w, x.h)
  const stones = x.bond === 'random' && cols > 1 && x.gap > least * 0.1
  const bend = Math.min(1, Math.max(0, (x.gap / least - (stones ? 0.1 : 0.15)) * 6))
  // on the other side of a joint is the next one. But round a corner there is only more of the joint, however far it is to where four of them meet
  const past = bend ? -Infinity : -gap
  // how wide the edge is that the light catches. A big tile has no wider a one than a brick has, and what is round has more of it
  const lip = Math.max(0.0015, Math.min(0.006, x.h * 0.035), bend * (least - x.gap) * 0.16)
  /** How far each cut between two of a row is out of its place, in parts of a length: nothing, unless they come in any length. One that has a row to itself is as long as it is said to be. */
  const out = new Float32Array(rows * cols)
  if (x.bond === 'random' && cols > 1) for (let i = 0; i < out.length; i++) out[i] = (chance(i, 5, s) - 0.5) * 0.6
  /** The same for the rows of stones, and how far every dot of them is out of true: there is nothing straight about them. */
  const high = new Float32Array(rows)
  if (stones && rows > 1) for (let i = 0; i < rows; i++) high[i] = (chance(i, 6, s) - 0.5) * 0.5
  const [nx, ny] = [whole(W, least * 0.7), whole(H, least * 0.7)]
  const [swayed, swayedDown] = stones ? [hills(view, nx, ny, s + 11), hills(view, nx, ny, s + 12)] : [high, high]
  const sway = x.gap * 0.9
  /** Boards that stand side by side as high as the tile have no end to be seen: they go on up, however high the wall is. */
  const endless = x.bond === 'stack' && rows === 1 && ch > cw * 8
  /** How much closer the ends of boards are than their sides: they are pushed up to one another when they are laid. */
  const close = Math.max(cw, ch) > least * 6 && !stones ? gap * 0.6 : 0
  /** How far along itself each row begins. */
  const begins = Float64Array.from({ length: rows }, (_, r) => (x.bond === 'half' ? (r % 2) * 0.5 : x.bond === 'third' ? (r % 3) / 3 : x.bond === 'random' ? chance(r, 3, s) : 0))
  /** The one that the last dot was in, and its colour. The next dot is mostly in it too, and so its row and its place in that are looked for only where an edge of it has been passed. */
  let [id, cj, top, foot, from, to] = [-1, 0, 0, 0, 0, 0]
  let [red, green, blue] = joint
  let [a, b, la, lb] = [0, 0, cw, ch]
  for (let j = 0; j < h; j++) {
    const v = view.down[j] * H
    for (let i = 0; i < w; i++) {
      const n = j * w + i
      const u = view.over[i] * W
      const last = id
      if (angled) {
        cj = Math.floor(v / ch)
        const down = v - cj * ch
        const ci = Math.floor(u / cw)
        const fu = u - ci * cw
        const turn = wrap(ci - cj, 2 * k)
        const along = x.bond === 'herringbone' ? turn < k : (Math.floor(ci / k) + Math.floor(cj / k)) % 2 === 0
        const step = x.bond === 'herringbone' ? (along ? turn : 2 * k - 1 - turn) : along ? ci % k : cj % k
        // they are laid on squares, which may be a little higher than they are wide where the tile was eased to fit
        const one = along ? cw : ch
        a = step * one + (along ? fu : down)
        b = along ? down : fu
        la = k * one
        lb = along ? ch : cw
        id = along ? cj * 4096 + wrap(ci - step, cols) : (wrap(cj - step, rows) + 2048) * 4096 + ci
      } else {
        const at = (stones ? v + (swayedDown[n] - 0.5) * sway : v) / ch
        if (at < top || at >= foot) {
          let r = Math.floor(at)
          if (at < r + high[wrap(r, rows)]) r--
          else if (at >= r + 1 + high[wrap(r + 1, rows)]) r++
          cj = wrap(r, rows)
          top = r + high[cj]
          foot = r + 1 + high[wrap(r + 1, rows)]
          to = from
        }
        const c = (stones ? u + (swayed[n] - 0.5) * sway : u) / cw + begins[cj]
        if (c < from || c >= to) {
          const row = cj * cols
          let q = Math.floor(c)
          if (c < q + out[row + wrap(q, cols)]) q--
          else if (c >= q + 1 + out[row + wrap(q + 1, cols)]) q++
          const no = wrap(q, cols)
          from = q + out[row + no]
          to = q + 1 + out[row + wrap(q + 1, cols)]
          id = cj * 4096 + no
        }
        a = (c - from) * cw
        b = (at - top) * ch
        la = (to - from) * cw
        lb = (foot - top) * ch
      }
      if (id !== last) {
        const tone = tones[Math.floor(chance(id, 1, s) * tones.length)]
        const odd = 1 + (chance(id, 2, s) - 0.5) * 2 * (x.vary ?? 0.08)
        // there is nothing whiter than white
        red = Math.min(255, tone[0] * odd)
        green = Math.min(255, tone[1] * odd)
        blue = Math.min(255, tone[2] * odd)
      }
      units.no[n] = id
      units.over[n] = a
      units.down[n] = b
      units.tall[n] = lb > la ? 1 : 0
      if (endless) {
        // the grain goes up to the middle of the tile and back again, and so it is the same at the top of one as at the foot of the next
        units.down[n] = Math.abs(b - lb / 2)
        b = lb / 2
      }
      const side = Math.min(a, la - a) + (la > lb ? close : 0)
      const end = Math.min(b, lb - b) + (lb > la ? close : 0)
      let near = Math.min(side, end)
      if (bend) {
        // round the corner it is as far to the edge as to the nearest of the circle
        const r = (bend * (Math.min(la, lb) - x.gap)) / 2
        const [p, q] = [r + gap - side, r + gap - end]
        if (p > 0 && q > 0) near = gap + r - Math.sqrt(p * p + q * q)
      }
      const rim = near - half < gap + lip
      const own = rim ? 1 - cover(near, half, past, gap) : 1
      units.own[n] = own
      d.mix(n, red, green, blue, 1)
      if (!rim) continue
      // the light catches two of its edges, and the other two are in the dark. A dot that is on the very corner goes with the light
      const lit = Math.min(b, la - a) < Math.min(a, lb - b) + 1e-6
      const by = lit ? 255 : 0
      d.mix(n, by, by, by, cover(near, half, gap, gap + lip) * (x.edge ?? 0) * (lit ? 0.35 : 0.3))
      d.mix(n, joint[0], joint[1], joint[2], 1 - own)
    }
  }
  return units
}

/** A tile of any finish in plain dots, `most` of them along its longer side: for a test, out of sight, and where the AI is to see what it has made. */
export function surfaceDots(s: Surface, most?: number): Dots {
  const [w, h, k] = dotsOf(s, most)
  const d = new Dots(w, h)
  if (s.look.kind !== 'layers') drawSurface(d, w, h, k, s)
  else {
    // asked for at less than half of its size, it is drawn as it is and then seen from further off. What is finer than a dot would be at its
    // full strength in the few that it happened to fall on: a vein would be a row of specks, and straw a leopard's skin
    const [W, H] = dotsOf(s)
    const near = w < W / 2 || h < H / 2 ? new Dots(W, H) : d
    drawLayers(near, s.look, s.base, seedOf(s.id))
    if (near !== d) further(near, d)
  }
  return d
}

/** How much of a finish there has to be in a small picture for it to be known, metres from side to side: a few of what it is made of, whatever size that is. */
export function sampleWidth(look: Look): number {
  const few = (w: number, h: number) => Math.max(0.17, Math.min(2.4, Math.sqrt(w * h) * 3.3))
  switch (look.kind) {
    case 'plain':
      return 1
    case 'grains':
      return Math.max(0.12, Math.min(1.2, look.max * 34))
    case 'units':
      return few(look.w, look.h)
    case 'boards':
      return Math.min(tileOf(look)[0] * 2, look.w * (look.up ? 5 : 6.5))
    case 'ribs':
      return look.every * (look.up ? 4.4 : 6)
    case 'zigzag':
      return Math.max(0.3, look.long * 2.4)
    case 'clouds':
      return 1.6
    case 'picture':
      return look.w
    case 'layers': {
      // one of the layers is what it is known by: what it is laid of, its stripes, or how it is woven. If it has none of those, it is by how fine it is
      const [w, h] = look.tile
      let [flecks, marks] = [0, 0.9]
      for (const x of look.layers) {
        if (x.l === 'units') return x.bond === 'herringbone' || x.bond === 'basket' ? Math.max(0.3, Math.max(x.w, x.h) * 2.4) : few(x.w, x.h)
        // one that is as wide as it is from it to the next is no stripe but a coat of colour, and one thin line to a sheet is only where two sheets meet
        if (x.l === 'stripes' && x.wide < x.every && (x.wide > x.every * 0.01 || look.layers.length < 3)) return x.every > 0.03 ? Math.min(w * 2, Math.max(0.5, x.every * 5)) : x.every * 14
        if (x.l === 'weave') return Math.max(0.15, x.every * 14)
        if (x.l === 'veins') marks = Math.min(marks, x.size * 8)
        if (x.l === 'cloud') marks = Math.min(marks, x.size * 60)
        if (x.l === 'grain') marks = Math.min(marks, x.fine * 80)
        // (flecks count where they cover a good part of it)
        if (x.l === 'speckle' && x.n * x.size[1] ** 2 > w * h * 0.1) flecks = Math.max(flecks, x.size[1] * 34)
      }
      return Math.min(w, Math.max(0.17, Math.min(0.9, flecks || marks)))
    }
  }
}

/** A small picture of a finish, `w` by `h` dots, as one is in a book of samples: for picking one by. */
export const surfaceSample = (s: Surface, w: number, h: number): Dots => surfacePart(s, sampleWidth(s.look), w, h)

/**
 * A finish as it is seen through a small window of `w` by `h` dots: `across` metres of it from side to side, and from the foot of a tile up, which is where a wall is laid from.
 * Of what is made of layers no more is drawn than is in the window. That is mostly a small part of a tile, and so there can be a lot of them in a list.
 */
export function surfacePart(s: Surface, across: number, w: number, h: number): Dots {
  const to = new Dots(w, h)
  const [W, H] = s.look.kind === 'plain' ? [1, 1] : tileOf(s.look)
  if (s.look.kind !== 'layers') {
    const all = surfaceDots(s, Math.max(24, Math.min(420, Math.round((w / across) * Math.max(W, H)))))
    further(all, to, (across / W) * all.w, ((across * h) / w / H) * all.h, true)
    return to
  }
  // no coarser than it is on a wall, and as fine as the window is where that is finer still. But three dots to each one that is seen are enough:
  // of what shows a whole tile and more there would be nine, and a list of those cannot be gone up and down in on a phone
  const k = Math.min(Math.max(dotsOf(s)[0] / W, w / across), (3 * w) / across)
  const [pw, ph] = [Math.round(W * k), Math.round(H * k)]
  const [wide, high] = [Math.max(w, Math.round(across * k)), Math.max(h, Math.round((across * k * h) / w))]
  const v = viewOf(pw, ph, 0, wrap(ph - high, ph), Math.min(pw, wide), Math.min(ph, high))
  const from = new Dots(v.w, v.h)
  drawLayers(from, s.look, s.base, seedOf(s.id), v)
  further(from, to, wide, high)
  return to
}

/**
 * What `from` comes to from further off: `wide` by `high` dots of it, round again past its edges, are put into all of those of `to`. `foot`: from the last line of it up.
 * It is light that is added up, and how light a dot is goes near enough by the square of its number.
 */
function further(from: Dots, to: Dots, wide = from.w, high = from.h, foot?: true) {
  const { w, h } = to
  const [slim, low] = [squeezed(wide, w), squeezed(high, h)]
  const start = foot ? wrap(-high, from.h) : 0
  // across first, and then down: a line of `from` is wanted once for each that it goes into, which is mostly the one
  const row = new Float32Array(w * 3)
  let had = -1
  to.px.fill(0)
  for (let i = 0; i < low.length; i += 3) {
    const y = Math.floor(wrap(start + low[i], from.h))
    if (y !== had) {
      had = y
      row.fill(0)
      for (let q = 0; q < slim.length; q += 3) {
        const [a, b, by] = [(y * from.w + (slim[q] % from.w)) * 3, slim[q + 1] * 3, slim[q + 2]]
        for (let c = 0; c < 3; c++) row[b + c] += from.px[a + c] ** 2 * by
      }
    }
    const b = low[i + 1] * w * 3
    for (let q = 0; q < row.length; q++) to.px[b + q] += row[q] * low[i + 2]
  }
  for (let q = 0; q < to.px.length; q++) to.px[q] = Math.sqrt(to.px[q])
}
/** Which of `n` dots go into which of `m` when they are squeezed into those, and how much of each: three numbers at a time. */
function squeezed(n: number, m: number): number[] {
  const out: number[] = []
  for (let i = 0; i < m; i++) for (let j = Math.floor((i * n) / m); j < ((i + 1) * n) / m - 1e-6; j++) out.push(j, i, ((Math.min(j + 1, ((i + 1) * n) / m) - Math.max(j, (i * n) / m)) * m) / n)
  return out
}

/** A tile of any finish on a canvas of its own. `pic`: the picture that it is of, once that has been read. */
export function surfaceCanvas(s: Surface, most?: number, pic?: CanvasImageSource): HTMLCanvasElement {
  const [w, h, k] = dotsOf(s, most)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  if (s.look.kind === 'layers') g.putImageData(new ImageData(surfaceDots(s, most).data(), w, h), 0, 0)
  else drawSurface(g, w, h, k, s)
  if (pic && s.look.kind === 'picture') g.drawImage(pic, 0, 0, w, h)
  return c
}
