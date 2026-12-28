// What was drawn on the squared paper, as a picture: the same as it was on the screen, with nothing on it that is only for a finger.

import type { Picture } from '../platform/pictures'
import { extent, nameAt, type Sketch, type Sketched } from './sketch'

const INK = '#14202e'
const DOOR = '#b45309'
const GLASS = '#0369a1'

/** One thing, on a page where a metre is `k` dots and the top left corner of the paper is at the start. */
function draw(g: CanvasRenderingContext2D, q: Sketched, k: number, s: Sketch): void {
  g.lineWidth = Math.max(2, k * 0.08)
  g.strokeStyle = INK
  g.fillStyle = INK
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const words = (s: string, x: number, y: number, size: number, most?: number) => {
    g.font = `600 ${size}px sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(s, x, y, most)
  }
  switch (q.t) {
    case 'room': {
      g.strokeRect(q.x * k, q.y * k, q.w * k, q.h * k)
      const at = nameAt(s, q)
      const most = Math.min(at.x - q.x, q.x + q.w - at.x) * 2 * k - 8
      if (q.name) words(q.name, at.x * k, at.y * k - k * 0.14, Math.max(16, k * 0.32), most)
      g.globalAlpha = 0.65
      words(`${+q.w.toFixed(2)} × ${+q.h.toFixed(2)} m`, at.x * k, at.y * k + k * 0.24, Math.max(13, k * 0.22), most)
      g.globalAlpha = 1
      return
    }
    case 'door':
    case 'window': {
      const [dx, dy] = q.up ? [0, q.w / 2] : [q.w / 2, 0]
      g.strokeStyle = '#fff'
      g.lineWidth = Math.max(5, k * 0.16)
      const line = () => {
        g.beginPath()
        g.moveTo((q.x - dx) * k, (q.y - dy) * k)
        g.lineTo((q.x + dx) * k, (q.y + dy) * k)
        g.stroke()
      }
      line()
      g.strokeStyle = q.t === 'door' ? DOOR : GLASS
      g.lineWidth = Math.max(3, k * 0.09)
      if (q.t === 'window') line()
      else {
        g.setLineDash([k * 0.12, k * 0.14])
        line()
        g.setLineDash([])
      }
      return
    }
    case 'stairs': {
      g.strokeRect(q.x * k, q.y * k, q.w * k, q.h * k)
      const up = q.to === 'top' || q.to === 'bottom'
      const n = Math.max(3, Math.round((up ? q.h : q.w) / 0.25))
      g.lineWidth = Math.max(1, k * 0.03)
      for (let i = 1; i < n; i++) {
        g.beginPath()
        const [x, y] = up ? [q.x, q.y + (q.h * i) / n] : [q.x + (q.w * i) / n, q.y]
        g.moveTo(x * k, y * k)
        g.lineTo((up ? q.x + q.w : x) * k, (up ? y : q.y + q.h) * k)
        g.stroke()
      }
      words({ top: '↑ up', bottom: '↓ up', left: '← up', right: '→ up' }[q.to], (q.x + q.w / 2) * k, (q.y + q.h / 2) * k, Math.max(14, k * 0.26), q.w * k)
      return
    }
    case 'pen':
      g.beginPath()
      for (let i = 0; i < q.pts.length; i += 2) g[i ? 'lineTo' : 'moveTo'](q.pts[i] * k, q.pts[i + 1] * k)
      g.stroke()
      return
    case 'words':
      words(q.words, q.x * k, q.y * k, Math.max(15, k * 0.28))
  }
}

export function drawSketch(s: Sketch, side: number): Picture {
  const e = extent(s)
  const edge = 1
  const [wide, high] = [Math.max(4, e.w) + edge * 2, Math.max(4, e.h) + edge * 2]
  const k = Math.min(110, side / Math.max(wide, high))
  const c = document.createElement('canvas')
  c.width = Math.round(wide * k)
  c.height = Math.round(high * k)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.save()
  g.translate((edge - e.x) * k, (edge - e.y) * k)
  // the squares, from where the drawing begins
  g.strokeStyle = '#d5dee9'
  g.lineWidth = 1
  for (let x = Math.floor((e.x - edge) / s.square) * s.square; x <= e.x + wide; x += s.square) {
    g.beginPath()
    g.moveTo(x * k, (e.y - edge) * k)
    g.lineTo(x * k, (e.y + high) * k)
    g.stroke()
  }
  for (let y = Math.floor((e.y - edge) / s.square) * s.square; y <= e.y + high; y += s.square) {
    g.beginPath()
    g.moveTo((e.x - edge) * k, y * k)
    g.lineTo((e.x + wide) * k, y * k)
    g.stroke()
  }
  for (const q of [...s.things].sort((a, b) => order(a) - order(b))) draw(g, q, k, s)
  g.restore()
  const out = { data: c.toDataURL('image/jpeg', 0.88), w: c.width, h: c.height }
  c.width = c.height = 0
  return out
}
/** Doors and windows go over the walls that they are in, and words over everything. */
const order = (q: Sketched): number => (q.t === 'words' ? 3 : q.t === 'door' || q.t === 'window' ? 2 : q.t === 'pen' ? 1 : 0)
