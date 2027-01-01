// The boxes of a part, on paper. What a box is called stands on a grey ground at the left of it, and what was filled in on white
// straight after that, with its unit, in one ruled cell: so a reading is never nearer to another label than to its own. Boxes that
// belong together (groups.ts) are in lines of their own, with the name of the group at the left of them and a heavier rule over and
// under. Only what is long, such as what was found or agreed, has its label over it, and the whole width to itself.

import { INK, type RGB } from '../print/kit'
import type { Grouped } from './groups'
import { GROUP, held, LABEL, lineH, M, parted, RULE, SOFT, type Page } from './pagePdf'
import type { FieldDef } from './schema'
import { columnWidths } from './tablePdf'

/** How wide the names of the groups are, and the label that a line begins with. */
export const COL = 36
const PAD = 1.5
const NAMES = 7
const SAYS = 9
/** How tall a line is at the least, and one that is to be written on with a pen. */
const LINE = 6.3
/** How wide a label may be before it is set on two lines rather than one, and how wide it may be at the most. */
const WIDE = 60
const FAR = 74
const BY_HAND = 8

export interface Said {
  text: string
  /** What it is measured in, for an empty box that is to be written in. */
  unit?: string
  colour?: RGB
  bold?: boolean
}
interface Cell {
  f: Pick<FieldDef, 'id' | 'type'>
  x: number
  w: number
  /** How much of that its label has, unless that stands over it. */
  lw: number
  says: string
  label: string[]
  val: string[]
  size: number
  said: Said
}
export interface Row {
  cells: Cell[]
  h: number
  /** The labels are over what they are of, and take this much. */
  over?: number
}
export interface Block {
  name?: string[]
  rows: Row[]
  h: number
}

const tall = (rows: readonly { h: number }[]) => rows.reduce((n, r) => n + r.h, 0)

/** What a box is called, in lines no wider than this: broken between words, after a stroke that joins two of them, and after a hyphen in one that is too long for a line. */
function folds(page: Page, text: string, width: number): string[] {
  const out = ['']
  const wide = (x: string) => page.doc.getTextWidth(x)
  for (const [, gap, word] of held(text).matchAll(/( *)([^ /]+\/?|\/)/g))
    for (const [i, part] of (wide(word) > width ? word.split(/(?<=-)/) : [word]).entries()) {
      const line = out[out.length - 1]
      const on = line + (line && gap && !i ? ' ' : '') + part
      if (!line || wide(on) <= width + 0.05) out[out.length - 1] = on
      else out.push(part)
    }
  return out.map(parted)
}
/** The same on so many lines and no wider than that takes, where it goes into `most` at all without a word of it being broken. */
function labelled(page: Page, text: string, most: number, lines: number, size = NAMES): { w: number; lines: string[] } | undefined {
  page.font(size)
  const width = (x: string) => page.doc.getTextWidth(x)
  const made = (w: number) => ({ w: w + 2 * PAD + 0.2, lines: folds(page, text, w) })
  const all = width(text)
  const room = most - 2 * PAD
  if (lines === 1) return all <= room ? made(all) : undefined
  // no narrower than the longest word of it
  let low = Math.max(...held(text).split(/(?<=\/)| /).map((x) => width(parted(x))))
  let high = Math.min(all, room)
  const fits = (w: number) => folds(page, text, w).length <= lines
  if (low > room || !fits(high)) return undefined
  if (fits(low)) return made(low)
  while (high - low > 0.4) {
    const mid = (low + high) / 2
    if (fits(mid)) high = mid
    else low = mid
  }
  return made(high)
}

/** What is in a box, in the lines that it takes: one long word, such as an email address, is set a little smaller and not broken in two. */
function written(page: Page, text: string, room: number, bold = false): { val: string[]; size: number } {
  if (!text) return { val: [], size: SAYS }
  page.font(SAYS, bold)
  const longest = Math.max(...text.split(/\s+/).map((x) => page.doc.getTextWidth(page.T(x))))
  const over = longest / room
  // a few words that are only just too long for a line go on one as well
  const all = page.doc.getTextWidth(page.T(text)) / room
  const size = over > 1 && over < 1.6 ? SAYS / over : !text.includes('\n') && all > 1 && all < 1.14 ? SAYS / all : SAYS
  page.font(size - 0.02, bold)
  return { val: text.split('\n').flatMap((t) => page.wrapWell(page.T(t), room)), size: size - 0.02 }
}

/** Every box of a part, worked out without drawing any of it. `byHand`: it is printed to be filled in with a pen. */
export function layBoxes(page: Page, groups: readonly Grouped[], says: (f: FieldDef) => Said | undefined, byHand = false): Block[] {
  const full = page.full()
  const least = byHand ? BY_HAND : LINE
  const long = (f: FieldDef) => f.type === 'area' && !/address/i.test(f.id)
  const blocks = groups.flatMap((g): Block[] => {
    const [at, room] = g.name ? [COL, full - COL] : [0, full]
    const has = g.boxes.flatMap((b) => {
      const said = says(b.f)
      return said ? [{ ...b, said }] : []
    })
    if (!has.length) return []
    const lines: (typeof has)[] = [[]]
    for (const b of has) {
      if (lines.at(-1)!.reduce((n, x) => n + Math.min(12, x.w), 0) + Math.min(12, b.w) > 12) lines.push([])
      lines.at(-1)!.push(b)
    }
    const rows = lines.map((line): Row => {
      const all = line.reduce((n, b) => n + Math.min(12, b.w), 0)
      let x = M + at
      const cells = line.map((b, i): Cell => {
        const w = (room * Math.min(12, b.w)) / all
        const label = page.T(b.says)
        const cell = { f: b.f, x, w, said: b.said, says: label }
        x += w
        if (!label) return { ...cell, lw: 0, label: [], ...written(page, b.said.text, w - 2 * PAD, b.said.bold) }
        // the first one of a line that is in no group has its label as wide as the names of the groups are, so that they all begin in one place
        const first = !g.name && !i && w > COL + 16
        const tries = [...(first ? [1, 2, 3].flatMap((n) => labelled(page, label, COL, n) ?? []).map((it) => ({ ...it, w: COL })) : []), ...[1, 2, 3, 4].flatMap((n) => labelled(page, label, w * (n > 2 ? 0.62 : 0.56), n) ?? [])]
        if (!tries.length) {
          page.font(NAMES)
          tries.push({ w: w * 0.62, lines: folds(page, label, w * 0.62 - 2 * PAD) })
        }
        const ways = tries.map((t) => {
          const v = written(page, b.said.text, w - t.w - 2 * PAD, b.said.bold)
          return { t, v, h: Math.max(t.lines.length * lineH(NAMES), v.val.length * lineH(v.size)) }
        })
        // as low as it can be, and no wider than it need be for that: a long one on one line would push what it is of to the far side of the page
        const cost = (x: (typeof ways)[number]) => Math.max(least - 1.7, x.h) + Math.max(0, x.t.w - WIDE) * 0.08
        const best = ways.reduce((a, c) => (cost(c) < cost(a) - 0.05 ? c : a))
        return { ...cell, lw: best.t.w, label: best.t.lines, ...best.v }
      })
      // what is long has its label over it, and so has whatever stands beside it. So has one whose label would push it to the far side of the page
      if (line.some((b, i) => long(b.f) && (cells[i].label.length > 3 || cells[i].val.length > 4 || cells[i].lw > FAR))) {
        for (const c of cells) {
          page.font(NAMES)
          Object.assign(c, { lw: 0, label: page.wrapWell(c.says, c.w - 2 * PAD) }, written(page, c.said.text, c.w - 2 * PAD, c.said.bold))
        }
        const over = Math.max(...cells.map((c) => c.label.length)) * lineH(NAMES) + 1.5
        const room = Math.max(...cells.map((c, i) => Math.max(long(line[i].f) && byHand ? 3 : 1, c.val.length) * lineH(SAYS)))
        return { cells, over, h: over + Math.max(room + 2.4, least) }
      }
      const h = Math.max(least, ...cells.map((c, i) => Math.max(c.label.length * lineH(NAMES) + 1.7, Math.max(long(line[i].f) && byHand ? 2.6 : 0, c.val.length) * lineH(c.size) + 2.5)))
      return { cells, h }
    })
    page.font(7.4, true)
    const name = g.name ? folds(page, page.T(g.name), COL - 2 * PAD - 0.6) : undefined
    // the name of a group of one line may be taller than the line is
    const short = (name ? name.length * lineH(7.4) + 2 : 0) - tall(rows)
    if (short > 0) for (const r of rows) r.h += short / rows.length
    return [{ name, rows, h: tall(rows) }]
  })
  evenly(page, blocks)
  return blocks
}

/** Boxes that stand under each other and are as wide as each other have their labels as wide as each other too, wherever none of them gets any taller for it, and none has what is in it a long way from what it is called. */
function evenly(page: Page, blocks: readonly Block[]): void {
  const at = new Map<string, { c: Cell; r: Row }[]>()
  for (const b of blocks) for (const r of b.rows) if (!r.over) for (const c of r.cells) if (c.lw) {
    const key = `${c.x.toFixed(1)} ${c.w.toFixed(1)}`
    at.set(key, [...(at.get(key) ?? []), { c, r }])
  }
  for (const those of at.values()) {
    const w = Math.max(0, ...those.map(({ c }) => c.lw).filter((x) => x <= FAR))
    for (const { c, r } of those) {
      if (c.lw >= w) continue
      const v = written(page, c.said.text, c.w - w - 2 * PAD, c.said.bold)
      if (v.val.length > c.val.length || v.size < c.size - 0.05 || v.val.length * lineH(v.size) + 2.4 > r.h) continue
      page.font(NAMES)
      const label = folds(page, c.says, w - 2 * PAD)
      if (label.length <= c.label.length) Object.assign(c, { lw: w, label }, v)
    }
  }
}

export const heightOf = (blocks: readonly Block[]): number => tall(blocks)
/** A group is not parted over two pages unless it is taller than this. */
const WHOLE = 64
/** How much of a part has to be on the page with the bar that is over it: a few lines of boxes, and not one or two by themselves at the foot. */
const ENOUGH = 24
export function startOf(blocks: readonly Block[]): number {
  let h = 0
  for (const b of blocks)
    for (const r of b.name && b.h <= WHOLE ? [b] : b.rows) {
      h += Math.min(r.h, r === b ? WHOLE : 44)
      if (h >= ENOUGH) return h
    }
  return h
}

/** Draw them. `after`: how much room the last of them has to have under it on its page. */
export function drawBoxes(page: Page, blocks: readonly Block[], after = 0): void {
  const { doc, font } = page
  const room = page.bottom() - page.top() - 7

  const cellAt = (c: Cell, r: Row, y: number, h: number, from = 0, to = Infinity) => {
    const label = from ? [...c.label.slice(0, -1), `${c.label.at(-1) ?? ''} (continued)`.trim()] : c.label
    const val = c.val.slice(from, to)
    const write = (x: number, y: number, w: number, h: number) => {
      if (val.length) {
        font(c.size, c.said.bold, c.said.colour ?? INK)
        const top = r.over === undefined ? y + (h - val.length * lineH(c.size)) / 2 : y + 1
        doc.text(val, x + PAD, top + c.size * 0.3528 * 0.98, { lineHeightFactor: 1.22 })
      } else if (c.said.unit) {
        // the unit is there already, for whoever writes the figure in
        font(8, false, SOFT)
        doc.text(page.T(c.said.unit), x + w - PAD, y + h / 2 + 8 * 0.126, { align: 'right' })
      }
    }
    const name = (x: number, y: number, h: number) => {
      font(NAMES, false, SOFT)
      doc.text(label, x + PAD, y + (h - label.length * lineH(NAMES)) / 2 + NAMES * 0.3528 * 0.98, { lineHeightFactor: 1.22 })
    }
    if (r.over !== undefined) {
      page.cell(c.x, y, c.w, r.over, LABEL)
      name(c.x, y, r.over)
      page.cell(c.x, y + r.over, c.w, h - r.over)
      write(c.x, y + r.over, c.w, h - r.over)
      return
    }
    if (c.lw) {
      page.cell(c.x, y, c.lw, h, LABEL)
      name(c.x, y, h)
    }
    page.cell(c.x + c.lw, y, c.w - c.lw, h)
    write(c.x + c.lw, y, c.w - c.lw, h)
  }
  /** A line of them, or as much of what is in it as goes on this page. */
  const draw = (r: Row, h = r.h, from?: number, to?: number) => {
    for (const c of r.cells) cellAt(c, r, page.y, h, from, to)
    page.y += h
  }
  const named = (b: Block, h: number, again = false) => {
    if (!b.name) return
    page.cell(M, page.y, COL, h, GROUP)
    font(7.4, true, INK)
    const words = again ? [...b.name.slice(0, -1), `${b.name.at(-1)}`] : b.name
    doc.text(words, M + PAD, page.y + (h - words.length * lineH(7.4)) / 2 + 7.4 * 0.3528 * 0.98, { lineHeightFactor: 1.22 })
  }

  for (const [i, b] of blocks.entries()) {
    const last = i === blocks.length - 1
    const one = !!b.name && b.h <= WHOLE
    if (one) page.ensure(b.h + (last ? after : 0))
    // it is parted from what is over it, unless that is the bar of the part itself
    const parts = (b.name || blocks[i - 1]?.name) && i > 0
    let from = page.y
    let on = doc.getNumberOfPages()
    for (const [k, r] of b.rows.entries()) {
      const end = last && k === b.rows.length - 1 ? after : 0
      if (r.h > room) {
        pour(r)
        continue
      }
      // what comes straight after the last of them is on the same page as that, where there is room for both on one
      if (!one) page.ensure(r.h + (r.h + end <= room ? end : 0))
      if (doc.getNumberOfPages() > on) [from, on] = [page.y, doc.getNumberOfPages()]
      if (b.name && (k === 0 || page.y === from)) {
        const rest = b.rows.slice(k)
        let h = 0
        for (const x of rest) {
          if (h && page.y + h + x.h > page.bottom()) break
          h += x.h
        }
        named(b, h, k > 0)
      }
      draw(r)
    }
    if (parts && on === doc.getNumberOfPages()) page.rule(from)
  }

  /** More than a page of writing: it runs on from page to page, a boxful at a time. */
  function pour(r: Row) {
    const lines = Math.max(...r.cells.map((c) => c.val.length))
    const head = (r.over ?? 0) + 2.4
    for (let from = 0; from < lines; ) {
      let n = Math.floor((page.bottom() - page.y - head) / lineH(SAYS))
      if (n < Math.min(4, lines - from)) {
        page.newPage()
        n = Math.floor((page.bottom() - page.y - head) / lineH(SAYS))
      }
      n = Math.min(n, lines - from)
      draw(r, head + n * lineH(SAYS), from, from + n)
      from += n
      if (from < lines) page.newPage()
    }
  }
}

/** One line of boxes that is as tall as it is told to be, such as those about a board. What does not go in there is set smaller. */
export interface Strip {
  name?: string
  /** `share`: how much of the line it has beside the others, as far as what is in them lets it. */
  boxes: { id?: string; label: string; value: string; unit?: string; share: number }[]
}
const SMALL = 6.5

/** What a box of one is called: a short one on one line, and what has more to it on two. */
const stripLabel = (page: Page, text: string) => labelled(page, page.T(text), 13 + 2 * PAD, 1, SMALL) ?? labelled(page, page.T(text), 90, 2, SMALL)!
/** How wide the labels of several lines of boxes are, for all of them to be as wide as each other. */
export const stripLabels = (page: Page, labels: readonly string[]): number => Math.max(...labels.map((x) => stripLabel(page, x).w))

/** `x` and `w`: where it is, for one that does not go all the way across. `alike`: every box of it is as wide as the next, with a label as wide as this. */
export function drawStrip(page: Page, groups: readonly Strip[], h: number, x = M, w = page.full(), alike = 0): void {
  const { doc, font, T, y } = page
  const names = groups.map((g) => {
    if (!g.name) return undefined
    font(7, true)
    const words = T(g.name).split(' ')
    const lines = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words
    return { lines, w: Math.max(...lines.map((l) => doc.getTextWidth(l))) + 2 * PAD }
  })
  const boxes = groups.flatMap((g) => g.boxes)
  const labels = boxes.map((b) => stripLabel(page, b.label))
  if (alike) for (const l of labels) l.w = alike
  const wide = (text: string, size: number, whole = true) => {
    font(size)
    return Math.max(0, ...(whole ? text.split('\n') : text.split(/\s+/)).map((t) => doc.getTextWidth(T(t)))) + 2 * PAD
  }
  const room = w - names.reduce((n, x) => n + (x?.w ?? 0), 0)
  const widths = alike
    ? boxes.map(() => room / boxes.length)
    : columnWidths(
        boxes.map((b) => b.share),
        boxes.map((b, i) => labels[i].w + Math.max(b.unit ? 11 : 8, Math.min(48, wide(b.value, 8.4)))),
        room,
        boxes.map((b, i) => labels[i].w + Math.max(7, Math.min(30, wide(b.value, 6.4, false)))),
      )
  let at = x
  let n = 0
  for (const [i, g] of groups.entries()) {
    const from = at
    const name = names[i]
    if (name) {
      page.cell(at, y, name.w, h, GROUP)
      font(7, true, INK)
      doc.text(name.lines, at + PAD, y + (h - name.lines.length * 2.75) / 2 + 2.3, { lineHeightFactor: 1.11 })
      at += name.w
    }
    for (const b of g.boxes) {
      const [l, all] = [labels[n], widths[n]]
      n++
      page.cell(at, y, l.w, h, LABEL)
      font(SMALL, false, SOFT)
      doc.text(l.lines, at + PAD, y + (h - l.lines.length * 2.6) / 2 + 2.15, { lineHeightFactor: 1.13 })
      page.cell(at + l.w, y, all - l.w, h)
      const has = all - l.w - 2 * PAD
      if (b.value) {
        let size = 8.4
        const lay = () => {
          font(size, false, INK)
          return b.value.split('\n').flatMap((t) => page.wrapWell(T(t), has))
        }
        let lines = lay()
        // smaller where it is one long word, or more than there is room for
        while (size > 5.2 && (lines.length * lineH(size) > h - 0.7 || b.value.split(/\s+/).some((t) => doc.getTextWidth(T(t)) > has + 0.1))) {
          size -= 0.2
          lines = lay()
        }
        doc.text(lines, at + l.w + PAD, y + (h - lines.length * lineH(size)) / 2 + size * 0.3528 * 0.98, { lineHeightFactor: 1.22 })
      } else if (b.unit) {
        font(7.6, false, SOFT)
        doc.text(T(b.unit), at + all - PAD, y + h / 2 + 7.6 * 0.126, { align: 'right' })
      }
      at += all
    }
    if (i) {
      page.pen(RULE, 0.4)
      doc.line(from, y, from, y + h)
    }
  }
  page.y = y + h
}
