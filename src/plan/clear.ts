// Finding the part of the drawing that nothing lies over: the tools, the trays
// and the bars all float on top of it.

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** How near something can be to a corner before the corner is hard to see and to tap. */
const NEAR = 12
/** How far clear of it the corner is then moved. */
const CLEAR = 34

/**
 * Where a place on the drawing should be moved to so that it can be seen, or undefined if it can be already.
 * `over` is what lies over a drawing `w` wide and `h` high.
 */
export function clearPlace(at: { x: number; y: number }, w: number, h: number, over: Box[]): { x: number; y: number } | undefined {
  const under = (x: number, y: number, by: number) => over.find((r) => x > r.left - by && x < r.right + by && y > r.top - by && y < r.bottom + by)
  const inside = (x: number, y: number, by: number) => x >= by && y >= by && x <= w - by && y <= h - by
  if (inside(at.x, at.y, 2) && !under(at.x, at.y, NEAR)) return undefined
  const hold = (n: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, n)))
  const from = { x: hold(at.x, CLEAR, w - CLEAR), y: hold(at.y, CLEAR, h - CLEAR) }
  // out from under one thing it may be under another: the nearest place that is clear of them all
  const open = [from]
  const seen = new Set<string>()
  for (let i = 0; i < 60 && open.length; i++) {
    open.sort((p, q) => Math.hypot(p.x - from.x, p.y - from.y) - Math.hypot(q.x - from.x, q.y - from.y))
    const q = open.shift()!
    const r = under(q.x, q.y, CLEAR - 1)
    if (!r) return Math.abs(q.x - at.x) < 1 && Math.abs(q.y - at.y) < 1 ? undefined : q
    const key = `${Math.round(q.x)},${Math.round(q.y)}`
    if (seen.has(key)) continue
    seen.add(key)
    for (const n of [
      { x: q.x, y: r.bottom + CLEAR },
      { x: q.x, y: r.top - CLEAR },
      { x: r.right + CLEAR, y: q.y },
      { x: r.left - CLEAR, y: q.y },
    ])
      if (inside(n.x, n.y, CLEAR - 1)) open.push(n)
  }
  // there is no such place: it is left where it can at least be seen, if it was off the screen
  return inside(at.x, at.y, 2) ? undefined : from
}

/** What lies over a drawing, measured from its own top left corner. */
export function whatIsOver(drawing: Element, what = '.float'): Box[] {
  const host = drawing.closest('.workspace')
  if (!host) return []
  const box = drawing.getBoundingClientRect()
  return [...host.querySelectorAll(what)]
    .filter((el) => !el.parentElement?.closest('.float'))
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 2 && r.height > 2)
    .map((r) => ({ left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top }))
}

/** How far in from each edge of a drawing `w` wide and `h` high it has to be to be clear of what lies over it. */
export function roomLeft(w: number, h: number, over: Box[]): Box {
  const r = { left: 0, top: 0, right: 0, bottom: 0 }
  for (const o of over) {
    const wide = o.right - o.left
    const high = o.bottom - o.top
    // a row of buttons lies along the top or the bottom; a column of them, or a panel, stands at one side
    if (wide > 64 && wide / w > high / h) {
      if (o.top + o.bottom < h) r.top = Math.max(r.top, o.bottom)
      else r.bottom = Math.max(r.bottom, h - o.top)
    } else if (o.left + o.right < w) r.left = Math.max(r.left, o.right)
    else r.right = Math.max(r.right, w - o.left)
  }
  return r
}

/**
 * Where a message can come up over a drawing without lying on a button: `m` says where it would have been (its middle,
 * and its top), and undefined is that that will do. Otherwise it goes in what is left between the bars: just above the
 * ones along the bottom, just under the ones along the top, or as near to either as there is a clear place.
 * `see`: what is being looked at just now, that it is not to come up over either.
 */
export function messagePlace(m: { x: number; y: number; w: number; h: number }, w: number, h: number, over: Box[], see: Box[] = []): { x: number; y: number } | undefined {
  const off = 8
  const covers = (x: number, y: number) =>
    [...over, ...see].reduce((n, r) => n + Math.max(0, Math.min(x + m.w / 2, r.right) - Math.max(x - m.w / 2, r.left)) * Math.max(0, Math.min(y + m.h, r.bottom) - Math.max(y, r.top)), 0)
  if (!covers(m.x, m.y)) return undefined
  const r = roomLeft(w, h, over)
  const low = h - r.bottom - m.h - off
  const high = r.top + off
  const xs = [m.x, (r.left + w - r.right) / 2, ...over.flatMap((b) => [b.right + off + m.w / 2, b.left - off - m.w / 2])].filter((x) => x - m.w / 2 >= 4 && x + m.w / 2 <= w - 4)
  const ys = [m.y, low, high, ...over.flatMap((b) => [b.bottom + off, b.top - off - m.h])].filter((y) => y >= 4 && y + m.h <= h - 4)
  let best: { x: number; y: number } | undefined
  let least = Infinity
  for (const x of xs)
    for (const y of ys) {
      // over a button is worse than any distance
      const cost = covers(x, y) * 100 + Math.min(Math.abs(y - low), Math.abs(y - high) + 1) + Math.abs(x - m.x) / 2
      if (cost >= least) continue
      least = cost
      best = { x, y }
    }
  return best
}

/** Where a drawing is on the screen: what is in the middle, and how many pixels a metre is. */
export interface View {
  cx: number
  cy: number
  k: number
}

/** The view with what is `at` one place on the screen brought `to` another. */
export const shifted = (vw: View, at: { x: number; y: number }, to: { x: number; y: number }): View => ({ k: vw.k, cx: vw.cx - (to.x - at.x) / vw.k, cy: vw.cy - (to.y - at.y) / vw.k })

/** Takes a view to another in a few frames, for the eye to follow. Cancel the `frame` it is on and it stops where it has got to. */
export function glide(frame: { current: number }, from: View, to: View, each: (vw: View) => void, done?: () => void) {
  cancelAnimationFrame(frame.current)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    each(to)
    done?.()
    return
  }
  const began = performance.now()
  const step = (now: number) => {
    const t = Math.max(0, Math.min(1, (now - began) / 200))
    const f = 1 - (1 - t) ** 3
    if (t < 1) frame.current = requestAnimationFrame(step)
    each(t < 1 ? { k: from.k + (to.k - from.k) * f, cx: from.cx + (to.cx - from.cx) * f, cy: from.cy + (to.cy - from.cy) * f } : to)
    if (t >= 1) done?.()
  }
  frame.current = requestAnimationFrame(step)
}

/** A drawing that was moved to make room for the details of something: where it was, and where it was put. */
export interface MadeRoom {
  from: View
  to: View
}

/** Does something once the panels and bars have come to rest: one that makes room for another moves a frame after it. */
export function whenSettled(then: () => void): () => void {
  let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(then)))
  return () => cancelAnimationFrame(frame)
}
