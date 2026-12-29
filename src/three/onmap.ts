// What the small map takes in while walking round, and how it gets from taking in one thing to taking in another.

import { useLayoutEffect, useRef, useState } from 'react'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
interface Edges {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** How much further each side has to go for whoever is walking to be well on the map: left, top, right and bottom. A few metres at a time, not at every step, and nothing at all until they are out of doors and at the edge of it. */
export function beyond(e: Edges, at?: { x: number; z: number } | null): [number, number, number, number] {
  const past = (d: number) => (d > -1 ? (Math.floor((d + 2) / 4) + 1) * 4 : 0)
  return at ? [past(e.minX - at.x), past(e.minY - at.z), past(at.x - e.maxX), past(at.z - e.maxY)] : [0, 0, 0, 0]
}

/** The place, let out on whichever sides somebody is past. */
export const letOut = (e: Edges, [l, t, r, b]: readonly number[]): Box => ({ x: e.minX - l, y: e.minY - t, w: e.maxX - e.minX + l + r, h: e.maxY - e.minY + t + b })

/** Part of the way from one box to another: slowly at first, and slowly at the end. */
export function between(a: Box, b: Box, k: number): Box {
  const e = k * k * (3 - 2 * k)
  const mix = (p: number, q: number) => p + (q - p) * e
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), w: mix(a.w, b.w), h: mix(a.h, b.h) }
}

/** The same box, but got to over a third of a second and not all at once. Where `at` is another, as when the map is made big, it is there straight away. */
export function useGlide(to: Box, at: unknown): Box {
  const [now, setNow] = useState(to)
  const last = useRef({ box: to, at })
  useLayoutEffect(() => {
    const was = last.current
    const a = was.box
    if (a.x === to.x && a.y === to.y && a.w === to.w && a.h === to.h) {
      was.at = at
      return
    }
    if (was.at !== at || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      last.current = { box: to, at }
      setNow(to)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 360)
      was.box = k < 1 ? between(a, to, k) : to
      setNow(was.box)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to, at])
  return now
}
