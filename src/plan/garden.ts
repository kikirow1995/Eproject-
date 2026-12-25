// What the plan says about a garden, on the screen and on paper alike: how high each piece of it is, which way a slope
// climbs, the steps in a flight, and where the names go.

import { bbox } from '../geom/geom'
import { isLine, slopes, stepsIn } from '../model/ground'
import type { Ground, ID, Vec2 } from '../model/types'
import { around, placeName, type Blot, type Lettering, type NameAt } from './names'

const quarter = (g: Ground) => (((g.dir ?? 0) % 4) + 4) % 4

/** +300 mm, −150 mm, 1.2 m */
export function levelTag(m: number): string {
  const mm = Math.round(m * 1000)
  const a = Math.abs(mm)
  const s = a >= 1000 ? `${(a / 1000).toFixed(2).replace(/\.?0+$/, '')} m` : `${a} mm`
  return mm === 0 ? '±0' : `${mm > 0 ? '+' : '−'}${s}`
}
/** How high it is, or how high at either end of a slope. Nothing for what is level with the ground. */
export const heightOf = (g: Ground): string | undefined => (slopes(g) ? `${levelTag(g.level)} → ${levelTag(g.to!)}` : Math.abs(g.level) > 0.0005 ? levelTag(g.level) : undefined)

/** Whether there is room for words in it, or an arrow, for letters of this size. */
export const roomy = (g: Ground, size: number): boolean => {
  const b = bbox(g.pts)
  return b.maxX - b.minX > size * 6.3 && b.maxY - b.minY > size * 3.1
}

/** The lines across a flight of steps, one for each riser, from edge to edge of it. */
export function risers(g: Ground): [Vec2, Vec2][] {
  const b = bbox(g.pts)
  const n = stepsIn(g)
  // climbing across the drawing, they run up and down it
  const across = quarter(g) % 2 === 1
  const [u, w] = across ? (['x', 'y'] as const) : (['y', 'x'] as const)
  const [from, to] = across ? [b.minX, b.maxX] : [b.minY, b.maxY]
  const out: [Vec2, Vec2][] = []
  for (let i = 1; i < n; i++) {
    const c = from + ((to - from) * i) / n
    const cut = g.pts
      .flatMap((q, j) => {
        const r = g.pts[(j + 1) % g.pts.length]
        return q[u] < c !== r[u] < c ? [q[w] + ((c - q[u]) * (r[w] - q[w])) / (r[u] - q[u])] : []
      })
      .sort((x, y) => x - y)
    for (let j = 0; j + 1 < cut.length; j += 2) out.push(across ? [{ x: c, y: cut[j] }, { x: c, y: cut[j + 1] }] : [{ x: cut[j], y: c }, { x: cut[j + 1], y: c }])
  }
  return out
}

/** The arrow across a sloping surface, from its tail to its point: it points up the slope whichever end is the higher. `size`: that of the letters. */
export function climbOf(g: Ground, size: number): { a: Vec2; e: Vec2; head: Vec2[] } {
  const b = bbox(g.pts)
  const d = quarter(g)
  const up = (g.to ?? g.level) >= g.level ? 1 : -1
  const way = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }][d]
  const [x, y] = [way.x * up, way.y * up]
  const half = Math.min(Math.max(size * 2.4, (d % 2 ? b.maxX - b.minX : b.maxY - b.minY) * 0.3), size * 6.4) / 2
  const c = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
  const e = { x: c.x + x * half, y: c.y + y * half }
  const h = size * 0.64
  const side = (s: number) => ({ x: e.x - x * h - y * h * 0.6 * s, y: e.y - y * h + x * h * 0.6 * s })
  return { a: { x: c.x - x * half, y: c.y - y * half }, e, head: [side(1), e, side(-1)] }
}

/**
 * The names of the surfaces, each where it can be read: inside its own piece, clear of the buildings (`over`), of whatever
 * is laid on top of it and of `more`. One that there is no room for is left out.
 */
export function gardenNames(list: Ground[], over: Vec2[][], t: Lettering, more: Blot[] = []): Map<ID, NameAt> {
  const out = new Map<ID, NameAt>()
  const flat = list.filter((g) => !isLine(g) && g.pts.length > 2)
  const cover = (of: object, pts: Vec2[], cost: number): Blot => ({ of, pts, r: 0, closed: true, cost })
  const said: Blot[] = [...more, ...over.map((q) => cover(q, q, 20))]
  flat.forEach((g, i) => {
    if (!g.name.trim() || !roomy(g, t.size)) return
    const blots = [...said, ...flat.slice(i + 1).map((o) => cover(o, o.pts, 8))]
    if (slopes(g)) {
      const { a, e } = climbOf(g, t.size)
      // a flight can be seen for what it is: its name is left out sooner than written through its arrow and its steps
      blots.push({ of: g, pts: [a, e], r: t.size * 0.55, cost: g.kind === 'steps' ? 9 : 4 })
    }
    const at = placeName(g.pts, g.name, heightOf(g), [t], blots)
    if (!at || at.lines.some((x) => x.endsWith('…'))) return
    out.set(g.id, at)
    said.push(cover(at, around(at, Math.max(...at.lines.map((x) => t.wide(x, t.size)), t.wide(at.sub ?? '', t.sub)) / 2, t.size * 0.7 * (at.lines.length + (at.sub ? 1 : 0))), 12))
  })
  return out
}
