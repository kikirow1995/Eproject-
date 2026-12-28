// A floor drawn by hand on squared paper, a finger at a time, to go with what is said to the AI. It is not the plan itself:
// it is a quick way to say how a place is laid out. It goes as a picture, and as where everything on it is, in metres.

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export type Sketched =
  | ({ t: 'room'; id: number; name: string } & Box)
  /** In a wall: across the middle of where it was put. `up`: the wall runs up and down the page. */
  | { t: 'door' | 'window'; id: number; x: number; y: number; w: number; up: boolean }
  | ({ t: 'stairs'; id: number; /** Which way they climb. */ to: Way } & Box)
  /** Anything else: a line drawn freely, and words put somewhere. */
  | { t: 'pen'; id: number; pts: number[] }
  | { t: 'words'; id: number; x: number; y: number; words: string }
export type Way = 'top' | 'bottom' | 'left' | 'right'
export interface Sketch {
  floor: string
  /** How much one square is, metres. */
  square: number
  /** They have said that the squares are to be gone by. */
  true?: boolean
  things: Sketched[]
}

export const newSketch = (floor = 'Ground floor'): Sketch => ({ floor, square: 0.5, things: [] })
const r1 = (n: number) => Math.round(n * 100) / 100
/** To the nearest line of the paper. */
export const snap = (n: number, to: number): number => r1(Math.round(n / to) * to)

export const rooms = (s: Sketch) => s.things.filter((x): x is Extract<Sketched, { t: 'room' }> => x.t === 'room')
export const nextId = (s: Sketch): number => s.things.reduce((n, x) => Math.max(n, x.id), 0) + 1

/** The wall nearest to a place, of all the rooms there are: where on it, and which way it runs. Nothing: none is near. */
export function wallNear(s: Sketch, x: number, y: number, near: number): { x: number; y: number; up: boolean } | undefined {
  let best: { x: number; y: number; up: boolean; d: number } | undefined
  const see = (at: { x: number; y: number; up: boolean }) => {
    const d = Math.hypot(at.x - x, at.y - y)
    if (d <= near && (!best || d < best.d - 1e-6)) best = { ...at, d }
  }
  for (const q of rooms(s)) {
    const cx = Math.min(q.x + q.w, Math.max(q.x, x))
    const cy = Math.min(q.y + q.h, Math.max(q.y, y))
    see({ x: q.x, y: cy, up: true })
    see({ x: q.x + q.w, y: cy, up: true })
    see({ x: cx, y: q.y, up: false })
    see({ x: cx, y: q.y + q.h, up: false })
  }
  return best && { x: r1(best.x), y: r1(best.y), up: best.up }
}

/** The rooms on either side of a place in a wall. */
export function eitherSide(s: Sketch, d: { x: number; y: number; up: boolean }): [string, string] {
  const at = (x: number, y: number) => {
    // of two that one lies inside the other, the small one is the one stood in
    const all = rooms(s).filter((q) => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h)
    return all.sort((a, b) => a.w * a.h - b.w * b.h)[0]?.name || (all.length ? 'a room with no name' : 'outside')
  }
  const by = 0.05
  return d.up ? [at(d.x - by, d.y), at(d.x + by, d.y)] : [at(d.x, d.y - by), at(d.x, d.y + by)]
}

/** Where the name of a room goes: the middle of it, or the clearest place there is where something is drawn across the middle. */
export function nameAt(s: Sketch, r: Box): { x: number; y: number } {
  const mid = { x: r.x + r.w / 2, y: r.y + r.h / 2 }
  const over = s.things.filter((t): t is Extract<Sketched, { t: 'stairs' | 'room' }> => (t.t === 'stairs' || (t.t === 'room' && t.w * t.h < r.w * r.h - 1e-6)) && t.x < r.x + r.w && t.x + t.w > r.x && t.y < r.y + r.h && t.y + t.h > r.y)
  if (!over.length) return mid
  const clear = (x: number, y: number) =>
    over.reduce((least, q) => Math.min(least, Math.hypot(Math.max(q.x - x, 0, x - q.x - q.w), Math.max(q.y - y, 0, y - q.y - q.h) * 1.6)), Math.min(x - r.x, r.x + r.w - x, (y - r.y) * 1.6, (r.y + r.h - y) * 1.6))
  let best = { ...mid, d: clear(mid.x, mid.y) }
  for (let i = 1; i < 12; i++)
    for (let j = 1; j < 12; j++) {
      const [x, y] = [r.x + (r.w * i) / 12, r.y + (r.h * j) / 12]
      const d = clear(x, y)
      if (d > best.d + 0.05) best = { x, y, d }
    }
  return { x: best.x, y: best.y }
}

/** All of it from its own top left corner, with nothing left empty round it. */
export function extent(s: Sketch): Box {
  const xs: number[] = []
  const ys: number[] = []
  for (const q of s.things) {
    if (q.t === 'room' || q.t === 'stairs') {
      xs.push(q.x, q.x + q.w)
      ys.push(q.y, q.y + q.h)
    } else if (q.t === 'pen') q.pts.forEach((n, i) => (i % 2 ? ys : xs).push(n))
    else if (q.t === 'words') {
      xs.push(q.x)
      ys.push(q.y)
    } else {
      xs.push(q.x - (q.up ? 0 : q.w / 2), q.x + (q.up ? 0 : q.w / 2))
      ys.push(q.y - (q.up ? q.w / 2 : 0), q.y + (q.up ? q.w / 2 : 0))
    }
  }
  if (!xs.length) return { x: 0, y: 0, w: 0, h: 0 }
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

const WALL: Record<Way, string> = { top: 'the top wall', bottom: 'the bottom wall', left: 'the left wall', right: 'the right wall' }
/** Which wall of a room something is in. */
function sideOf(q: Box, d: { x: number; y: number; up: boolean }): Way {
  if (d.up) return Math.abs(d.x - q.x) <= Math.abs(d.x - q.x - q.w) ? 'left' : 'right'
  return Math.abs(d.y - q.y) <= Math.abs(d.y - q.y - q.h) ? 'top' : 'bottom'
}

/** Where everything is, in words, in the same way as the AI gives a building to the app: from the top left corner, across and down, in metres. */
export function sketchWords(s: Sketch): string {
  const e = extent(s)
  const at = (x: number, y: number) => `[${r1(x - e.x)}, ${r1(y - e.y)}]`
  const box = (q: Box) => `[${r1(q.x - e.x)}, ${r1(q.y - e.y)}, ${r1(q.w)}, ${r1(q.h)}]`
  const out: string[] = [`${s.floor || 'One floor'}, in metres from its top left corner. ${s.true ? 'They say that the sizes are right, to the nearest square.' : 'The sizes are only a rough idea.'} The walls are drawn as lines with no thickness.`]
  const all = rooms(s)
  if (all.length) out.push('Rooms, as [across, down, width, depth]:', ...all.map((q) => `- ${q.name || '(no name)'} ${box(q)}`))
  const holes = s.things.filter((x): x is Extract<Sketched, { t: 'door' | 'window' }> => x.t === 'door' || x.t === 'window')
  const doors = holes.filter((x) => x.t === 'door')
  if (doors.length)
    out.push(
      'Doors:',
      ...doors.map((d) => {
        const [a, b] = eitherSide(s, d)
        return `- between ${a} and ${b} at ${at(d.x, d.y)}`
      }),
    )
  const windows = holes.filter((x) => x.t === 'window')
  if (windows.length)
    out.push(
      'Windows:',
      ...windows.map((d) => {
        const inside = eitherSide(s, d).find((x) => x !== 'outside')
        const q = all.find((x) => (x.name || 'a room with no name') === inside)
        return `- ${inside ?? 'a wall'}${q ? `, ${WALL[sideOf(q, d)]}` : ''}, middle at ${at(d.x, d.y)}, ${r1(d.w)} wide`
      }),
    )
  for (const q of s.things) {
    if (q.t === 'stairs') out.push(`Stairs ${box(q)}, going up towards the ${q.to}`)
    if (q.t === 'words' && q.words.trim()) out.push(`Written at ${at(q.x, q.y)}: ${q.words.trim()}`)
  }
  if (s.things.some((x) => x.t === 'pen')) out.push('There are lines drawn by hand as well: see the picture.')
  return out.join('\n')
}

/** What is under a finger, the smallest and the topmost first. `near`: how far off still counts, metres. */
export function hitAt(s: Sketch, x: number, y: number, near: number): Sketched | undefined {
  const inside = (q: Box) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h
  const words = s.things.filter((t) => t.t === 'words' && Math.abs(t.x - x) < Math.max(near, t.words.length * 0.09) && Math.abs(t.y - y) < near)
  if (words.length) return words.at(-1)
  const holes = s.things.filter((t) => (t.t === 'door' || t.t === 'window') && (t.up ? Math.abs(t.x - x) < near && Math.abs(t.y - y) < Math.max(near, t.w / 2) : Math.abs(t.y - y) < near && Math.abs(t.x - x) < Math.max(near, t.w / 2)))
  if (holes.length) return holes.at(-1)
  for (const t of [...s.things].reverse()) {
    if (t.t !== 'pen') continue
    for (let i = 0; i + 1 < t.pts.length; i += 2) {
      const [ax, ay, bx, by] = [t.pts[i], t.pts[i + 1], t.pts[i + 2] ?? t.pts[i], t.pts[i + 3] ?? t.pts[i + 1]]
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2
      const f = l2 ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2)) : 0
      if (Math.hypot(ax + f * (bx - ax) - x, ay + f * (by - ay) - y) < near) return t
    }
  }
  const boxes = s.things.filter((t): t is Extract<Sketched, { t: 'room' | 'stairs' }> => (t.t === 'room' || t.t === 'stairs') && inside(t))
  return boxes.sort((a, b) => (a.t === b.t ? a.w * a.h - b.w * b.h : a.t === 'stairs' ? -1 : 1))[0]
}
/** A quarter turn to the right. */
export const turned = (w: Way): Way => ({ top: 'right', right: 'bottom', bottom: 'left', left: 'top' })[w] as Way
