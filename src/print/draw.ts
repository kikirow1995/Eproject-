// Drawing on the page of a PDF in the units of the plan. The symbols are the very same ones the
// plan on the screen uses, walked over piece by piece and drawn as lines, so that they stay sharp
// however far the drawing is zoomed into or blown up.

import type { jsPDF } from 'jspdf'
import { isValidElement, type ReactNode } from 'react'
import type { Vec2 } from '../model/types'
import { INK, onPaper, type RGB } from './kit'

/** a c e / b d f, as in SVG. */
type Mat = [number, number, number, number, number, number]
const times = (m: Mat, n: Mat): Mat => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
export const shift = (x: number, y: number): Mat => [1, 0, 0, 1, x, y]
export const grow = (k: number): Mat => [k, 0, 0, k, 0, 0]
export const turn = (rad: number): Mat => [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0]
export const chain = (...all: Mat[]): Mat => all.reduce(times)
const at = (m: Mat, x: number, y: number): Vec2 => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] })

interface Pen {
  stroke?: RGB
  fill?: RGB
  /** Line width on the paper, mm. */
  width?: number
  dash?: number[]
  /** How solid the fill is. */
  solid?: number
}

type Seg = { t: 'M' | 'L'; p: Vec2 } | { t: 'C'; a: Vec2; b: Vec2; p: Vec2 } | { t: 'Z' }

export class Board2D {
  constructor(
    private doc: jsPDF,
    private font: string,
  ) {}

  private pen(p: Pen): 'S' | 'F' | 'FD' | null {
    if (p.stroke) {
      this.doc.setDrawColor(...p.stroke)
      this.doc.setLineWidth(p.width ?? 0.25)
      this.doc.setLineDashPattern(p.dash ?? [], 0)
    }
    if (p.fill) {
      // a tint is mixed with the white of the paper rather than made see-through: it prints the same everywhere
      const k = p.solid ?? 1
      this.doc.setFillColor(...(p.fill.map((c) => Math.round(255 - (255 - c) * k)) as RGB))
    }
    return p.fill && p.stroke ? 'FD' : p.fill ? 'F' : p.stroke ? 'S' : null
  }

  path(segs: Seg[], p: Pen) {
    const how = this.pen(p)
    if (!how || !segs.length) return
    const d = this.doc
    for (const s of segs) {
      if (s.t === 'M') d.moveTo(s.p.x, s.p.y)
      else if (s.t === 'L') d.lineTo(s.p.x, s.p.y)
      else if (s.t === 'C') d.curveTo(s.a.x, s.a.y, s.b.x, s.b.y, s.p.x, s.p.y)
      else d.close()
    }
    if (how === 'S') d.stroke()
    else if (how === 'F') d.fill()
    else d.fillStroke()
  }

  poly(pts: Vec2[], p: Pen, closed = true) {
    if (pts.length < 2) return
    this.path([...pts.map((q, i): Seg => ({ t: i ? 'L' : 'M', p: q })), ...(closed ? [{ t: 'Z' } as Seg] : [])], p)
  }

  text(s: string, x: number, y: number, o: { size: number; bold?: boolean; colour?: RGB; align?: 'left' | 'center' | 'right'; halo?: boolean; /** Written up the page, with its middle here. */ up?: boolean }) {
    const d = this.doc
    d.setFont(this.font, o.bold ? 'bold' : 'normal')
    d.setFontSize(o.size)
    if (o.up) {
      const w = d.getTextWidth(s)
      const h = o.size * 0.3528
      if (o.halo) {
        d.setFillColor(255, 255, 255)
        d.rect(x - h * 0.78, y - w / 2 - 0.3, h, w + 0.6, 'F')
      }
      d.setTextColor(...(o.colour ?? INK))
      d.text(s, x, y + w / 2, { angle: 90 })
      return
    }
    if (o.halo) {
      // the paper shows round the letters, so that a line behind them does not run through them
      const w = d.getTextWidth(s)
      const h = o.size * 0.3528
      const left = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x
      d.setFillColor(255, 255, 255)
      d.rect(left - 0.3, y - h * 0.78, w + 0.6, h, 'F')
    }
    d.setTextColor(...(o.colour ?? INK))
    d.text(s, x, y, { align: o.align ?? 'left' })
  }

  /** Draw one of the plan's own symbols. `k` is how many mm one unit of it is. */
  symbol(node: ReactNode, m: Mat, k: number, tint: RGB) {
    const colour = (c: unknown): RGB | undefined => {
      if (typeof c !== 'string' || c === 'none' || c === 'transparent') return undefined
      if (c.startsWith('var(--plan-bg')) return [255, 255, 255]
      if (c.startsWith('#')) return c.toLowerCase() === '#111' || c === '#000' ? INK : onPaper(c)
      return tint
    }
    const walk = (n: ReactNode, m: Mat, up: Record<string, unknown>) => {
      if (Array.isArray(n)) return n.forEach((x) => walk(x, m, up))
      if (!isValidElement(n)) return
      const q = { ...up, ...(n.props as Record<string, unknown>) }
      const own = n.props as Record<string, unknown>
      const mm = typeof own.transform === 'string' ? times(m, readTransform(own.transform)) : m
      const kids = own.children as ReactNode
      if (typeof n.type === 'function') return walk((n.type as (p: unknown) => ReactNode)(n.props), mm, up)
      const pen: Pen = {
        stroke: colour(q.stroke),
        // on the screen these widths are pixels; on paper a pixel is about an eighth of a millimetre
        width: Number(q.strokeWidth ?? 1) * 0.13,
        dash: typeof q.strokeDasharray === 'string' ? q.strokeDasharray.split(/[\s,]+/).map((x) => Number(x) * 0.2) : undefined,
        fill: q.fill === undefined ? undefined : colour(q.fill),
        solid: q.fillOpacity === undefined ? 1 : Number(q.fillOpacity),
      }
      const num = (x: unknown) => Number(x ?? 0)
      switch (n.type) {
        case 'g':
          return walk(kids, mm, {})
        case 'path':
          return this.path(readPath(String(own.d), mm), pen)
        case 'line':
          return this.path([{ t: 'M', p: at(mm, num(own.x1), num(own.y1)) }, { t: 'L', p: at(mm, num(own.x2), num(own.y2)) }], { ...pen, fill: undefined })
        case 'circle':
          return this.path(ring(num(own.cx), num(own.cy), num(own.r), mm), pen)
        case 'rect': {
          const [x, y, w, h] = [num(own.x), num(own.y), num(own.width), num(own.height)]
          return this.poly([at(mm, x, y), at(mm, x + w, y), at(mm, x + w, y + h), at(mm, x, y + h)], pen)
        }
        case 'text': {
          const c = at(mm, num(own.x), num(own.y))
          const size = num(own.fontSize) * k * 2.835
          return this.text(String(Array.isArray(kids) ? kids.join('') : (kids ?? '')), c.x, c.y + size * 0.12, { size, bold: true, colour: colour(own.fill) ?? tint, align: 'center' })
        }
      }
    }
    walk(node, m, {})
  }
}

function readTransform(s: string): Mat {
  let m: Mat = [1, 0, 0, 1, 0, 0]
  for (const [, name, args] of s.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const a = args.split(/[\s,]+/).filter(Boolean).map(Number)
    if (name === 'rotate') m = times(m, turn((a[0] * Math.PI) / 180))
    else if (name === 'translate') m = times(m, shift(a[0], a[1] ?? 0))
    else if (name === 'scale') m = times(m, [a[0], 0, 0, a[1] ?? a[0], 0, 0])
  }
  return m
}

/** A circle as four curves. */
export function ring(cx: number, cy: number, r: number, m: Mat = [1, 0, 0, 1, 0, 0]): Seg[] {
  const c = 0.5523 * r
  const q = (x: number, y: number) => at(m, cx + x, cy + y)
  return [
    { t: 'M', p: q(r, 0) },
    { t: 'C', a: q(r, c), b: q(c, r), p: q(0, r) },
    { t: 'C', a: q(-c, r), b: q(-r, c), p: q(-r, 0) },
    { t: 'C', a: q(-r, -c), b: q(-c, -r), p: q(0, -r) },
    { t: 'C', a: q(c, -r), b: q(r, -c), p: q(r, 0) },
    { t: 'Z' },
  ]
}

/** Part of a circle from one point to another, as SVG's A command gives it, in curves of a quarter turn or less. */
function arc(from: Vec2, r: number, large: boolean, sweep: boolean, to: Vec2): { a: Vec2; b: Vec2; p: Vec2 }[] {
  const dx = (from.x - to.x) / 2
  const dy = (from.y - to.y) / 2
  const h = Math.hypot(dx, dy)
  if (h < 1e-9) return []
  const R = Math.max(r, h)
  const s = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (R * R - h * h) / (h * h)))
  const c = { x: s * dy + (from.x + to.x) / 2, y: -s * dx + (from.y + to.y) / 2 }
  const a0 = Math.atan2(from.y - c.y, from.x - c.x)
  let d = Math.atan2(to.y - c.y, to.x - c.x) - a0
  if (sweep && d < 0) d += 2 * Math.PI
  if (!sweep && d > 0) d -= 2 * Math.PI
  const n = Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-9)
  const step = d / n
  const k = (4 / 3) * Math.tan(step / 4)
  return Array.from({ length: n }, (_, i) => {
    const u = a0 + step * i
    const w = u + step
    return {
      a: { x: c.x + R * (Math.cos(u) - k * Math.sin(u)), y: c.y + R * (Math.sin(u) + k * Math.cos(u)) },
      b: { x: c.x + R * (Math.cos(w) + k * Math.sin(w)), y: c.y + R * (Math.sin(w) - k * Math.cos(w)) },
      p: { x: c.x + R * Math.cos(w), y: c.y + R * Math.sin(w) },
    }
  })
}

/** Read the few path commands the symbols are drawn with: M, L, Q, A and Z, all from the origin. */
export function readPath(d: string, m: Mat): Seg[] {
  const out: Seg[] = []
  const bits = d.match(/[MLQAZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []
  let i = 0
  let cmd = ''
  let here: Vec2 = { x: 0, y: 0 }
  const n = () => Number(bits[i++])
  const put = (q: Vec2) => at(m, q.x, q.y)
  while (i < bits.length) {
    if (/[a-z]/i.test(bits[i])) cmd = bits[i++].toUpperCase()
    if (cmd === 'Z') {
      out.push({ t: 'Z' })
      continue
    }
    if (cmd === 'M' || cmd === 'L') {
      here = { x: n(), y: n() }
      out.push({ t: cmd, p: put(here) })
      if (cmd === 'M') cmd = 'L'
    } else if (cmd === 'Q') {
      const c = { x: n(), y: n() }
      const p = { x: n(), y: n() }
      out.push({ t: 'C', a: put({ x: here.x + (2 * (c.x - here.x)) / 3, y: here.y + (2 * (c.y - here.y)) / 3 }), b: put({ x: p.x + (2 * (c.x - p.x)) / 3, y: p.y + (2 * (c.y - p.y)) / 3 }), p: put(p) })
      here = p
    } else if (cmd === 'A') {
      const r = n()
      n()
      n()
      const large = n() === 1
      const sweep = n() === 1
      const p = { x: n(), y: n() }
      for (const c of arc(here, r, large, sweep, p)) out.push({ t: 'C', a: put(c.a), b: put(c.b), p: put(c.p) })
      here = p
    } else break
  }
  return out
}
