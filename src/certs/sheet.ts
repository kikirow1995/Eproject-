// A page of a form made in EasyCert, taken apart by what is drawn on it: the grey panels with a blue bar on each, the white
// boxes to write in with what is written beside them, and the tables by the lines they are ruled with. Nothing in here knows
// one form from another, so every one of them comes apart the same way. Which box is which of ours is in theirs.ts.

export interface Word { s: string; x: number; y: number; w: number; size: number; tick?: true; cross?: true; up?: true }
export interface Spot { x: number; y: number; w: number; h: number }
export interface Pic extends Spot { get: () => Promise<{ data: string } | undefined> }
/** As `Drawn` in src/platform/pdf.ts gives it. */
export interface Page { w: number; h: number; words: Word[]; boxes: (Spot & { fill: string; line: boolean; edge?: string })[]; lines: (Spot & { ink: string })[]; pics: Pic[] }

/** One box to write in. `label`: what is written beside it, or over it. `lead`: the last line above it that is nobody's label. `pics`: the pictures in it, as a signature is one. */
export interface Answer extends Spot { label: string; side: 'left' | 'right' | 'over' | ''; under: string; lead: string; words: Word[]; pics: Pic[]; id: number }
/** One box of a table. `heads`: the headings over it, the widest first. `row`: what is printed on the same row. `over`: the last heading right across the table. */
export interface TableCell extends Spot { col: number; line: number; heads: string[]; row: string[]; over: string; words: Word[]; id: number }
/** One line of a table under its headings: what is printed on it, from the left, and the boxes in it to write in. A line with none of those is a heading in the list, or a note. */
export interface TableRow { line: number; said: string[]; cells: TableCell[] }
export interface Table extends Spot { cols: string[][]; lines: number; cells: TableCell[]; rows: TableRow[]; said: string[] }
/** A panel. `no` is the number in its yellow corner. `printed`: every line that is printed on it, whatever it is for, and how far down the page. `loose`: those of them that are nobody's label. */
export interface Panel extends Spot { no: string; title: string; answers: Answer[]; tables: Table[]; printed: { y: number; said: string }[]; loose: string[] }
/** `pics`: the pictures that are in no box, as a photo or a firm's sign is. */
export interface Sheet { title: string; /** The same words, block by block: a firm can have its name up there, beside what the page is called. */ blocks: string[]; panels: Panel[]; foot: string[]; lost: Word[]; pics: Pic[] }

const [WHITE, BLUE, GREY, YELLOW, BLACK, RULE] = [0xffffff, 0x0080ff, 0xe0e0e0, 0xffc90e, 0x000000, 0x7f7f7f]
/** Whether something is of that colour. A PDF keeps a colour as three short decimals, so the same one comes out a step or two apart from one program to the next. */
const is = (colour: string | undefined, of: number): boolean => {
  const n = parseInt((colour ?? '').slice(1), 16)
  return [16, 8, 0].every((k) => Math.abs(((n >> k) & 255) - ((of >> k) & 255)) <= 4)
}
const mid = (w: Word) => (w.up ? w.y - w.w / 2 : w.y - 0.3 * w.size)
const across = (w: Word) => (w.up ? w.x - 0.3 * w.size : w.x + w.w / 2)
const within = (b: Spot, w: Word) => across(w) > b.x - 1 && across(w) < b.x + b.w + 1 && mid(w) > b.y - 1 && mid(w) < b.y + b.h + 1
/** Writing that is longer than its box still starts in it. `off`: how far in from its left at most, as writing starts at the left of its own. */
const startsIn = (b: Spot, w: Word, off = b.w) => w.x > b.x - 1 && w.x < b.x + off && mid(w) > b.y - 1 && mid(w) < b.y + b.h + 1
const EDGE = 4.5
/** A figure stands in the middle of its box, or of what the unit after it leaves of that. One that is too long runs over both sides, so it starts before its box, or in the one before that. */
const hangs = (b: Spot, w: Word) => !w.up && w.x < b.x && w.w < b.w * 1.6 && within(b, w) && Math.abs(across(w) - b.x - b.w / 2) < b.w / 4
const holds = (o: Spot, b: Spot) => o.x <= b.x + 1 && o.y <= b.y + 1 && o.x + o.w >= b.x + b.w - 1 && o.y + o.h >= b.y + b.h - 1
const area = (b: Spot) => b.w * b.h
/** A picture belongs to the box that its middle is in, and may well run over the sides of it. One that is a lot bigger only lies over it. */
const inBox = (b: Spot, q: Spot) => q.w < b.w * 1.5 + 4 && q.h < b.h * 3 + 4 && q.x + q.w / 2 > b.x && q.x + q.w / 2 < b.x + b.w && q.y + q.h / 2 > b.y && q.y + q.h / 2 < b.y + b.h
const smallest = <T extends Spot>(list: readonly T[], has: (b: T) => boolean): T | undefined => list.filter(has).sort((a, b) => area(a) - area(b))[0]
export const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/ ([,.;)])/g, '$1').replace(/\( /g, '(').trim()

export function linesOf(words: readonly Word[]): Word[][] {
  const out: { at: number; words: Word[] }[] = []
  for (const w of [...words].sort((a, b) => mid(a) - mid(b))) {
    const last = out.at(-1)
    if (last && mid(w) - last.at < 4) last.words.push(w)
    else out.push({ at: mid(w), words: [w] })
  }
  return out.map((l) => l.words.sort((a, b) => a.x - b.x))
}
/** Words in the blocks that they stand in. What has a gap before it, or is well under the rest, is another. */
function blocksOf(words: readonly Word[]): Word[][] {
  const out: Word[][] = []
  for (const line of linesOf(words)) {
    const runs: Word[][] = []
    for (const w of line) {
      const last = runs.at(-1)?.at(-1)
      if (last && w.x - last.x - last.w < 24) runs.at(-1)!.push(w)
      else runs.push([w])
    }
    for (const run of runs) {
      const [from, to] = [run[0].x, run.at(-1)!.x + run.at(-1)!.w]
      const over = out.find((b) => b.some((w) => mid(run[0]) - mid(w) < 1.6 * w.size && w.x < to && w.x + w.w > from))
      if (over) over.push(...run)
      else out.push(run)
    }
  }
  return out
}
/** How wide the letters are that these forms are set in, in thousandths of their size. Any other is 556. */
const WIDTHS = new Map(
  ([[191, "'"], [222, 'ijl‘’'], [260, '|'], [278, ' !,./:;I[\\]ft·'], [333, '()-`r¹²³“”'], [334, '{}'], [355, '"'], [389, '*'], [400, '°'], [469, '^'], [500, 'Jcksvxyz'], [584, '+<=>~×±'], [611, 'FTZ'], [667, '&ABEKPSVXY'], [722, 'CDHNRUw'], [778, 'GOQ'], [833, 'Mm'], [834, '¼½¾'], [889, '%'], [944, 'W'], [1000, '—…'], [1015, '@']] as const)
    .flatMap(([n, all]) => [...all].map((c) => [c, n] as const)),
)
/** How wide some words are for their size, set in those letters. */
export const wide = (s: string): number => [...s].reduce((n, c) => n + (WIDTHS.get(c) ?? 556), 0) / 1000
/** Writing that stands on end is read from the left, one line after another. */
export const textOf = (words: readonly Word[]): string => {
  const up = words.filter((w) => w.up)
  if (up.length && up.length === words.length) return tidy([...up].sort((a, b) => (Math.abs(a.x - b.x) > 4 ? a.x - b.x : b.y - a.y)).map((w) => w.s).join(' '))
  return tidy(linesOf(words).map((l) => l.map((w) => (w.tick ? '✓' : w.s)).join(' ')).join(' '))
}

// ───────────────────────── tables, from the lines they are ruled with ─────────────────────────

const near = (all: readonly number[]): number[] => {
  const out: number[] = []
  for (const v of [...all].sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] > 1.6) out.push(v)
  return out
}
interface Ruled extends Spot { xs: number[]; ys: number[]; boxes: (Spot & { i0: number; i1: number; j0: number; j1: number })[] }
/** Lines that touch are one table. Where there is no line between two of its boxes they are one box, as a heading over three columns is. */
export function ruled(lines: Page['lines']): Ruled[] {
  const T = 1.6
  const ls = lines.filter((l) => is(l.ink, RULE) && (l.w < 1 || l.h < 1) && l.w + l.h > 3).map((l) => ({ x1: l.x, y1: l.y, x2: l.x + l.w, y2: l.y + l.h, v: l.w < 1 }))
  const root = ls.map((_, i) => i)
  const top = (r: number[], i: number) => {
    while (r[i] !== i) i = r[i] = r[r[i]]
    return i
  }
  for (let i = 0; i < ls.length; i++)
    for (let j = i + 1; j < ls.length; j++) {
      const [a, b] = [ls[i], ls[j]]
      if (a.x1 <= b.x2 + T && b.x1 <= a.x2 + T && a.y1 <= b.y2 + T && b.y1 <= a.y2 + T) root[top(root, i)] = top(root, j)
    }
  const by = new Map<number, typeof ls>()
  ls.forEach((l, i) => by.set(top(root, i), [...(by.get(top(root, i)) ?? []), l]))
  return [...by.values()].flatMap((g) => {
    const [vs, hs] = [g.filter((l) => l.v), g.filter((l) => !l.v)]
    const [xs, ys] = [near(vs.map((l) => l.x1)), near(hs.map((l) => l.y1))]
    const [nx, ny] = [xs.length - 1, ys.length - 1]
    if (nx < 1 || ny < 1) return []
    const V = (i: number, y: number) => vs.some((l) => Math.abs(l.x1 - xs[i]) <= T && l.y1 <= y && l.y2 >= y)
    const H = (j: number, x: number) => hs.some((l) => Math.abs(l.y1 - ys[j]) <= T && l.x1 <= x && l.x2 >= x)
    const one = Array.from({ length: nx * ny }, (_, i) => i)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const [cx, cy] = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2]
        if (i + 1 < nx && !V(i + 1, cy)) one[top(one, j * nx + i + 1)] = top(one, j * nx + i)
        if (j + 1 < ny && !H(j + 1, cx)) one[top(one, (j + 1) * nx + i)] = top(one, j * nx + i)
      }
    const boxes = new Map<number, { i0: number; i1: number; j0: number; j1: number }>()
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const r = top(one, j * nx + i)
        const c = boxes.get(r) ?? { i0: i, i1: i, j0: j, j1: j }
        boxes.set(r, { i0: Math.min(c.i0, i), i1: Math.max(c.i1, i), j0: Math.min(c.j0, j), j1: Math.max(c.j1, j) })
      }
    return [{ xs, ys, x: xs[0], y: ys[0], w: xs[nx] - xs[0], h: ys[ny] - ys[0], boxes: [...boxes.values()].map((c) => ({ ...c, x: xs[c.i0], y: ys[c.j0], w: xs[c.i1 + 1] - xs[c.i0], h: ys[c.j1 + 1] - ys[c.j0] })) }]
  })
}

// ───────────────────────── the page ─────────────────────────

export function sheetOf(p: Page): Sheet {
  let next = 0
  const black = (b: { edge?: string }) => !!b.edge && is(b.edge, BLACK)
  const white = p.boxes.filter((b) => (is(b.fill, WHITE) || is(b.fill, 0xf5f5f5)) && b.line && !black(b))
  const keys = p.boxes.filter((b) => is(b.fill, WHITE) && b.line && black(b))
  const [blue, corners] = [p.boxes.filter((b) => is(b.fill, BLUE)), p.boxes.filter((b) => is(b.fill, YELLOW))]
  const greys = p.boxes.filter((b) => is(b.fill, GREY) && b.line && (!b.edge || black(b)) && b.h > 20)
  const tables = ruled(p.lines)
  // a full stop by itself is a slip on the form
  const all = p.words.filter((w) => w.s.trim() !== '.')
  const taken = new Set<Word>()
  const take = (ws: Word[]) => (ws.forEach((w) => taken.add(w)), ws)
  // the boxes that are no part of a table: the paper of one is a white box too, and so may each of its own be
  const alone = white.filter((b) => !tables.some((t) => t.boxes.some((c) => holds(b, { x: c.x + 3, y: c.y + 3, w: Math.max(1, c.w - 6), h: Math.max(1, c.h - 6) }))))
  const said = new Map(alone.map((b) => [b, [] as Word[]]))
  const boxOf = new Map(all.filter((w) => !w.up).map((w) => [w, smallest(alone, (o) => startsIn(o, w, EDGE)) ?? smallest(alone, (o) => hangs(o, w)) ?? smallest(alone, (o) => startsIn(o, w))]))
  // more lines than a box has room for run on below it, over what is printed there or into the next box. They start where the
  // others do and are as big, one line further down, and are higher up than an answer of that next box would be, or right under it
  const inIt = new Map<Spot | undefined, Word[]>()
  const mark = (w: Word) => w.tick || w.cross
  for (const [w, b] of boxOf) if (!mark(w)) inIt.set(b, [...(inIt.get(b) ?? []), w])
  const written = (w: Word, b: Spot) => w.y - 0.72 * w.size > b.y + 0.5 && !inIt.get(b)!.some((o) => w.y - o.y > 1 && w.y - o.y < w.size * 0.9)
  const astray = [...boxOf].filter(([w, b]) => !mark(w) && !(b && written(w, b))).map(([w]) => w).sort((a, b) => a.y - b.y || a.x - b.x)
  for (const b of alone) {
    const mine = (inIt.get(b) ?? []).filter((w) => written(w, b)).sort((x, y) => x.y - y.y || x.x - y.x)
    if (!mine.length) continue
    const { x, w: long, size } = mine[0]
    // a little box has its lines in the middle of it, and any other at the left
    const inLine = (w: Word) => Math.abs(w.x - x) < 1 || (b.w < 40 && Math.abs(w.x + w.w / 2 - x - long / 2) < 2.5)
    const goesOn = (y: number) => astray.find((w) => !taken.has(w) && inLine(w) && Math.abs(w.size - size) < 0.3 && w.y - y > size && w.y - y < size * 1.3)
    for (let next = goesOn(mine[mine.length - 1].y); next; next = goesOn(next.y)) {
      let end = next.x
      for (const w of astray.filter((o) => Math.abs(o.y - next!.y) < 0.6 && Math.abs(o.size - size) < 0.3 && o.x >= next!.x)) {
        if (w.x - end > 12) break
        said.get(b)!.push(...take([w]))
        end = w.x + w.w
      }
    }
  }
  const panels = greys.map((g): Panel => {
    const bar = blue.find((b) => holds(g, b) || (b.x >= g.x - 2 && b.y >= g.y - 2 && b.x + b.w <= g.x + g.w + 2 && b.y < g.y + 14))
    const corner = corners.find((b) => b.x >= g.x - 2 && b.y >= g.y - 2 && b.x + b.w <= g.x + g.w + 2 && b.y + b.h <= g.y + g.h + 2)
    // the first box of a panel can lie half under its corner, and a tick in it is no part of the number there
    const on = all.filter((w) => !taken.has(w) && !mark(w) && within(g, w))
    const no = corner ? textOf(take(on.filter((w) => w.size > 11 && /^\s*\d+\s*[a-z]?\s*$/i.test(w.s) && within(corner, w)))) : ''
    const title = bar ? textOf(take(on.filter((w) => !taken.has(w) && within(bar, w)))) : ''
    return { x: g.x, y: g.y, w: g.w, h: g.h, no, title, answers: [], tables: [], printed: [], loose: [] }
  }).sort((a, b) => a.y - b.y || a.x - b.x)
  const home = (s: Spot) => smallest(panels, (q) => s.x + s.w / 2 > q.x && s.x + s.w / 2 < q.x + q.w && s.y + s.h / 2 > q.y && s.y + s.h / 2 < q.y + q.h)
  const nowhere: Panel = { x: 0, y: 0, w: p.w, h: p.h, no: '', title: '', answers: [], tables: [], printed: [], loose: [] }
  const headed = new Set(taken)

  for (const t of tables) {
    const words = new Map<Ruled['boxes'][number], Word[]>()
    for (const w of all) {
      if (taken.has(w) || !(within(t, w) || (!w.up && startsIn(t, w)))) continue
      // writing is in the wide columns, and may be longer than its own. A figure is in the narrow ones
      const starts = (off?: number) => (w.up ? undefined : t.boxes.find((c) => c.w >= 60 && startsIn(c, w, off)))
      const b = starts(EDGE) ?? t.boxes.find((c) => hangs(c, w)) ?? starts() ?? t.boxes.find((c) => within(c, w))
      if (b) words.set(b, [...(words.get(b) ?? []), w])
    }
    words.forEach((ws) => take(ws))
    const said = (c: Ruled['boxes'][number]) => textOf(words.get(c) ?? [])
    const open = (c: Ruled['boxes'][number]) => white.some((o) => holds(o, { x: c.x + 3, y: c.y + 3, w: Math.max(1, c.w - 6), h: Math.max(1, c.h - 6) }))
    const [asks, prints] = [t.boxes.filter(open), t.boxes.filter((c) => !open(c))]
    // what is printed right across it, under the first row, is a heading in the list or a note, and no heading of a column
    const wide = prints.filter((c) => c.j0 > 0 && c.i0 <= 1 && c.i1 === t.xs.length - 2 && c.i1 > c.i0)
    const from = Math.min(...asks.map((c) => c.j0), ...wide.map((c) => c.j0), t.ys.length)
    const heads = Array.from({ length: t.xs.length - 1 }, (_, i) => prints.filter((c) => c.j0 < from && c.i0 <= i && c.i1 >= i).sort((a, b) => a.j0 - b.j0).map(said).filter(Boolean))
    const cells = asks.sort((a, b) => a.j0 - b.j0 || a.i0 - b.i0).map((c): TableCell => {
      const over = prints.filter((q) => q.j0 >= from && q.j1 < c.j0 && q.i1 > q.i0 && q.i0 <= 1 && said(q)).sort((a, b) => b.j0 - a.j0)[0]
      return { x: c.x, y: c.y, w: c.w, h: c.h, col: c.i0, line: c.j0, heads: heads[c.i0], row: prints.filter((q) => q.j0 <= c.j0 && q.j1 >= c.j0 && q.i1 < c.i0).sort((a, b) => a.i0 - b.i0).map(said), over: over ? said(over) : '', words: words.get(c) ?? [], id: ++next }
    })
    const rows = t.ys.slice(from, -1).map((_, i): TableRow => ({ line: from + i, said: prints.filter((c) => c.j0 === from + i).sort((a, b) => a.i0 - b.i0).map(said).filter(Boolean), cells: cells.filter((c) => c.line === from + i) })).filter((q) => q.said.length || q.cells.length)
    ;(home(t) ?? nowhere).tables.push({ x: t.x, y: t.y, w: t.w, h: t.h, cols: heads, lines: new Set(cells.map((c) => c.line)).size, cells, rows, said: prints.map(said) })
  }
  for (const w of all) {
    if (taken.has(w) || w.up) continue
    const b = boxOf.get(w)
    if (b) said.get(b)!.push(...take([w]))
    else if (keys.some((k) => within(k, w))) take([w])
  }
  /** Printed words that run on from one another on one line. A gap wider than a few spaces starts another. */
  interface Run { x1: number; x2: number; at: number; size: number; words: Word[]; of?: Spot }
  const runsOf = (ws: readonly Word[]): Run[] =>
    linesOf(ws).flatMap((l) => {
      const out: Run[] = []
      for (const w of l) {
        const last = out.at(-1)
        if (last && w.x - last.x2 < 12) Object.assign(last, { x2: Math.max(last.x2, w.x + w.w), words: [...last.words, w] })
        else out.push({ x1: w.x, x2: w.x + w.w, at: mid(w), size: w.size, words: [w] })
      }
      return out
    })
  for (const panel of [...panels, nowhere]) {
    const mine = alone.filter((b) => (home(b) ?? nowhere) === panel)
    if (!mine.length) continue
    const runs = runsOf(all.filter((w) => !taken.has(w) && !w.up && (panel === nowhere ? !panels.some((q) => within(q, w)) : within(panel, w))))
    // a box may stand in a bigger one, with what it is written in the big one
    const round = new Map(mine.map((b) => [b, smallest(mine, (o) => o !== b && holds(o, b) && area(o) > area(b) * 1.2)] as const))
    const free = (r: Run) => !r.of && !/^or$/i.test(textOf(r.words))
    const on = (b: Spot, r: Run) => r.at > b.y - 2 && r.at < b.y + b.h + 2
    /** The lines under (or over) one that go on from it: they start at the same place, and are a line apart. */
    const goesOn = (from: Run, down: boolean, till: (r: Run) => boolean): Run[] => {
      const out: Run[] = []
      const ends = (r: Run) => /:\s*$/.test(r.words.at(-1)!.s)
      for (let last = from; ; ) {
        // a colon is the end of a label
        if (down && ends(last)) return out
        const next = runs.find((r) => free(r) && r !== last && (Math.abs(r.x1 - from.x1) < 1.6 || (!down && Math.abs(r.x1 + r.x2 - from.x1 - from.x2) < 4)) && Math.abs(r.size - from.size) < 0.6 && (down ? r.at - last.at : last.at - r.at) > 6 && (down ? r.at - last.at : last.at - r.at) < 11.5 && till(r))
        if (!next || (!down && ends(next))) return out
        out.push((last = next))
      }
    }
    /** After the box, close up against it: how a form with ticks down its left side has them. */
    const after = (b: Spot): Run[] => {
      const r = runs.find((q) => free(q) && q.x1 - b.x - b.w > 1.5 && q.x1 - b.x - b.w < 8 && on(b, q))
      const next = Math.min(...mine.filter((o) => o.y > b.y + 2 && o.x < b.x + b.w && o.x + o.w > b.x).map((o) => o.y), Infinity)
      return r ? [r, ...goesOn(r, true, (q) => q.at < next - 1)] : []
    }
    /** Before the box, with no other box in between. */
    const before = (b: Spot): Run[] => {
      const others = mine.filter((o) => o !== b && o !== round.get(b as (typeof mine)[number]) && round.get(o) !== b)
      const off = (o: Spot, at: number) => Math.max(o.y - at, at - (o.y + o.h), 0)
      const between = (r: Run) => others.some((o) => off(o, r.at) < 5 && o.x + o.w <= b.x + 1 && o.x + o.w / 2 > (r.x1 + r.x2) / 2)
      const r = runs.filter((q) => free(q) && q.size >= 7.6 && q.x2 <= b.x + 4 && on(b, q) && !between(q)).sort((p, q) => q.x2 - p.x2 || Math.abs(p.at - b.y - b.h / 2) - Math.abs(q.at - b.y - b.h / 2))[0]
      if (!r) return []
      const near = (q: Run) => off(b, q.at) < 10 && !between(q) && !others.some((o) => Math.abs(o.x - b.x) < 60 && (off(o, q.at) < off(b, q.at) || (off(o, q.at) === off(b, q.at) && Math.abs(q.at - o.y - o.h / 2) < Math.abs(q.at - b.y - b.h / 2))))
      return [...goesOn(r, false, near).reverse(), r, ...goesOn(r, true, near)]
    }
    const over = (b: Spot): Run[] => {
      const clear = (r: Run) => !mine.some((o) => o !== b && o !== round.get(b as (typeof mine)[number]) && o.y > r.at && o.y + o.h <= b.y + 1 && o.x < r.x2 && o.x + o.w > r.x1)
      const r = runs.filter((q) => free(q) && q.size >= 7.6 && q.x1 > b.x - 6 && q.x1 < b.x + b.w && q.at < b.y + 1 && b.y - q.at < 15 && clear(q)).sort((p, q) => q.at - p.at || Math.abs(p.x1 - b.x) - Math.abs(q.x1 - b.x))[0]
      // a new paragraph is a little further off than a new line
      return r ? [...goesOn(r, false, (q) => clear(q) && (r.at - q.at) / Math.round((r.at - q.at) / 10.4) < 10.6).reverse(), r] : []
    }
    const labels = new Map<Spot, { side: Answer['side']; words: Word[] }>()
    const give = (b: Spot, side: Answer['side'], got: Run[]) => {
      got.forEach((r) => (r.of = b))
      labels.set(b, { side, words: got.flatMap((r) => r.words) })
    }
    // from the left, so that what is written after one box is not taken for what is written before the next
    const order = [...mine].sort((p, q) => p.x - q.x || p.y - q.y)
    for (const b of order) {
      const out = round.get(b)
      if (out) {
        const own = said.get(out)!
        const ws = own.filter((w) => mid(w) > b.y - 2 && mid(w) < b.y + b.h + 2 && w.x + w.w <= b.x + 4 && /:\s*$/.test(w.s))
        said.set(out, own.filter((w) => !ws.includes(w)))
        if (ws.length) {
          labels.set(b, { side: 'left', words: ws })
          continue
        }
      }
      const [left, right] = [before(b), b.w < 40 ? after(b) : []]
      // what stands close up against its other side is its own before the end of something that is a long way off
      if (left.length && !(right.length && left.every((r) => b.x - r.x2 > 60))) give(b, 'left', left)
      else if (right.length) give(b, 'right', right)
    }
    for (const b of order) if (!labels.has(b)) give(b, 'over', over(b))
    // one in the middle of what a tick is for goes by the same words: "The system performs as required by the specification prepared by [ ]"
    for (const b of order)
      if (!labels.get(b)!.words.length) {
        const r = runs.filter((q) => q.of && q.size >= 7.6 && q.x2 <= b.x + 4 && on(b, q)).sort((p, q) => q.x2 - p.x2)[0]
        // or right over it: "Other measures as follows:"
        const up = runs.filter((q) => q.of && q.of !== b && q.size >= 7.6 && b.y - q.at < 15 && b.y > q.at && Math.abs(q.x1 - b.x) < 6 && labels.get(q.of)?.side === 'right').sort((p, q) => q.at - p.at)[0]
        if (r) labels.set(b, { side: 'left', words: [...r.words] })
        else if (up) labels.set(b, { side: 'over', words: [...labels.get(up.of!)!.words] })
      }
    const heads = runs.filter((r) => r.size < 7.6)
    const rest = runs.filter((r) => free(r) && r.size >= 7.6)
    for (const b of mine) {
      const l = labels.get(b)!
      const under = heads.filter((r) => r.x1 < b.x + 2 && r.at < b.y + b.h).sort((p, q) => (Math.abs(p.at - q.at) < 3 ? q.x1 - p.x1 : q.at - p.at))[0]
      // the start of its own row, or else the line over it: "SPD details:", "For the DESIGN of the system:"
      const lead = rest.filter((r) => r.at < b.y + b.h && (r.at < b.y || r.x2 <= b.x)).sort((p, q) => q.at - p.at || q.x1 - p.x1)[0]
      const one: Answer = { x: b.x, y: b.y, w: b.w, h: b.h, label: textOf(l.words).replace(/\s*:$/, ''), side: l.words.length ? l.side : '', under: under ? textOf(under.words) : '', lead: lead ? textOf(lead.words) : '', words: said.get(b)!, pics: p.pics.filter((q) => inBox(b, q)), id: ++next }
      panel.answers.push(one)
    }
    for (const l of labels.values()) l.words.forEach((w) => taken.add(w))
    panel.answers.sort((a, b) => (Math.abs(a.y - b.y) > 5 ? a.y - b.y : a.x - b.x))
  }
  const filled = new Set([...said.values(), ...panels.flatMap((q) => q.tables.flatMap((t) => t.cells.map((c) => c.words)))].flat())
  for (const panel of panels) {
    panel.printed = linesOf(all.filter((w) => !w.up && !headed.has(w) && !filled.has(w) && within(panel, w))).map((l) => ({ y: mid(l[0]), said: tidy(l.map((w) => w.s).join(' ')) }))
    panel.loose = linesOf(take(all.filter((w) => !taken.has(w) && within(panel, w)))).map((l) => tidy(l.map((w) => w.s).join(' ')))
  }
  const left = all.filter((w) => !taken.has(w))
  const [top, end] = [Math.min(...greys.map((g) => g.y), p.h), Math.max(...greys.map((g) => g.y + g.h), 0)]
  const [big, under] = [left.filter((w) => w.size > 9.5 && mid(w) < top), left.filter((w) => mid(w) > end)]
  if (nowhere.answers.length || nowhere.tables.length) panels.unshift(nowhere)
  return { title: textOf(big), blocks: blocksOf(big).map(textOf), panels, foot: linesOf(under).map((l) => tidy(l.map((w) => w.s).join(' '))), lost: left.filter((w) => !big.includes(w) && !under.includes(w)), pics: p.pics.filter((q) => !alone.some((b) => inBox(b, q))) }
}
