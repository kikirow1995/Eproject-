// The drawings: each storey on a sheet of its own, to scale, with a key to the symbols, the
// circuits it shows and a title block — to print, or to send to the builder, the client or the office.

import { jsPDF } from 'jspdf'
import { routeOf } from '../elec/routes'
import { atticLines, headTags } from '../geom/attic'
import { doorOpen, hungOn } from '../geom/doors'
import { bbox, buildingFootprint, centroid, fromSite, levelBelow, levelPoints, levelWalls, polyArea, sideAttic, stairCount, stairLayout, stairRise, toSite, throughWall } from '../geom/geom'
import { glassRuns, overheadOf, wallsDrawn } from '../geom/glass'
import { POST } from '../geom/oneroof'
import { floorArea } from '../geom/regions'
import { roofForm } from '../geom/roof'
import { stepsIn, wellOf } from '../geom/stairs'
import { fabricOf } from '../model/fabric'
import { inOneLine, isOnlyWhere } from '../model/address'
import { BOARD_KIND_LABEL, FAN_SWEEP, POINT_GROUPS, POINT_KINDS, pointKind } from '../model/catalog'
import { GROUND_KIND, isLine, slopes } from '../model/ground'
import { doorMarks, marksOver, sideOut } from '../model/doormarks'
import { loadShelf, usesOf } from '../model/library'
import { asWired, cableMakeup, isCeilingFan, switchLetters, switchWays } from '../model/lighting'
import { deviceName } from '../model/materials'
import { circuitRef } from '../model/ops'
import { roundOf } from '../model/openstyles'
import type { Asset, Board, Circuit, ID, Point, Project, Road, Room, Settings, Vec2 } from '../model/types'
import { isLinked } from '../model/site'
import { footprint } from '../model/stand'
import { climbOf, gardenNames, risers, roomy } from '../plan/garden'
import { anyLaid, tintsOf } from '../plan/tints'
import { builtLines } from '../plan/built'
import { boardOff, boardWords, faceOut, letterAt, offWall, turnOf } from '../plan/marks'
import { around, blotsOf, letterSides, onOrBy, placeName, roomNames, rowsOf, type Beside, type Blot, type Lettering, type NameAt } from '../plan/names'
import { EDGES, outlines } from '../plan/outlines'
import { BoardSymbol, PointSymbol } from '../plan/symbols'
import { thingsOn, thinly, type Stood } from '../plan/Things'
import { fitted, titleBlock } from './block'
import { Board2D, chain, grow, ring, shift, turn } from './draw'
import { INK, MUTED, appFont, loadImage, onPaper, penFor, rgbOf, type RGB } from './kit'
import { drawnAs, sheets, type PlanOpts } from './sheets'

/** The scales a drawing is plotted at: the first that fits is used, so it can be measured with a scale rule. */
const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 750, 1000, 1250, 2500, 5000]
const WALL: RGB = [70, 76, 86]
const FAINT: RGB = [150, 158, 168]
const EDGE = 8
/** What comes out shorter than this on the paper, in mm, is the ground that it takes up: its own lines would run into one. */
const SMALL = 3
/** How far out a thing goes from the rest of the plan, but for what the margin round that takes. */
const reach = (a: Asset): Vec2[] => footprint({ ...a, w: Math.max(0, a.w - 0.5), d: Math.max(0, a.d - 0.5) })
/** The letters the names of the rooms can be in, and those beside the items, in points. */
const NAME_SIZES = [9, 8, 7, 6]
const REF_SIZE = 5.8
const PT = 0.3528

/** The longest straight of a road, all across it: where there is most room for its name. */
const straight = (r: Road): Vec2[] => {
  let [a, c, long] = [r.pts[0], r.pts[0], 0]
  for (let i = 1; i < r.pts.length; i++) {
    const far = Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y)
    if (far > long) [a, c, long] = [r.pts[i - 1], r.pts[i], far]
  }
  const [nx, ny] = long ? [((a.y - c.y) / long) * (r.width / 2), ((c.x - a.x) / long) * (r.width / 2)] : [0, 0]
  return [{ x: a.x + nx, y: a.y + ny }, { x: c.x + nx, y: c.y + ny }, { x: c.x - nx, y: c.y - ny }, { x: a.x - nx, y: a.y - ny }]
}

interface Frame {
  x: number
  y: number
  w: number
  h: number
}
/** Where a line is last seen on its way out of a frame, a little in from the edge (its end, if it stays inside), and where it comes there from, a few mm back. */
const lastSeen = (pts: Vec2[], f: Frame): { q: Vec2; from: Vec2 } => {
  const end = (q: Vec2, n: number) => ({ q, from: pts.slice(0, n).findLast((x) => Math.hypot(x.x - q.x, x.y - q.y) > 4) ?? pts[0] })
  for (let i = 1; i < pts.length; i++) {
    const [a, c] = [pts[i - 1], pts[i]]
    let t = 1
    for (const [from, to, lo, hi] of [[a.x, c.x, f.x + 2, f.x + f.w - 2], [a.y, c.y, f.y + 4, f.y + f.h - 2]])
      if (to > hi || to < lo) t = Math.min(t, Math.max(0, ((to > hi ? hi : lo) - from) / (to - from)))
    if (t < 1) return end({ x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t }, i)
  }
  return end(pts[pts.length - 1], pts.length - 1)
}

/** A line of the key. */
interface Row {
  label: string
  /** How many there are of it. */
  n?: number
  /** Drawn about here, `r` mm to its edges. */
  mark: (x: number, y: number, r: number) => void
}

/** For the sheets that go in with a quote: the quote itself, what its number is and the day on it, and things on them that are only said in words. */
export interface WithQuote {
  doc: jsPDF
  no: string
  date: string
  says: readonly { levelId: ID; x: number; y: number; words: string }[]
}

export async function buildPlanPdf(p: Project, s: Settings, o: PlanOpts, quote?: WithQuote): Promise<jsPDF> {
  const doc = quote?.doc ?? new jsPDF({ unit: 'mm', format: o.paper, orientation: 'landscape', compress: true })
  const list = o.levels ? sheets(p, true).filter((x) => o.levels!.includes(x.l.id)) : sheets(p)
  if (quote && !list.length) return doc
  if (quote) doc.addPage(o.paper, 'landscape')
  const { font: FONT, T } = await appFont(doc)
  const draw = new Board2D(doc, FONT)
  const font = penFor(doc, FONT)
  const logo = await loadImage(s.company.logo)
  // what the furniture looks like is fetched for whoever has some, and without it each is a box of its size
  if (o.furniture && usesOf(p).size) await loadShelf().catch(() => undefined)
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const side = o.paper === 'a3' ? 72 : 60
  if (anyLaid(p)) await loadShelf()
  const tints = tintsOf(p)
  const letters = switchLetters(p)
  const ways = switchWays(p)
  const circuits = new Map(p.circuits.map((c) => [c.id, c]))
  const info = drawnAs(p, o.by)
  const day = new Date(`${quote?.date ?? info.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const address = inOneLine(p.siteAddress, p.sitePostcode)
  /** How wide words come out, mm. */
  const wide = (words: string, size: number, bold = true) => {
    font(size, bold)
    return doc.getTextWidth(T(words))
  }

  /** What an item is known by on the drawing: the number of its circuit, and the letter it has in common with its switch. */
  const said = (pt: Point) => [o.numbers && circuits.has(pt.circuitId ?? '') ? circuitRef(p, circuits.get(pt.circuitId!)!) : '', letters.get(pt.id)].filter(Boolean).join(' ')

  /** A cable: broken where it goes to a switch, and in two lines where it has three cores or more. */
  const wire = (pts: Vec2[], stroke: RGB, three: boolean, toSwitch: boolean) => {
    draw.poly(pts, { stroke, width: three ? 0.6 : 0.3, ...(toSwitch ? { dash: [1.4, 1] } : {}) }, false)
    if (three) draw.poly(pts, { stroke: [255, 255, 255], width: 0.2 }, false)
  }

  /** The lines of the key: the items as they are wired, the boards, and what the cables and the figures mean. */
  const keyRows = (points: Point[], boards: Board[], wires: { three: boolean; toSwitch: boolean }[]): Row[] => {
    const items = new Map<string, { as: ReturnType<typeof asWired>; n: number }>()
    for (const pt of points) {
      const as = asWired(pt.kind, ways.get(pt.id))
      items.set(as.key, { as, n: (items.get(as.key)?.n ?? 0) + 1 })
    }
    const place = (x: { as: { kind: string } }) => POINT_GROUPS.indexOf(pointKind(x.as.kind).group) * 1000 + POINT_KINDS.findIndex((y) => y.id === x.as.kind)
    const line = (three: boolean, toSwitch: boolean) => (x: number, y: number) => wire([{ x: x - 2.6, y }, { x: x + 2.6, y }], WALL, three, toSwitch)
    // one of those on the sheet for an example: with a letter if there is one, and no more than one
    const shown = points.filter(said).sort((a, b) => Math.abs((letters.get(a.id)?.length ?? 0) - 1) - Math.abs((letters.get(b.id)?.length ?? 0) - 1))[0]
    const c = o.numbers ? circuits.get(shown?.circuitId ?? '') : undefined
    const letter = shown && letters.get(shown.id)
    const means = [c && `on circuit ${circuitRef(p, c)}`, letter && `switch ${letter}`].filter(Boolean).join(', ')
    return [
      ...[...items.values()]
        .sort((a, b) => place(a) - place(b) || a.as.label.localeCompare(b.as.label))
        .map(({ as, n }): Row => ({ label: as.label, n, mark: (x, y, r) => draw.symbol(PointSymbol({ kind: as.kind, color: '#3c4654', way: as.way }), chain(shift(x, y), grow(r)), r, WALL) })),
      ...[...new Set(boards.map((x) => x.kind))].map((kind): Row => ({
        label: BOARD_KIND_LABEL[kind] ?? 'Board',
        n: boards.filter((x) => x.kind === kind).length,
        mark: (x, y, r) => draw.symbol(BoardSymbol({ color: '#16202c', pillar: kind === 'feeder-pillar' }), chain(shift(x, y), grow(r * (kind === 'feeder-pillar' ? 0.75 : 0.95))), r, INK),
      })),
      ...(wires.some((x) => x.toSwitch) ? [{ label: 'Cable to a switch', mark: line(false, true) }] : []),
      ...(wires.some((x) => x.three) ? [{ label: 'Cable with three cores or more', mark: line(true, false) }] : []),
      ...(means ? [{ label: means.replace(/^./, (x) => x.toUpperCase()), mark: (x: number, y: number) => draw.text(T(said(shown)), x, y + 0.75, { size: REF_SIZE, bold: true, colour: WALL, align: 'center' }) }] : []),
    ]
  }

  /** The key, and the circuits under it, from `y` down to `foot`. What there is no room for is counted, not just missed out. */
  const column = (cx: number, y: number, foot: number, rows: Row[], used: Circuit[]) => {
    const step = Math.max(3.6, Math.min(6.2, (foot - y - (used.length ? 12 : 4.6)) / (rows.length + used.length)))
    const list = <X>(head: string, all: X[], leave: number, line: (x: X) => void, more: string) => {
      font(7.4, true, MUTED)
      doc.text(T(head.toUpperCase()), cx + 4, y)
      y += 5
      const fits = Math.floor((foot - leave - y) / step + 1.01)
      const shown = all.length > fits ? all.slice(0, fits - 1) : all
      for (const x of shown) {
        line(x)
        y += step
      }
      if (shown.length < all.length) {
        fitted(doc, { font, T }, `and ${all.length - shown.length} more${more}`, cx + 11.5, y, side - 15, 6.4, false, MUTED)
        y += step
      }
      y += 2.4
    }
    const r = Math.min(2.2, step * 0.36)
    list('Key', rows, used.length ? 5 + 3 * step : 0, (x) => {
      x.mark(cx + 6.6, y - 0.9, r)
      fitted(doc, { font, T }, x.label, cx + 11.5, y, side - 15 - (x.n === undefined ? 0 : 6), 6.9)
      if (x.n === undefined) return
      font(6.9, true)
      doc.text(String(x.n), cx + side - 4, y, { align: 'right' })
    }, '')
    if (!used.length) return
    list('Circuits', used, 0, (c) => {
      doc.setFillColor(...onPaper(c.color))
      doc.rect(cx + 4.4, y - 1.9, 4.4, 1.8, 'F')
      const ref = circuitRef(p, c)
      const from = cx + 11.5 + Math.max(4, wide(ref, 6.9) + 1.6)
      const dev = deviceName(c).split(' ').slice(0, 3).join(' ')
      font(6.9, true)
      doc.text(T(ref), cx + 11.5, y)
      const dw = wide(dev, 6.2, false)
      font(6.2, false, MUTED)
      doc.text(T(dev), cx + side - 4, y, { align: 'right' })
      fitted(doc, { font, T }, c.name, from, y, cx + side - 6 - dw - from, 6.9)
    }, ' — see the circuit chart')
  }

  /** A thing in a room, turned as it stands. The paper shows where it is white, so that nothing is seen through it. `k` is mm to the metre. */
  const thing = ({ a, spec }: Stood, at: (q: Vec2) => Vec2, k: number) => {
    const thin = thinly(a, spec)
    const own = Math.max(a.w, a.d) * k > SMALL ? spec : undefined
    const [across, down] = own ? [a.w / own.w, a.d / own.d] : [a.w / 2, a.d / 2]
    const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
    const rings = own ? outlines(own, 'above').slice(0, thin === 'flat' ? EDGES : undefined) : [[[-1, -1], [1, -1], [1, 1], [-1, 1]]]
    for (const ring of rings)
      draw.poly(
        ring.map(([x, y]) => at({ x: a.x + x * across * c - y * down * s, y: a.y + x * across * s + y * down * c })),
        { stroke: FAINT, width: 0.12, ...(thin ? {} : { fill: [255, 255, 255] }), ...(thin === 'over' ? { dash: [1, 0.8] } : {}) },
      )
  }

  list.forEach((sh, n) => {
    if (n) doc.addPage(o.paper, 'landscape')
    const { b, l } = sh
    const grounds = !!b.grounds
    const mine = { points: p.points.filter((x) => x.levelId === l.id), boards: p.boards.filter((x) => x.levelId === l.id) }
    const things = o.furniture ? thingsOn(p, l.id) : []
    // the rest of the register, each as a box with its name: a boiler or a fan unit is what a circuit is for. What is higher up is over what is under it
    const kit = o.furniture ? p.assets.filter((a) => a.levelId === l.id && !a.lib && !isLinked(a)).sort((a, c) => a.h - c.h) : []

    // what goes on the sheet, in the building's own directions so that its walls are square to the paper
    const says = (quote?.says ?? []).filter((x) => x.levelId === l.id)
    // pillars, beams and sections of a wall are parts of the building, and are there whether or not the furniture is
    const parts = p.assets.filter((a) => a.levelId === l.id && fabricOf(a))
    const extent: Vec2[] = [...levelPoints(l, b), ...parts.flatMap(reach), ...mine.points, ...mine.boards, ...[...things.map((x) => x.a), ...kit].flatMap(reach), ...says, ...l.openings.flatMap((x) => marksOver(x, 0.13, sideOut(levelWalls(l), x)) ?? (x.kind === 'door' ? doorOpen(x) : []))]
    if (grounds) {
      for (const r of p.roads ?? []) for (const q of r.pts) extent.push(fromSite(b, q))
      for (const g of p.ground ?? []) for (const q of g.pts) extent.push(fromSite(b, q))
      for (const x of p.buildings) if (!x.grounds) for (const r of x.levels[0]?.rooms ?? []) for (const q of r.poly) extent.push(fromSite(b, toSite(x, q)))
    }
    if (!extent.length) return
    const bb = bbox(extent)
    const wires = !o.cables
      ? []
      : p.cables.flatMap((cb) => {
          const c = circuits.get(cb.circuitId)
          const ends = [cb.a, cb.b].map((x) => (x.t === 'b' ? p.boards : p.points).find((y) => y.id === x.id))
          if (!c || !ends.some((e) => e?.levelId === l.id)) return []
          const pts = routeOf(p, cb, c, 0.12).path.map((q) => fromSite(b, { x: q.x, y: q.z }))
          // the grounds have every building on them, and any other sheet has only its own
          const there = grounds ? undefined : p.buildings.find((x) => x !== b && ends.some((e) => e?.buildingId === x.id))
          return [{ of: cb, c, pts, three: cableMakeup(p, cb).cores > 2, toSwitch: cb.role === 'switch', to: there && { name: there.grounds ? there.name.replace(/^./, (x) => x.toLowerCase()) : there.name, back: ends[0]?.buildingId === there.id } }]
        })
    /** A number in a ring: on the plan, and beside what it stands for in the key. */
    const ringed = (n: number, x: number, y: number, r: number) => {
      draw.path(ring(x, y, r), { fill: INK })
      draw.text(String(n), x, y + r * 0.38, { size: (r * 1.12) / PT, bold: true, colour: [255, 255, 255], align: 'center' })
    }
    const rows = [...keyRows(mine.points, mine.boards, wires), ...says.map((q, i): Row => ({ label: q.words, mark: (x, y) => ringed(i + 1, x, y, 1.7) }))]
    const used = p.circuits.filter((c) => mine.points.some((x) => x.circuitId === c.id) || wires.some((x) => x.c === c))
    const block = (scale = '') =>
      titleBlock(
        doc,
        { font, T },
        {
          name: s.company.name,
          phone: s.company.phone,
          logo,
          who: [
            ['Client', p.client.name],
            // a job is mostly called by its address, and is not said twice
            ['Build', isOnlyWhere(p.name, address) ? '' : p.name],
            ['Site', address],
          ],
          title: sh.title,
          what: quote ? 'What is proposed' : !rows.length ? (grounds ? 'Site plan' : 'Floor plan') : wires.length ? 'Electrical layout and cable routes' : 'Electrical layout',
          cells: quote
            ? [[['Quote', quote.no], ['Date', day], ['Sheet', `${n + 1} of ${list.length}`]], [['Scale', scale]]]
            : [
                [['Scale', scale], ['Drawn by', info.by], ['Sheet', `${n + 1} of ${list.length}`]],
                [['Drawing number', info.no], ['Revision', info.rev], ['Date', day]],
              ],
        },
        side,
      )
    const tall = block().h
    // with nothing for the key there is only the block in the corner, and the plan has the rest of the sheet
    const sheet = { x: EDGE, y: EDGE, w: W - 2 * EDGE, h: H - 2 * EDGE }
    const beside = { ...sheet, w: sheet.w - side }
    const over = { ...sheet, h: sheet.h - tall }
    const need = (scale: number) => ({ w: ((bb.maxX - bb.minX + 0.6) * 1000) / scale + 8, h: ((bb.maxY - bb.minY + 0.6) * 1000) / scale + 8 })
    const fit = (r: typeof sheet) => SCALES.find((k) => need(k).w <= r.w && need(k).h <= r.h) ?? SCALES[SCALES.length - 1]
    let room = beside
    let scale = fit(beside)
    if (!rows.length) {
      if (fit(over) < scale) {
        room = over
        scale = fit(over)
      }
      // in the middle of it all, where that keeps clear of the block
      const q = need(scale)
      if (sheet.w + q.w <= 2 * beside.w || sheet.h + q.h <= 2 * over.h) room = sheet
    }
    const k = 1000 / scale
    const ox = room.x + room.w / 2 - ((bb.minX + bb.maxX) / 2) * k
    const oy = room.y + room.h / 2 - ((bb.minY + bb.maxY) / 2) * k
    const at = (q: Vec2): Vec2 => ({ x: ox + q.x * k, y: oy + q.y * k })
    const all = (qs: Vec2[]) => qs.map(at)
    const site = (q: Vec2) => at(fromSite(b, q))

    // nothing runs out past the frame, or under the key
    const inside = rows.length ? beside : sheet
    doc.saveGraphicsState()
    doc.rect(inside.x, inside.y, inside.w, inside.h, null)
    doc.clip()
    doc.discardPath()

    // big enough to read whatever the scale
    const sym = Math.max(1.9, Math.min(2.6, 0.12 * k))
    const sizeOf = (words: string, size: number) => ({ w: wide(words, size) / k, h: (size * PT) / k })
    const lettering = (size: number): Lettering => ({ size: (size * PT) / k, sub: (size * 0.74 * PT) / k, wide: (words, m) => wide(words, (m * k) / PT) / k })
    const words: Beside = {
      letter: (it) => (said(it) ? sizeOf(said(it), REF_SIZE) : undefined),
      name: (it) => ('ways' in it ? sizeOf(it.name, 6.4) : undefined),
    }
    const sides = letterSides(l, mine.points, mine.boards, sym / k, words)
    const blots: Blot[] = [
      ...blotsOf(b, l, mine.points, mine.boards, sym / k, { ...words, sides }),
      ...wires.map((x) => ({ of: x.of, pts: x.pts, r: 0.3 / k, cost: 1 })),
    ]
    blots.push(...kit.map((a): Blot => ({ of: a, pts: footprint(a), r: 0, closed: true, cost: 10 })))
    const kitNames = kit.flatMap((a) => {
      const foot = bbox(footprint(a))
      const is = onOrBy(l, a, [foot.maxX - foot.minX, foot.maxY - foot.minY], sizeOf(a.name, REF_SIZE), 0.6 / k, blots)
      if (is) blots.push({ of: a, pts: is.pts, r: 0, closed: true, cost: 6 })
      return is ? [{ a, at: { ...is.at, x: is.at.x * k, y: is.at.y * k } }] : []
    })
    const NAMES = NAME_SIZES.map(lettering)
    /** A name where it was found a place, over whatever is there: in heavy letters, or in grey ones for what is only the setting. */
    const name = (is: NameAt | null, grey?: RGB) => {
      for (const row of is ? rowsOf(is, is.t.size, is.t.sub) : []) {
        const c = at({ x: is!.x, y: row.y })
        draw.text(T(row.text), c.x, c.y, { size: (row.size * k) / PT, bold: !row.sub && !grey, colour: grey ?? (row.sub ? MUTED : INK), align: 'center', halo: !grey })
      }
    }

    if (grounds) {
      // each piece of the garden in a tint of its own, with the edge of it, its steps and which way it climbs
      const land = (p.ground ?? []).map((g) => ({ ...g, pts: g.pts.map((q) => fromSite(b, q)) }))
      const t = lettering(6.5)
      const line = (qs: Vec2[], width: number, stroke = MUTED) => draw.poly(all(qs), { stroke, width }, false)
      for (const g of land) {
        const { color: usual, thick = 0.1 } = GROUND_KIND[g.kind]
        const color = tints(g.look) ?? usual
        if (isLine(g)) {
          doc.setLineCap(g.kind === 'hedge' ? 'round' : 'butt')
          line(g.pts, Math.max(g.kind === 'hedge' ? 1.4 : 0.5, thick * k), rgbOf(color, g.kind === 'hedge' ? 0.55 : 0.85))
          if (g.kind === 'fence') for (const q of all(g.pts)) draw.poly(around(q, 0.55, 0.55), { fill: rgbOf(color) })
        } else if (g.pts.length > 2) {
          draw.poly(all(g.pts), { stroke: FAINT, width: 0.2, fill: rgbOf(color), solid: 0.32 })
          if (!slopes(g)) continue
          doc.setLineCap('butt')
          if (g.kind === 'steps') for (const x of risers(g)) line(x, 0.15, FAINT)
          if (!roomy(g, t.size)) continue
          const { a, e, head } = climbOf(g, t.size)
          for (const x of [[a, e], head]) line(x, 0.3)
        }
      }
      for (const r of p.roads ?? []) {
        doc.setLineCap('butt')
        const laid = tints(r.look)
        if (r.kind === 'parking') draw.poly(r.pts.map(site), { stroke: FAINT, width: 0.2, fill: laid ? rgbOf(laid) : FAINT, solid: laid ? 0.32 : 0.18 })
        else draw.poly(r.pts.map(site), { stroke: laid ? rgbOf(laid, 0.32) : [224, 227, 232], width: Math.max(0.6, r.width * k) }, false)
        if (!r.pts.length) continue
        const on = (r.kind === 'parking' ? r.pts : straight(r)).map((q) => fromSite(b, q))
        const is = placeName(on, r.name, undefined, [t], blots)
        // a path narrower than its name has the whole of it across the middle, sooner than half of it
        name(is && !is.lines.some((x) => x.endsWith('…')) ? is : r.kind === 'parking' ? null : { ...centroid(on), lines: [r.name], t }, MUTED)
      }
      for (const x of p.buildings)
        if (!x.grounds && x.levels[0]) {
          for (const r of x.levels[0].rooms) if (!r.open) draw.poly(r.poly.map((q) => site(toSite(x, q))), { fill: FAINT, solid: 0.3, stroke: WALL, width: 0.35 })
        }
      const stood = p.buildings.flatMap((x) => (x.grounds ? [] : buildingFootprint(x).map((r) => r.map((q) => fromSite(b, toSite(x, q))))))
      for (const x of gardenNames(land, stood, t, blots).values()) name(x, MUTED)
    }

    // spaces with no walls of their own, then the walls with their doors and windows let into them
    for (const r of l.rooms) if (r.open || r.source === 'zone') draw.poly(all(r.poly), r.source === 'zone' && r.tint ? { stroke: onPaper(r.tint), width: 0.4, dash: [2.4, 1.3], fill: rgbOf(r.tint), solid: 0.07 } : { stroke: FAINT, width: 0.2, dash: [1.4, 1] })
    if (l.attic) {
      const lines = atticLines(b, l, 1.5)
      for (const [a, c] of lines.ridges) {
        draw.poly(all([a, c]), { stroke: FAINT, width: 0.25, dash: [3, 1, 0.6, 1] }, false)
        blots.push({ of: a, pts: [a, c], r: 0.3 / k, cost: 1 })
      }
      for (const [a, c] of lines.head) draw.poly(all([a, c]), { stroke: FAINT, width: 0.2, dash: [1, 1] }, false)
      const inWay = roofForm(b)?.holes.filter((h) => l.roofWindows?.some((w) => w.id === h.id)).map((h) => h.foot)
      for (const x of headTags(lines.head, 18 / k, 2.4 / k, inWay)) {
        draw.text('1.5 m headroom', at(x.at).x, at(x.at).y, { size: 5.6, colour: MUTED, align: 'center', up: x.up })
        const [dx, dy] = x.up ? [0, 8 / k] : [8 / k, 0]
        blots.push({ of: x, pts: [{ x: x.at.x - dx, y: x.at.y - dy }, { x: x.at.x + dx, y: x.at.y + dy }], r: 1.4 / k, cost: 6 })
      }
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
    // what stands about in the rooms, under all that the drawing is for
    if (things.length) {
      doc.setLineCap('butt')
      doc.setLineJoin('round')
      for (const x of things) thing(x, at, k)
    }
    for (const a of kit) draw.poly(all(footprint(a)), { stroke: MUTED, width: 0.18, fill: [255, 255, 255] })
    doc.setLineCap('square')
    const walls = levelWalls(l)
    // walls of glass, as a window is drawn but all the way along: under the others, that they stop against
    for (const g of glassRuns(walls)) {
      const wide = Math.max(0.9, g.t * k)
      draw.poly(all(g.pts), { stroke: WALL, width: wide }, g.closed)
      draw.poly(all(g.pts), { stroke: [255, 255, 255], width: wide - 0.4 }, g.closed)
      draw.poly(all(g.pts), { stroke: WALL, width: 0.15 }, g.closed)
    }
    doc.setLineCap('square')
    for (const w of wallsDrawn(l)) if (!w.make) draw.poly(all([w.a, w.b]), { stroke: WALL, width: Math.max(0.35, w.thickness * k) }, false)
    doc.setLineCap('butt')
    const up = overheadOf(b, l)
    for (const pts of up?.lines ?? []) draw.poly(all(pts), { stroke: FAINT, width: 0.2, dash: [1.4, 1] })
    for (const a of [...parts].sort((x, y) => x.h - y.h)) {
      const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
      for (const x of builtLines(a)) {
        const pen =
          x.as === 'solid' ? { fill: WALL } : x.as === 'block' ? { stroke: WALL, width: 0.2, fill: [255, 255, 255] as [number, number, number] } : x.as === 'face' ? { stroke: WALL, width: 0.5 } : x.as === 'over' ? { stroke: FAINT, width: 0.2, dash: [1.4, 1] } : { stroke: FAINT, width: 0.12 }
        draw.poly(x.pts.map(([i, j]) => at({ x: a.x + i * c - j * s, y: a.y + i * s + j * c })), pen, !x.open)
      }
    }
    for (const q of up?.posts ?? []) draw.poly(all([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: q.x + (i * POST) / 2, y: q.y + (j * POST) / 2 }))), { fill: WALL })
    for (const op of l.openings) {
      const dir = { x: Math.cos(op.angle), y: Math.sin(op.angle) }
      const nor = { x: -dir.y, y: dir.x }
      const q = (u: number, w: number) => at({ x: op.x + dir.x * u + nor.x * w, y: op.y + dir.y * u + nor.y * w })
      const h = op.width / 2
      const t = Math.max(0.14, throughWall(walls, op) / 2 + 0.01)
      draw.poly([q(-h, -t), q(h, -t), q(h, t), q(-h, t)], { fill: [255, 255, 255] })
      // a window is as deep as its frame, but for one that stands out from the face of the wall
      const marks = doorMarks(op, op.kind === 'window' && !roundOf(op).length ? 0.07 : t, sideOut(walls, op))
      if (marks)
        for (const m of marks) {
          const pen = { ...(m.as === 'leaf' ? { stroke: WALL, width: 0.35 } : m.as === 'edge' ? { stroke: WALL, width: 0.18 } : { stroke: FAINT, width: 0.18, ...(m.as === 'over' ? { dash: [1.2, 0.9] } : {}) }), ...(m.glass ? { fill: [255, 255, 255] as RGB } : {}) }
          const pts = m.pts.map((x) => q(x.x, x.y))
          if (!m.round) draw.poly(pts, pen, !!m.shut)
          else {
            // a quarter of the way round, as near as a curve comes to it
            const [c, [a, b]] = [q(m.round.x, m.round.y), pts]
            const towards = (x: Vec2, y: Vec2) => ({ x: x.x + (y.x - c.x) * 0.5523, y: x.y + (y.y - c.y) * 0.5523 })
            draw.path([{ t: 'M', p: a }, { t: 'C', a: towards(a, b), b: towards(b, a), p: b }], pen)
          }
        }
      else if (op.kind === 'window') {
        draw.poly([q(-h, -0.07), q(h, -0.07), q(h, 0.07), q(-h, 0.07)], { stroke: WALL, width: 0.2 })
        draw.poly([q(-h, 0), q(h, 0)], { stroke: WALL, width: 0.15 }, false)
      } else if (op.kind === 'door') {
        for (const { end, long } of hungOn(op)) {
          const c = 0.5523 * long
          // from the hinge along the doorway, and out into whichever room it opens into
          const d = (u: number, w: number) => q(end * (h - u), op.swing ? -w : w)
          draw.poly([d(0, 0), d(0, long)], { stroke: WALL, width: 0.35 }, false)
          draw.path([{ t: 'M', p: d(0, long) }, { t: 'C', a: d(c, long), b: d(long, c), p: d(long, 0) }], { stroke: FAINT, width: 0.18 })
        }
      }
    }
    const below = levelBelow(b, l)
    for (const [lv, down] of [...(below && !sideAttic(l) ? [[below, true] as const] : []), [l, false] as const])
      for (const st of lv.stairs ?? []) {
        const lay = stairLayout(st, stairCount(st, stairRise(b, lv, st)))
        // from above, as much of them as can be seen through the opening
        const well = down ? wellOf(b, lv, st) : lay.outline
        if (!well) continue
        for (const t of down ? stepsIn(lay, well) : lay.treads.map((x) => x.poly)) draw.poly(all(t), { stroke: FAINT, width: 0.15, ...(down ? { dash: [1, 0.8] } : {}) })
        draw.poly(all(well), { stroke: MUTED, width: 0.25, ...(down ? { dash: [1.4, 1] } : {}) })
        const c = at(lay.path[down ? lay.path.length - 1 : 0])
        draw.text(down ? 'DN' : 'UP', c.x, c.y, { size: 6, bold: true, colour: MUTED, align: 'center', halo: true })
      }

    doc.setLineCap('round')
    doc.setLineJoin('round')
    for (const x of wires) {
      const pts = x.pts.map(at).filter((q, i, all) => !i || Math.hypot(q.x - all[i - 1].x, q.y - all[i - 1].y) > 0.05)
      wire(pts, onPaper(x.c.color), x.three, x.toSwitch)
    }

    // items, stood against the wall as they are on the screen, with what each is known by beside it
    for (const pt of mine.points) {
      const c = circuits.get(pt.circuitId ?? '')
      const tint = c ? onPaper(c.color) : quote ? INK : MUTED
      const off = offWall(pt.kind, pt.angle, sym / k, faceOut(l, pt))
      const q = at({ x: pt.x + off.x, y: pt.y + off.y })
      if (isCeilingFan(pt.kind)) draw.path(ring(q.x, q.y, FAN_SWEEP * k), { stroke: tint, width: 0.15, dash: [1.2, 1] })
      draw.symbol(PointSymbol({ kind: pt.kind, color: c?.color ?? '#5f6976', turn: turnOf(pt.kind, pt.angle), way: ways.get(pt.id) }), chain(shift(q.x, q.y), grow(sym)), sym, tint)
      if (said(pt)) draw.beside(T(said(pt)), q, letterAt(pt.kind, pt.angle, sym, sides.get(pt.id)), { size: REF_SIZE, bold: true, colour: tint, halo: true })
    }
    for (const bd of mine.boards) {
      const off = boardOff(bd, sym / k, faceOut(l, bd))
      const q = at({ x: bd.x + off.x, y: bd.y + off.y })
      const pillar = bd.kind === 'feeder-pillar'
      draw.symbol(BoardSymbol({ color: '#16202c', pillar }), chain(shift(q.x, q.y), turn(pillar ? 0 : bd.angle - Math.PI / 2), grow(sym)), sym, INK)
      draw.beside(T(bd.name), q, boardWords(bd, sym), { size: 6.4, bold: true, halo: true })
    }
    for (const { a, at: by } of kitNames) draw.beside(T(a.name), at(a), by, { size: REF_SIZE, bold: true, colour: MUTED, halo: true })

    says.forEach((x, i) => {
      const q = at(x)
      ringed(i + 1, q.x, q.y, 1.9)
    })

    // a cable that goes off to another building says which, as that is on a sheet of its own
    const told: { to: string; q: Vec2 }[] = []
    for (const x of wires) {
      if (!x.to) continue
      const run = x.pts.map(at)
      const { q, from } = lastSeen(x.to.back ? run.reverse() : run, inside)
      if (told.some((y) => y.to === x.to!.name && Math.hypot(y.q.x - q.x, y.q.y - q.y) < 9)) continue
      told.push({ to: x.to.name, q })
      // over the end of it, or under where it comes from above
      draw.text(T(`To ${x.to.name}`), q.x, q.y + (q.y - from.y > 1 ? 2.9 : -1.3), { size: REF_SIZE, bold: true, colour: onPaper(x.c.color), align: q.x < room.x + room.w / 2 ? 'left' : 'right', halo: true })
    }

    // the names last, where they are clear of all of it
    if (grounds) {
      for (const x of p.buildings)
        if (!x.grounds && x.levels[0]) {
          const biggest = x.levels[0].rooms.filter((r) => !r.open).sort((r, q) => Math.abs(polyArea(q.poly)) - Math.abs(polyArea(r.poly)))[0]
          if (biggest) name(placeName(biggest.poly.map((q) => fromSite(b, toSite(x, q))), x.name, undefined, NAMES, blots))
        }
    } else {
      const size = (r: Room) => {
        const rb = bbox(r.poly)
        const area = Math.abs(polyArea(r.poly))
        const square = area > (rb.maxX - rb.minX) * (rb.maxY - rb.minY) * 0.995
        return square ? `${(rb.maxX - rb.minX).toFixed(2)} × ${(rb.maxY - rb.minY).toFixed(2)} m` : `${floorArea(l, r).toFixed(1)} m²`
      }
      for (const x of roomNames(l.rooms, (r) => (o.sizes ? size(r) : undefined), NAMES, blots).values()) name(x)
    }
    doc.restoreGraphicsState()

    // the column down the side, with what is on this sheet and nothing else, and the block under it
    const cx = W - EDGE - side
    const top = H - EDGE - tall
    doc.setLineCap('butt')
    doc.setLineDashPattern([], 0)
    doc.setDrawColor(...WALL)
    doc.setFillColor(255, 255, 255)
    doc.setLineWidth(0.35)
    if (rows.length) {
      doc.rect(cx, EDGE, side, H - 2 * EDGE, 'FD')
      column(cx, EDGE + 6, top - 3, rows, used)
    }
    doc.setDrawColor(...WALL)
    doc.setLineWidth(0.35)
    doc.setLineDashPattern([], 0)
    doc.rect(cx, top, side, tall, rows.length ? 'S' : 'FD')
    block(`1:${scale} at ${o.paper.toUpperCase()}`).draw(cx, top)
    doc.setDrawColor(...WALL)
    doc.setLineWidth(0.35)
    doc.rect(sheet.x, sheet.y, sheet.w, sheet.h)

    // a bar to measure against, whatever size it ends up printed at, in a corner clear of the plan
    const unit = [0.5, 1, 2, 5, 10, 20, 50, 100].find((u) => u * k >= 16) ?? 200
    const long = unit * k
    const [p0, p1] = [at({ x: bb.minX, y: bb.minY }), at({ x: bb.maxX, y: bb.maxY })]
    const right = (rows.length ? beside : sheet).x + (rows.length ? beside : sheet).w - 5 - long
    const corners = [[EDGE + 5, H - EDGE - 5], [EDGE + 5, EDGE + 8], [right, EDGE + 8], ...(rows.length ? [[right, H - EDGE - 5]] : [])]
    const [bx, by] = corners.find(([x, y]) => x > p1.x + 4 || x + long < p0.x - 4 || y - 5 > p1.y + 3 || y + 2 < p0.y - 3) ?? corners[0]
    doc.setLineCap('butt')
    draw.poly([{ x: bx, y: by }, { x: bx + long, y: by }], { stroke: INK, width: 0.3 }, false)
    for (const x of [bx, bx + long]) draw.poly([{ x, y: by - 1.2 }, { x, y: by + 1.2 }], { stroke: INK, width: 0.3 }, false)
    draw.text(T(`${unit} m`), bx + long / 2, by - 1.2, { size: 6.4, align: 'center', halo: true })
  })
  if (!quote) doc.setProperties({ title: `Drawings — ${p.name}`, creator: 'EProject' })
  return doc
}
