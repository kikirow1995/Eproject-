// The drawings: each storey on a sheet of its own, to scale, with a key to the symbols, the
// circuits it shows and a title block — to print, or to send to the builder, the client or the office.

import { jsPDF } from 'jspdf'
import { routeOf } from '../elec/routes'
import { atticLines, headTags } from '../geom/attic'
import { bbox, centroid, closestOnSeg, fromSite, levelBelow, levelPoints, levelWalls, polyArea, sideAttic, stairCount, stairLayout, stairRise, toSite, throughWall } from '../geom/geom'
import { floorArea } from '../geom/regions'
import { roofForm } from '../geom/roof'
import { FAN_SWEEP, POINT_GROUPS, pointKind } from '../model/catalog'
import { cableMakeup, isCeilingFan, switchLetters } from '../model/lighting'
import { deviceName } from '../model/materials'
import { circuitRef } from '../model/ops'
import type { Project, Settings, Vec2 } from '../model/types'
import { BoardSymbol, PointSymbol } from '../plan/symbols'
import { sheets, type PlanOpts } from './sheets'
import { Board2D, chain, grow, ring, shift, turn } from './draw'
import { INK, LINE, MUTED, appFont, loadImage, onPaper, penFor, type RGB } from './kit'

/** The scales a drawing is plotted at: the first that fits is used, so it can be measured with a scale rule. */
const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 750, 1000, 1250, 2500, 5000]
const WALL: RGB = [70, 76, 86]
const FAINT: RGB = [150, 158, 168]
const EDGE = 8

export async function buildPlanPdf(p: Project, s: Settings, o: PlanOpts): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: o.paper, orientation: 'landscape', compress: true })
  const { font: FONT, T } = await appFont(doc)
  const draw = new Board2D(doc, FONT)
  const font = penFor(doc, FONT)
  const logo = await loadImage(s.company.logo)
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const side = o.paper === 'a3' ? 72 : 60
  const list = sheets(p).filter((x) => !o.levels || o.levels.includes(x.l.id))
  const letters = switchLetters(p)
  const circuits = new Map(p.circuits.map((c) => [c.id, c]))

  list.forEach((sh, n) => {
    if (n) doc.addPage(o.paper, 'landscape')
    const { b, l } = sh
    const grounds = !!b.grounds
    const mine = { points: p.points.filter((x) => x.levelId === l.id), boards: p.boards.filter((x) => x.levelId === l.id) }

    // what goes on the sheet, in the building's own directions so that its walls are square to the paper
    const extent: Vec2[] = [...levelPoints(l, b), ...mine.points, ...mine.boards]
    if (grounds) {
      for (const r of p.roads ?? []) for (const q of r.pts) extent.push(fromSite(b, q))
      for (const g of p.ground ?? []) for (const q of g.pts) extent.push(fromSite(b, q))
      for (const x of p.buildings) if (!x.grounds) for (const r of x.levels[0]?.rooms ?? []) for (const q of r.poly) extent.push(fromSite(b, toSite(x, q)))
    }
    if (!extent.length) return
    const bb = bbox(extent)
    const room = { x: EDGE, y: EDGE, w: W - 2 * EDGE - side, h: H - 2 * EDGE }
    const need = (scale: number) => ({ w: ((bb.maxX - bb.minX + 0.6) * 1000) / scale + 8, h: ((bb.maxY - bb.minY + 0.6) * 1000) / scale + 8 })
    const scale = SCALES.find((k) => need(k).w <= room.w && need(k).h <= room.h) ?? SCALES[SCALES.length - 1]
    const k = 1000 / scale
    const ox = room.x + room.w / 2 - ((bb.minX + bb.maxX) / 2) * k
    const oy = room.y + room.h / 2 - ((bb.minY + bb.maxY) / 2) * k
    const at = (q: Vec2): Vec2 => ({ x: ox + q.x * k, y: oy + q.y * k })
    const all = (qs: Vec2[]) => qs.map(at)
    const site = (q: Vec2) => at(fromSite(b, q))

    if (grounds) {
      for (const g of p.ground ?? []) draw.poly(g.pts.map(site), { stroke: FAINT, width: 0.2, fill: [200, 214, 196], solid: 0.35 }, g.pts.length > 2)
      for (const r of p.roads ?? []) {
        doc.setLineCap('butt')
        if (r.kind === 'parking') draw.poly(r.pts.map(site), { stroke: FAINT, width: 0.2, fill: FAINT, solid: 0.18 })
        else draw.poly(r.pts.map(site), { stroke: [224, 227, 232], width: Math.max(0.6, r.width * k) }, false)
        const mid = r.pts[Math.floor((r.pts.length - 1) / 2)]
        if (mid) draw.text(T(r.name), site(mid).x, site(mid).y, { size: 6.5, colour: MUTED, align: 'center' })
      }
      for (const x of p.buildings)
        if (!x.grounds && x.levels[0]) {
          const outline = x.levels[0].rooms.filter((r) => !r.open)
          for (const r of outline) draw.poly(r.poly.map((q) => site(toSite(x, q))), { fill: FAINT, solid: 0.3, stroke: WALL, width: 0.35 })
          const pts = outline.flatMap((r) => r.poly.map((q) => site(toSite(x, q))))
          if (pts.length) {
            const c = bbox(pts)
            draw.text(T(x.name), (c.minX + c.maxX) / 2, (c.minY + c.maxY) / 2, { size: 8, bold: true, align: 'center' })
          }
        }
    }

    // spaces with no walls of their own, then the walls with their doors and windows let into them
    for (const r of l.rooms) if (r.open || r.source === 'zone') draw.poly(all(r.poly), { stroke: FAINT, width: 0.2, dash: [1.4, 1] })
    if (l.attic) {
      const lines = atticLines(b, l, 1.5)
      for (const [a, c] of lines.ridges) draw.poly(all([a, c]), { stroke: FAINT, width: 0.25, dash: [3, 1, 0.6, 1] }, false)
      for (const [a, c] of lines.head) draw.poly(all([a, c]), { stroke: FAINT, width: 0.2, dash: [1, 1] }, false)
      const inWay = roofForm(b)?.holes.filter((h) => l.roofWindows?.some((w) => w.id === h.id)).map((h) => h.foot)
      for (const x of headTags(lines.head, 18 / k, 2.4 / k, inWay)) draw.text('1.5 m headroom', at(x.at).x, at(x.at).y, { size: 5.6, colour: MUTED, align: 'center', up: x.up })
      // windows in the slopes, and dormers with their fronts and their ridges
      for (const w of l.roofWindows ?? []) {
        const h = roofForm(b)?.holes.find((x) => x.id === w.id)
        if (!h) continue
        const [q0, q1, q2, q3] = h.foot
        const half = (p: Vec2, q: Vec2) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })
        draw.poly(all(h.foot), { stroke: WALL, width: 0.25, fill: [255, 255, 255] })
        if (w.kind === 'dormer') {
          draw.poly(all([q0, q1]), { stroke: WALL, width: 0.7 }, false)
          if (h.ridge > h.eaves + 0.01) draw.poly(all([h.at, q3]), { stroke: FAINT, width: 0.25, dash: [3, 1, 0.6, 1] }, false)
          const c = at(centroid(h.foot))
          draw.text('Dormer', c.x, c.y + 0.7, { size: 5.6, colour: MUTED, align: 'center', halo: true })
        } else draw.poly(all([half(q0, q3), half(q1, q2)]), { stroke: WALL, width: 0.15 }, false)
      }
    }
    doc.setLineCap('square')
    const walls = levelWalls(l)
    for (const w of walls) draw.poly(all([w.a, w.b]), { stroke: WALL, width: Math.max(0.35, w.thickness * k) }, false)
    doc.setLineCap('butt')
    for (const op of l.openings) {
      const dir = { x: Math.cos(op.angle), y: Math.sin(op.angle) }
      const nor = { x: -dir.y, y: dir.x }
      const q = (u: number, w: number) => at({ x: op.x + dir.x * u + nor.x * w, y: op.y + dir.y * u + nor.y * w })
      const h = op.width / 2
      const t = Math.max(0.14, throughWall(walls, op) / 2 + 0.01)
      draw.poly([q(-h, -t), q(h, -t), q(h, t), q(-h, t)], { fill: [255, 255, 255] })
      if (op.kind === 'window') {
        draw.poly([q(-h, -0.07), q(h, -0.07), q(h, 0.07), q(-h, 0.07)], { stroke: WALL, width: 0.2 })
        draw.poly([q(-h, 0), q(h, 0)], { stroke: WALL, width: 0.15 }, false)
      } else if (op.kind === 'door') {
        const c = 0.5523 * op.width
        // hung on the other side, or opening the other way
        const d = (u: number, w: number) => q(op.hinge ? -u : u, op.swing ? -w : w)
        draw.poly([d(-h, 0), d(-h, op.width)], { stroke: WALL, width: 0.35 }, false)
        draw.path([{ t: 'M', p: d(-h, op.width) }, { t: 'C', a: d(-h + c, op.width), b: d(h, c), p: d(h, 0) }], { stroke: FAINT, width: 0.18 })
      }
    }
    const below = levelBelow(b, l)
    for (const [lv, down] of [...(below && !sideAttic(l) ? [[below, true] as const] : []), [l, false] as const])
      for (const st of lv.stairs ?? []) {
        const lay = stairLayout(st, stairCount(st, stairRise(b, lv, st)))
        for (const t of lay.treads) draw.poly(all(t.poly), { stroke: FAINT, width: 0.15, ...(down ? { dash: [1, 0.8] } : {}) })
        draw.poly(all(lay.outline), { stroke: MUTED, width: 0.25, ...(down ? { dash: [1.4, 1] } : {}) })
        const c = at(lay.path[down ? lay.path.length - 1 : 0])
        draw.text(down ? 'DN' : 'UP', c.x, c.y, { size: 6, bold: true, colour: MUTED, align: 'center', halo: true })
      }

    if (o.cables) {
      doc.setLineCap('round')
      doc.setLineJoin('round')
      for (const cb of p.cables) {
        const c = circuits.get(cb.circuitId)
        const ends = [cb.a, cb.b].map((x) => (x.t === 'b' ? p.boards : p.points).find((y) => y.id === x.id))
        if (!c || !ends.some((e) => e?.levelId === l.id)) continue
        const pts: Vec2[] = []
        for (const q of routeOf(p, cb, c, 0.12).path) {
          const w = site({ x: q.x, y: q.z })
          const last = pts[pts.length - 1]
          if (!last || Math.hypot(w.x - last.x, w.y - last.y) > 0.05) pts.push(w)
        }
        const three = cableMakeup(p, cb).cores > 2
        draw.poly(pts, { stroke: onPaper(c.color), width: three ? 0.6 : 0.3, ...(cb.role === 'switch' ? { dash: [1.4, 1] } : {}) }, false)
        if (three) draw.poly(pts, { stroke: [255, 255, 255], width: 0.2 }, false)
      }
    }

    // the names of the rooms go under the items, and clear of a light in the middle
    const things = [...mine.points, ...mine.boards]
    if (!grounds)
      for (const r of l.rooms) {
        const c0 = centroid(r.poly)
        const c = at(c0)
        const near = things.reduce((m, x) => Math.min(m, Math.hypot(x.x - c0.x, x.y - c0.y) * k), Infinity)
        if (near < 9) c.y -= o.sizes ? 8.5 : 6
        const rb = bbox(r.poly)
        const narrow = (rb.maxX - rb.minX) * k
        const size = Math.max(5.5, Math.min(9, narrow * 0.32))
        draw.text(T(r.name), c.x, c.y, { size, bold: true, align: 'center', halo: true })
        if (o.sizes && narrow > 14) {
          const area = Math.abs(polyArea(r.poly))
          const square = area > (rb.maxX - rb.minX) * (rb.maxY - rb.minY) * 0.995
          const words = square ? `${(rb.maxX - rb.minX).toFixed(2)} × ${(rb.maxY - rb.minY).toFixed(2)} m` : `${floorArea(l, r).toFixed(1)} m²`
          draw.text(T(words), c.x, c.y + size * 0.42, { size: size * 0.72, colour: MUTED, align: 'center', halo: true })
        }
      }

    // items: big enough to read whatever the scale, and stood off the wall as they are on the screen
    const sym = Math.max(1.5, Math.min(2.5, 0.12 * k))
    const segs = levelWalls(l)
    /** How far out from where it is held an item on a wall is drawn, so that it stands on the face of the wall and not in it. */
    const off = (it: { x: number; y: number }, half: number) => {
      let face = 0
      for (const w of segs) {
        const d = closestOnSeg(it, w.a, w.b).d
        if (d < w.thickness / 2 + 0.02) face = Math.max(face, w.thickness / 2 - d)
      }
      return face * k + half
    }
    for (const pt of mine.points) {
      const kind = pointKind(pt.kind)
      const c = circuits.get(pt.circuitId ?? '')
      const tint = c ? onPaper(c.color) : MUTED
      const wall = kind.mount === 'wall'
      const q = at(pt)
      const turns = pt.kind.startsWith('socket') || pt.kind === 'commando' || pt.kind.includes('light') || pt.kind === 'floodlight'
      const dx = Math.cos(pt.angle)
      const dy = Math.sin(pt.angle)
      const out = wall ? off(pt, sym * (pt.kind.startsWith('socket') ? 0.12 : 1.05)) : 0
      const x = q.x + dx * out
      const y = q.y + dy * out
      if (isCeilingFan(pt.kind)) draw.path(ring(q.x, q.y, FAN_SWEEP * k), { stroke: tint, width: 0.15, dash: [1.2, 1] })
      draw.symbol(PointSymbol({ kind: pt.kind, color: c?.color ?? '#5f6976' }), chain(shift(x, y), turn(wall && turns ? pt.angle - Math.PI / 2 : 0), grow(sym)), sym, tint)
      // what it is known by: on a wall, out into the room from it; on the ceiling, either side of it
      const letter = letters.get(pt.id)
      const ref = o.numbers && c ? circuitRef(p, c) : ''
      if (wall) {
        const far = sym * (pt.kind.startsWith('socket') ? 2 : 2.1)
        const words = [ref, letter].filter(Boolean).join(' ')
        const half = doc.getTextWidth('0') * words.length * 0.5
        if (words) draw.text(T(words), x + dx * (far + half * Math.abs(dx) * 0.6), y + dy * far + 0.75, { size: 5.6, bold: true, colour: tint, align: 'center', halo: true })
      } else {
        if (letter) draw.text(T(letter), x + sym * 1.15, y + sym * 1.75, { size: 6.4, bold: true })
        if (ref) draw.text(T(ref), x - sym * 1.1, y - sym * 1.05, { size: 5.6, bold: true, colour: tint, align: 'right' })
      }
    }
    for (const bd of mine.boards) {
      const q = at(bd)
      const big = sym * 1.25
      const out = bd.kind === 'feeder-pillar' ? 0 : off(bd, big * 0.8)
      const x = q.x + Math.cos(bd.angle) * out
      const y = q.y + Math.sin(bd.angle) * out
      draw.symbol(BoardSymbol({ color: '#16202c', pillar: bd.kind === 'feeder-pillar' }), chain(shift(x, y), turn(bd.kind === 'feeder-pillar' ? 0 : bd.angle - Math.PI / 2), grow(big)), big, INK)
      draw.text(T(bd.name), x, y + big * 2.1, { size: 6.4, bold: true, align: 'center', halo: true })
    }

    // the frame, and the column down the side: key, circuits, title block
    doc.setLineCap('butt')
    doc.setLineDashPattern([], 0)
    doc.setDrawColor(...WALL)
    doc.setLineWidth(0.35)
    doc.rect(EDGE, EDGE, W - 2 * EDGE, H - 2 * EDGE)
    const cx = W - EDGE - side
    doc.setFillColor(255, 255, 255)
    doc.rect(cx, EDGE, side, H - 2 * EDGE, 'FD')
    const block = 50
    const top = H - EDGE - block
    let y = EDGE + 6
    const head = (t: string) => {
      font(7.4, true, MUTED)
      doc.text(T(t.toUpperCase()), cx + 4, y)
      y += 4.4
    }
    const kinds = new Map<string, number>()
    for (const pt of mine.points) kinds.set(pt.kind, (kinds.get(pt.kind) ?? 0) + 1)
    const order = [...kinds].sort((a, c) => POINT_GROUPS.indexOf(pointKind(a[0]).group) - POINT_GROUPS.indexOf(pointKind(c[0]).group) || pointKind(a[0]).label.localeCompare(pointKind(c[0]).label))
    const used = p.circuits.filter((c) => mine.points.some((x) => x.circuitId === c.id) || (o.cables && p.cables.some((x) => x.circuitId === c.id && mine.boards.some((q) => (x.a.t === 'b' && x.a.id === q.id) || (x.b.t === 'b' && x.b.id === q.id)))))
    const rows = order.length + used.length + (mine.boards.length ? 1 : 0)
    const step = Math.max(3.4, Math.min(5.4, (top - y - 18) / Math.max(1, rows)))
    const fit = (t: string, w: number) => {
      let out = T(t)
      while (out.length > 4 && doc.getTextWidth(out) > w) out = `${out.slice(0, -2).trimEnd()}…`
      return out
    }
    if (order.length || mine.boards.length) {
      head('Key')
      for (const [kind, count] of order) {
        if (y > top - 4) break
        draw.symbol(PointSymbol({ kind, color: '#3c4654' }), chain(shift(cx + 6.4, y - 1), grow(Math.min(1.5, step * 0.34))), Math.min(1.5, step * 0.34), WALL)
        font(6.9)
        doc.text(fit(pointKind(kind).label, side - 22), cx + 11, y)
        font(6.9, true)
        doc.text(String(count), cx + side - 4, y, { align: 'right' })
        y += step
      }
      if (mine.boards.length && y < top - 4) {
        draw.symbol(BoardSymbol({ color: '#16202c' }), chain(shift(cx + 6.4, y - 1), grow(1.3)), 1.3, INK)
        font(6.9)
        doc.text(T('Board'), cx + 11, y)
        font(6.9, true)
        doc.text(String(mine.boards.length), cx + side - 4, y, { align: 'right' })
        y += step
      }
      y += 3
    }
    if (used.length && y < top - 10) {
      head('Circuits')
      used.forEach((c, i) => {
        if (y > top - 4) {
          if (y < top) {
            font(6.4, false, MUTED)
            doc.text(T(`and ${used.length - i} more — see the circuit chart`), cx + 4, y)
            y = top
          }
          return
        }
        doc.setFillColor(...onPaper(c.color))
        doc.rect(cx + 4, y - 1.9, 4.4, 1.8, 'F')
        font(6.9, true)
        const ref = T(circuitRef(p, c))
        doc.text(ref, cx + 11, y)
        const rx = cx + 11 + Math.max(4, doc.getTextWidth(ref) + 1.6)
        const dev = deviceName(c).split(' ').slice(0, 3).join(' ')
        font(6.2, false, MUTED)
        const dw = doc.getTextWidth(T(dev))
        doc.text(T(dev), cx + side - 4, y, { align: 'right' })
        font(6.9)
        doc.text(fit(c.name, cx + side - 6 - dw - rx), rx, y)
        y += step
      })
    }

    // title block
    doc.setDrawColor(...WALL)
    doc.setLineWidth(0.3)
    doc.line(cx, top, cx + side, top)
    let ty = top + 4
    if (logo) {
      const f = Math.min(24 / logo.w, 13 / logo.h)
      const w = logo.w * f
      const h = logo.h * f
      doc.addImage(logo.data, logo.type, cx + 4, ty - 1, w, h, 'logo', 'FAST')
      // the name goes beside it
      font(8, true)
      const lines = (doc.splitTextToSize(T(s.company.name), side - 11 - w) as string[]).slice(0, 3)
      lines.forEach((ln, i) => doc.text(fit(ln, side - 11 - w), cx + 7 + w, ty - 1 + h / 2 + (i - (lines.length - 1) / 2) * 3.5 + 1))
      ty += h + 2.6
    } else if (s.company.name) {
      font(8, true)
      doc.text(fit(s.company.name, side - 8), cx + 4, ty + 1.4)
      ty += 4.6
    }
    font(8.4, true)
    doc.text(fit(p.name, side - 8), cx + 4, ty + 1.4)
    ty += 4.2
    font(6.8, false, MUTED)
    const address = [p.siteAddress.replace(/\s*\n\s*/g, ', '), p.sitePostcode].filter(Boolean).join(', ')
    for (const ln of (doc.splitTextToSize(T(address), side - 8) as string[]).slice(0, 2)) {
      if (!ln) continue
      doc.text(ln, cx + 4, ty + 1.2)
      ty += 3.2
    }
    const foot = H - EDGE
    font(9.6, true)
    doc.text(fit(sh.title, side - 8), cx + 4, foot - 15.4)
    font(6.8, false, MUTED)
    doc.text(T(o.cables ? 'Electrical layout and cable routes' : 'Electrical layout'), cx + 4, foot - 11.8)
    doc.setDrawColor(...LINE)
    doc.line(cx, foot - 9.6, cx + side, foot - 9.6)
    const cell = (x: number, name: string, value: string) => {
      font(5.6, false, MUTED)
      doc.text(T(name), x, foot - 6.6)
      font(7.4, true)
      doc.text(T(value), x, foot - 2.8)
    }
    cell(cx + 4, 'Scale', `1:${scale} at ${o.paper.toUpperCase()}`)
    cell(cx + side * 0.47, 'Date', new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }))
    cell(cx + side * 0.81, 'Sheet', `${n + 1} of ${list.length}`)

    // a bar to measure against, whatever size it ends up printed at
    const unit = [0.5, 1, 2, 5, 10, 20, 50, 100].find((u) => u * k >= 16) ?? 200
    const bx = EDGE + 5
    const by = H - EDGE - 5
    doc.setDrawColor(...INK)
    doc.setLineWidth(0.3)
    doc.line(bx, by, bx + unit * k, by)
    doc.line(bx, by - 1.2, bx, by + 1.2)
    doc.line(bx + unit * k, by - 1.2, bx + unit * k, by + 1.2)
    draw.text(T(`${unit} m`), bx + (unit * k) / 2, by - 1.2, { size: 6.4, align: 'center' })
  })
  doc.setProperties({ title: `Drawings — ${p.name}`, creator: 'EProject' })
  return doc
}
