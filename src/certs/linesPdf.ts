// What goes line under line in a part, on paper: a list that was gone through with what each of it came to, a table, and what was found.
// Every other line has a grey ground, a heavier rule stands between one group of columns and the next, and one that goes on over the
// page has its bar, its headings and what its marks stand for at the top of every page that it is on.

import { __createTable, __drawTable, type Cell, type CellDef, type CellHookData, type RowInput, type Table, type UserOptions } from 'jspdf-autotable'
import { STANDARD } from '../elec/bs7671'
import type { Certificate } from '../model/types'
import { AMBER, GREEN, INK, RED, type RGB } from '../print/kit'
import { toneOf, withUnit } from './answers'
import { saysNone } from './parts'
import { BAND, FOOT, GROUP, held, LABEL, lineH, M, parted, RULE, SOFT, STRIPE, THIN, WHITE, type Again, type Page } from './pagePdf'
import { columnWidths, endsThin, FEW_ROWS, halves, rowsOnPages, tableSize } from './tablePdf'
import { allItems, askKey, ASKS, blank, chkKey, codedSchedule, dateText, holds, isAdvice, isCode, itemLabel, notHere, numbered, observations, remKey, rowsOf, saidRows, sigKey, str, type CheckItem, type ColumnDef, type FormDef, type SectionDef } from './schema'

type Of<K extends SectionDef['kind']> = Extract<SectionDef, { kind: K }>

/** The certificate that is being printed, and what its parts have to know of each other. */
export interface On {
  page: Page
  cert: Certificate
  form: FormDef
  data: Record<string, unknown>
  /** It is printed to be filled in with a pen: there is every box and an empty line for whatever goes on one, and it does not say that there was nothing. */
  byHand: boolean
  /** The photos that are at the back of it. */
  photos: readonly { item?: number }[]
  /** The number of the next part. */
  next: () => string
  /** How much room there has to be after the end of this part, for what goes over the page with it. */
  after: (sec: SectionDef) => number
  /** Somebody's name and signature, and how tall that is. */
  signed: { h: (role: string) => number; draw: (role: string) => Promise<void> }
}

export const outcomeColour = (o: string): RGB | undefined => (o === 'C1' || o === 'C2' || o === '✗' || o === 'Fail' || o === 'No' ? RED : o === 'C3' || o === 'FI' ? AMBER : o === '✓' || o === 'Pass' ? GREEN : undefined)
/** An answer in words that is not good, as it is coloured on the screen. */
export const wordColour = (o: string): RGB | undefined => (toneOf(o) === 'c2' ? RED : toneOf(o) === 'c3' ? AMBER : undefined)

/** A part that is not split over two pages where the signatures come after it, and one that never is. */
export const SHORT = 60
export const FEW = 45
/** A line of a table that is to be written on with a pen. */
const BY_HAND = 7.4
/** The size of a note that is not to be read over. */
const LOUD = { size: 8.4, bold: true, colour: INK }
const KEY = { size: 6.8 }

// ───────── What stands between the bar and what is under it ─────────

const MARK = /(?:^|(?:·|\.)\s+)(?=(?:✓|✗|C1|C2|C3|FI|N\/V|LIM|N\/A)\s)/
/** What is said in one line of what each mark stands for, mark by mark, and whatever else is said with that. */
export function marksIn(text: string): { marks: [mark: string, says: string][]; rest: string } {
  const parts = text.split(MARK)
  const marks = parts.flatMap((x): [string, string][] => {
    const m = /^(✓|✗|C1|C2|C3|FI|N\/V|LIM|N\/A)\s+(.+)$/.exec(x.trim())
    return m ? [[m[1], m[2].replace(/\.$/, '')]] : []
  })
  const rest = parts.filter((x) => !/^(✓|✗|C1|C2|C3|FI|N\/V|LIM|N\/A)\s/.test(x.trim())).join(' ').trim()
  return marks.length > 1 ? { marks, rest: rest && !/[.:]$/.test(rest) ? `${rest}.` : rest } : { marks: [], rest: text }
}

/** What was said on which page of what the marks stand for: a page with several short lists on it says it once, over the first of them. */
const told = new WeakMap<Page, Map<string, number>>()
const onPage = (page: Page) => page.doc.getCurrentPageInfo().pageNumber
const isTold = (page: Page, marks: readonly [string, string][]) => marks.every((x) => told.get(page)?.get(x.join(' ')) === onPage(page))

/** What each mark stands for, in a ruled line of its own: the mark as it is in the list, and what it means beside that. */
function keyOf(page: Page, marks: readonly [string, string][]): Again {
  const { doc, font, T } = page
  const [size, w, full] = [6.4, 8.4, page.full()]
  font(size)
  // as wide as what each has to say, and no narrower than its longest word
  const asks = marks.map(([, says]) => doc.getTextWidth(T(says)) + 3)
  const room = full - marks.length * w
  const all = asks.reduce((n, x) => n + x, 0)
  const widths = all <= room ? asks.map((x) => x + (room - all) / marks.length) : columnWidths(asks, marks.map(([, says]) => Math.max(...says.split(' ').map((x) => doc.getTextWidth(T(x)))) + 2.6), room)
  const lines = marks.map(([, says], i) => page.wrapWell(T(says), widths[i] - 2.2))
  const h = Math.max(4.8, Math.max(...lines.map((l) => l.length)) * lineH(size) + 1.5)
  return {
    h,
    draw: () => {
      if (isTold(page, marks)) return
      const all = told.get(page) ?? new Map<string, number>()
      for (const x of marks) all.set(x.join(' '), onPage(page))
      told.set(page, all)
      let x = M
      marks.forEach(([mark], i) => {
        const colour = outcomeColour(mark)
        page.cell(x, page.y, w, h, isCode(mark) && colour ? colour : LABEL)
        font(7.2, true, isCode(mark) && colour ? WHITE : (colour ?? INK))
        doc.text(T(mark), x + w / 2, page.y + h / 2 + 7.2 * 0.126, { align: 'center' })
        page.cell(x + w, page.y, widths[i], h)
        font(size, false, SOFT)
        doc.text(lines[i], x + w + 1.2, page.y + (h - lines[i].length * lineH(size)) / 2 + size * 0.3528 * 0.98, { lineHeightFactor: 1.22 })
        x += w + widths[i]
      })
      page.y += h
    },
  }
}

/**
 * What stands under the bar of a part, before what is in it: what is to be known of it, and what its letters and marks stand for. `again`:
 * what of that is said on each page that it goes on to. `most`: how tall it is at the top of a page, where nothing was said of the marks yet.
 */
export function headOf(on: On, sec: SectionDef): Again & { again?: Again; most: number } {
  const { page, data, cert } = on
  const [note, key] = [sec.note ?? '', sec.key ?? '']
  let marks: [string, string][] = []
  const says: [string, typeof KEY | typeof LOUD | undefined][] = []
  if (sec.kind === 'checklist') {
    const [a, b] = [marksIn(note), marksIn(key)]
    // a copy says what its original does and no more
    const plain: [string, string][] = sec.pick || cert.from || a.marks.length || b.marks.length ? [] : sec.outcomes.flatMap((o): [string, string][] => (o === '✓' ? [[o, sec.ticked?.toLowerCase() ?? 'yes']] : o === '✗' ? [[o, 'no']] : o === 'N/A' ? [[o, 'not applicable']] : []))
    marks = [...a.marks, ...b.marks, ...plain]
    says.push([a.rest, sec.loud ? LOUD : undefined], [b.rest, KEY])
  } else {
    // a limit may be on any line of ticks, and the tables where one is seldom needed say nothing of it
    const limited = sec.kind === 'table' && !/\bLIM\b/.test(key) && rowsOf(sec, data).some((r) => sec.columns.some((c) => r[c.id] === 'LIM'))
    const of = sec.kind === 'table' ? sec.columns.filter((c) => c.key && rowsOf(sec, data).some((r) => !blank(r[c.id]))).map((c) => c.key) : []
    const all = [key, ...of, limited ? 'LIM: it could not be tested.' : ''].filter((x): x is string => !!x)
    // one that does not end as a sentence is parted from the next as the pieces of it are
    says.push([note, sec.loud ? LOUD : undefined], [all.map((x, i) => (i === all.length - 1 || x.endsWith('.') ? x : `${x} ·`)).join(' '), KEY])
  }
  const said = says.filter(([x]) => x)
  const strip = marks.length ? keyOf(page, marks) : undefined
  const notes = said.reduce((n, [x, look]) => n + page.noteHeight(x, look), 0)
  return {
    h: notes + (strip && !isTold(page, marks) ? strip.h : 0),
    most: notes + (strip?.h ?? 0),
    draw: () => {
      for (const [x, look] of said) page.note(x, look)
      if (said.length) page.under()
      strip?.draw()
    },
    again: strip,
  }
}

// ───────── Tables ─────────

const tall = (list: Table['body']) => list.reduce((n, r) => n + r.height, 0)

/**
 * Work a table out without drawing it, so that it is known how tall it is. `again`: what stands over its headings on each page that it
 * goes on to. `starts`: the columns that begin a group. `plain`: it has no striped ground, or sees to that by itself.
 */
function layTable(page: Page, opts: UserOptions, { again, starts, plain }: { again?: Again; starts?: ReadonlySet<number>; plain?: boolean } = {}): Table {
  let end = 0
  let [seen, first] = [0, -1]
  const t = __createTable(page.doc, {
    margin: { left: M, right: M, top: page.top() + 6.6 + (again?.h ?? 0), bottom: FOOT },
    theme: 'grid',
    // a row is never cut in two by the foot of a page
    rowPageBreak: 'avoid',
    styles: { font: page.letters, fontSize: 7.8, cellPadding: 1.1, textColor: INK, lineColor: THIN, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
    headStyles: { font: page.letters, fontStyle: 'bold', fillColor: GROUP, textColor: INK, lineColor: THIN, lineWidth: 0.2 },
    ...(plain ? {} : { alternateRowStyles: { fillColor: STRIPE } }),
    ...opts,
    didDrawCell: (h) => {
      opts.didDrawCell?.(h)
      const { x, y, width, height } = h.cell
      if (h.section === 'body' && h.pageNumber !== seen) [seen, first] = [h.pageNumber, h.row.index]
      page.pen(RULE, 0.35)
      // under the headings, and between one group of columns and the next
      if (h.section === 'body' && h.row.index === first) page.doc.line(x, y, x + width, y)
      if (h.column.index && starts?.has(h.column.index)) page.doc.line(x, y, x, y + height)
    },
    didDrawPage: (h) => void (end = h.cursor?.y ?? page.y),
    willDrawPage: (h) => {
      if (h.pageNumber > 1) page.turned(end)
    },
  })
  for (const row of t.body) for (const cell of Object.values(row.cells) as Cell[]) cell.text = cell.text.map(parted)
  return t
}
/** Its heading and the first of its rows: what stands over a table must not be left behind on another page. Nor is it begun for one line of several, and one of up to four stays whole. */
const topOf = (t: Table, n = 1) => {
  const few = t.body.slice(0, t.body.length > 4 ? 2 : 4)
  return tall(t.head) + tall(few.length > n && tall(few) <= 30 ? few : t.body.slice(0, n))
}
/**
 * What goes over the page as one, so that no line is left by itself: a heading in a list with the line under it (`heads`), the last two
 * lines of several (or the last `end` of them), and the last one with what has to come straight after it, `after` tall. Gives back how much
 * room its first line needs.
 */
function bind(page: Page, t: Table, after = 0, heads?: (i: number) => boolean, end = 2): number {
  const [rows, most] = [t.body, page.room() - tall(t.head)]
  const needs = rows.map(() => 0)
  for (let i = rows.length - 1; i >= 0; i--) {
    const last = i === rows.length - 1
    const next = last ? after : heads?.(i) || (i >= rows.length - end && i > 0 && rows[i].height + rows[i + 1].height <= 30) ? needs[i + 1] : 0
    needs[i] = rows[i].height + (rows[i].height + next <= most ? next : 0)
    const more = needs[i] - rows[i].height
    if (!more) continue
    const fits = rows[i].canEntireRowFit.bind(rows[i])
    rows[i].canEntireRowFit = (left, columns) => fits(left - more, columns)
  }
  return tall(t.head) + (needs[0] ?? 0)
}
function drawTable(page: Page, t: Table) {
  t.settings.startY = page.y
  __drawTable(page.doc, t)
  page.y = t.finalY ?? page.y
}

/** A tick and a cross are drawn larger than the words beside them, so that one is not taken for the other, and the line is no taller for it. */
function larger(cell: { styles: Cell['styles'] }, text: string, across: number) {
  if (text !== '✓' && text !== '✗') return
  Object.assign(cell.styles, { fontSize: 9.2, fontStyle: 'normal', cellPadding: { vertical: 0.35, horizontal: across } })
}

/** A reading broken over two lines reads as another figure, so it is set small enough to stay on one. */
function keepWhole(page: Page, cell: { text: string[]; styles: { fontSize: number } }, width: number, pad: number) {
  const text = cell.text.join('')
  const standard = /^BS\b/.test(text)
  if (!standard && !/^\S*\d\S*$/.test(text)) return
  page.font(cell.styles.fontSize)
  const over = page.doc.getTextWidth(text) / (width - 2 * pad - 0.1)
  // past that it is a long reference, not a reading, and too small to read
  if (over > 1 && over < (standard ? 1.2 : 1.7)) cell.styles.fontSize /= over
}

/** A list of items with what each came to. The clauses and who each is for have columns of their own where the list has them. */
export async function drawList(on: On, sec: Of<'checklist'>): Promise<void> {
  const { page, data, cert, form, byHand } = on
  const { doc, font, T } = page
  const items = allItems(sec, data)
  const noOf = (it: CheckItem) => T(it.as ?? itemLabel(it.no))
  const numbers = items.some((it) => !it.note && noOf(it))
  // a copy has the clauses that its original has, and some of those have none
  const clause = items.some((it) => !it.head && it.ref) ? sec.clause : undefined
  /** What it is, and under that what was written in beside it and what there was to say about it. */
  const said = (it: CheckItem) => {
    const v = str(data[askKey(sec.id, it.no)]).trim()
    const rem = str(data[remKey(sec.id, it.no)]).trim()
    // a line that is not ticked, or does not apply, has nothing beside it that was left out. And a copy has no question that its original did not ask
    const asked = sec.pick ? !blank(data[chkKey(sec.id, it.no)]) : !notHere(data[chkKey(sec.id, it.no)])
    return held(
      T(
        [
          it.text + (it.ref && !sec.clause ? ` (${it.ref})` : ''),
          ...(it.asks && (v || byHand || (asked && !cert.from)) ? [`${it.asks}: ${v ? withUnit(v, it.unit) : byHand ? '………………' : '—'}`] : []),
          ...(rem ? [`Note: ${rem}`] : []),
        ].join('\n'),
      ),
    )
  }
  const came = (it: CheckItem) => T(data[chkKey(sec.id, it.no)])
  const last = sec.ticked ?? (sec.pick ? 'Applies' : 'Outcome')
  font(7.4, true)
  const wide = Math.min(36, Math.max(18, ...items.map((it) => doc.getTextWidth(came(it)) + 3)))
  const styles: UserOptions['styles'] = { font: page.letters, fontSize: 7.3, cellPadding: { vertical: 0.8, horizontal: 1.4 }, textColor: INK, lineColor: THIN, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' }
  const HEADING: CellDef['styles'] = { fontStyle: 'bold', fillColor: GROUP }
  const head = headOf(on, sec)
  /** Which lines have a grey ground: every other one, beginning again under each heading, so that the first line under one is white. */
  const ground = (of: readonly CheckItem[]) => {
    let grey = true
    return of.map((it) => (it.head || it.note ? !(grey = true) : (grey = !grey)))
  }
  /** The colour of what an item came to: a code is white on its colour, and the rest are written in it. */
  const paint = (h: CellHookData, raw: string) => {
    const c = outcomeColour(page.letters === 'helvetica' ? (raw === 'OK' ? '✓' : raw === 'X' ? '✗' : raw) : raw)
    if (c && isCode(raw)) Object.assign(h.cell.styles, { fillColor: c, textColor: WHITE })
    else if (c) h.cell.styles.textColor = c
    larger(h.cell, raw, 1)
  }
  const one = () => {
    const cols = [...(numbers ? ['Item'] : []), 'Description', ...(clause ? [clause] : []), ...(sec.who ? [sec.who] : []), last]
    const n = cols.length
    const narrow = (label: string, of: (it: CheckItem) => string | undefined, least: number, most: number) => {
      font(7.3, true)
      const head = Math.max(...label.split(' ').map((x) => doc.getTextWidth(T(x))))
      font(7.3)
      return Math.min(most, Math.max(least, head + 3, ...items.map((it) => doc.getTextWidth(T(of(it) ?? '')) + 3)))
    }
    const at = numbers ? 1 : 0
    const grey = ground(items)
    return layTable(
      page,
      {
        head: [cols.map((c) => T(c))],
        body: items.map((it): RowInput =>
          it.note
            ? [{ content: T(it.text), colSpan: n, styles: { fontSize: 6.6, textColor: SOFT } } as CellDef]
            : it.head
              ? [...(numbers ? [{ content: noOf(it), styles: HEADING } as CellDef] : []), { content: T(it.text + (it.ref ? ` (${it.ref})` : '')), colSpan: n - at, styles: HEADING } as CellDef]
              : [...(numbers ? [noOf(it)] : []), said(it), ...(clause ? [T(it.ref)] : []), ...(sec.who ? [T(it.who)] : []), came(it)],
        ),
        styles,
        columnStyles: {
          ...(numbers ? { 0: { cellWidth: narrow('Item', (it) => (it.note || it.head ? '' : noOf(it)), 12, 17) } } : {}),
          ...(clause ? { [at + 1]: { cellWidth: narrow(clause, (it) => (it.note || it.head ? '' : it.ref), 15, 33) } } : {}),
          ...(sec.who ? { [n - 2]: { cellWidth: narrow(sec.who, (it) => it.who, 12, 30), halign: 'center' as const } } : {}),
          [n - 1]: { cellWidth: wide, halign: 'center', fontStyle: 'bold' },
        },
        didParseCell: (h) => {
          const it = h.section === 'body' ? items[h.row.index] : undefined
          if (h.section === 'head' && h.column.index === n - 1) h.cell.styles.halign = 'center'
          if (it && grey[h.row.index]) h.cell.styles.fillColor = STRIPE
          if (it && !it.head && !it.note && h.column.index === n - 1) paint(h, came(it))
        },
      },
      { again: head.again, starts: new Set([n - 1]), plain: true },
    )
  }
  const two = () => {
    const [a, b] = halves(items)
    const [greyA, greyB] = [ground(a), ground(b)]
    const n = numbers ? 3 : 2
    const side = (it: CheckItem | undefined): (CellDef | string)[] =>
      !it
        ? Array.from({ length: n }, () => ({ content: '', styles: { lineWidth: 0, fillColor: false } }))
        : it.note
          ? [{ content: T(it.text), colSpan: n, styles: { fontSize: 6.6, textColor: SOFT } } as CellDef]
          : it.head
            ? [...(numbers ? [{ content: noOf(it), styles: HEADING } as CellDef] : []), { content: T(it.text), colSpan: 2, styles: HEADING } as CellDef]
            : [...(numbers ? [noOf(it)] : []), said(it), came(it)]
    const head = [...(numbers ? ['Item'] : []), 'Description', last].map((c) => T(c))
    const room = page.full() / 2
    const widths = [...(numbers ? [12] : []), room - (numbers ? 12 : 0) - wide, wide]
    return layTable(
      page,
      {
        head: [[...head, ...head]],
        body: Array.from({ length: Math.max(a.length, b.length) }, (_, i): RowInput => [...side(a[i]), ...side(b[i])]),
        styles,
        columnStyles: Object.fromEntries([...widths, ...widths].map((w, i) => [i, { cellWidth: w, ...(i === n - 1 || i === 2 * n - 1 ? { halign: 'center' as const, fontStyle: 'bold' as const } : {}) }])),
        didParseCell: (h) => {
          const end = h.column.index === n - 1 || h.column.index === 2 * n - 1
          if (h.section === 'head' && end) h.cell.styles.halign = 'center'
          if (h.section !== 'body') return
          const left = h.column.index < n
          const it = (left ? a : b)[h.row.index]
          if (it && (left ? greyA : greyB)[h.row.index]) h.cell.styles.fillColor = STRIPE
          if (it && !it.head && !it.note && end) paint(h, came(it))
        },
      },
      { starts: new Set([n]), plain: true },
    )
  }
  let t = sec.cols === 2 ? two() : one()
  // two lists side by side are only read as such where the whole of them is on one page
  const room = page.room() - head.most
  let whole = tall(t.head) + tall(t.body)
  const beside = sec.cols === 2 && whole <= room
  if (sec.cols === 2 && !beside) {
    t = one()
    whole = tall(t.head) + tall(t.body)
  }
  const signs = on.after(sec)
  const all = whole + (whole + signs <= room ? signs : 0)
  // a few lines are not parted, as a few boxes are not
  page.open(sec.title, on.next(), head.h + (beside || whole <= (signs ? SHORT : FEW) ? all : Math.max(topOf(t, 3), bind(page, t, signs, (i) => !!items[i].head))), head.again)
  head.draw()
  drawTable(page, t)
  // who looked: whoever signs for the inspection, unless it says somebody else. Filled in by hand, it has a place for them to sign
  const by = data[sigKey(sec.id, 'name')] !== undefined ? sec.id : 'inspector'
  const blankFor = byHand && form.sections.some((x) => x.kind === 'signatures' && x.roles.some((r) => r.id === by))
  if (sec.outcomes.includes('C1') && (blankFor || str(data[sigKey(by, 'name')]).trim())) {
    page.ensure(BAND + on.signed.h(by))
    page.band('Inspected by')
    await on.signed.draw(by)
  }
  page.shut()
}

/** A table, on its side where it says so, with headings that stand on end where there is no room for them to lie. */
export function drawColumns(on: On, sec: Of<'table'>): void {
  const { page, data, cert, byHand } = on
  const { doc, font, T } = page
  const said = saidRows(sec, data)
  const head = headOf(on, sec)
  // of what there is a lot of, such as every device there is, there are lines to write on down to the foot of the page. Headings that stand on end take up too much of it to tell
  const down = sec.columns.some((c) => c.upright) ? 0 : Math.floor((page.bottom() - page.y - 6.6 - head.h - 10) / BY_HAND)
  const empty = sec.none ? 4 : sec.columns.length > 7 || sec.id === 'devices' ? (down < 6 ? 16 : down) : 6
  const list: Record<string, string>[] = said.length || !byHand ? said : Array.from({ length: empty }, () => ({}))
  if (!list.length) {
    page.open(sec.title, on.next(), head.h + 6 + on.after(sec))
    head.draw()
    page.note(sec.none ?? 'Nothing recorded.', { size: 8.2, colour: INK })
    page.shut()
    return
  }
  // a column that is for the odd line only is there where one of them has something in it, and so is any on a copy, as the original may never have had it
  const some = sec.columns.filter((c) => (!c.quiet && !cert.from && holds(c.when, data)) || list.some((r) => !blank(r[c.id])))
  const cols = some.length ? some : sec.columns
  const room = page.full()
  const size = tableSize(room, cols.length)
  const pad = size < 7 ? 0.8 : 1.2
  const shown = (r: Record<string, string>, c: ColumnDef) => T(c.type === 'date' ? dateText(str(r[c.id])) : r[c.id])
  const wordWidth = (text: string, at: number, bold = false) => {
    font(at, bold)
    return Math.max(0, ...text.split(/\s+/).map((x) => doc.getTextWidth(x)))
  }
  const HEAD_LEAST = 5.4
  const headsAt = (at: number) => cols.map((c) => (c.upright ? 3.4 : wordWidth(T(c.label), at, true)) + 2 * pad + 0.3)
  const leastOf = (of: number[]) => cols.map((c, i) => Math.max(of[i], ...list.map((r) => Math.min(24, wordWidth(shown(r, c), Math.max(5.6, size * 0.8))) + 2 * pad + 0.3)))
  // the headings are all of one size wherever there is room for that, and the longest of them a little smaller where there is not
  const heads = [Math.min(size, 7.2), 6.3].map(headsAt).find((x) => leastOf(x).reduce((n, w) => n + w, 0) <= room) ?? headsAt(HEAD_LEAST)
  const least = leastOf(heads)
  const widths = columnWidths(cols.map((c) => c.w ?? 4), least, room, heads)
  /** Small enough that no word of it is broken in the middle. */
  const fit = (cell: Cell, width: number, from: number, down: number, bold: boolean) => {
    const over = wordWidth(cell.text.join(' '), from, bold) / (width - 2 * pad - 0.2)
    cell.styles.fontSize = over > 1 ? Math.max(down, from / over) : from
  }
  // how tall the headings that stand on end have to be, each on as many lines as its column has room for
  const UP = 6.2
  const onEnd = cols.map((c, i) => {
    if (!c.upright) return undefined
    const most = Math.min(2, Math.max(1, Math.floor((widths[i] - 0.6) / lineH(UP))))
    font(UP, true)
    let h = 8
    while (h < 58 && (page.wrap(T(c.label), h - 2).length > most || wordWidth(T(c.label), UP, true) > h - 2)) h += 1
    font(UP, true)
    return { h, lines: page.wrap(T(c.label), h - 2) }
  })
  const headH = Math.max(0, ...onEnd.map((x) => x?.h ?? 0))
  let [of, from] = [0, 0]
  const overs = sec.groups?.map(([label, n]) => [label, sec.columns.slice(of, (of += n)).filter((c) => cols.includes(c)).length] as const).filter(([, n]) => n)
  const top = overs?.some(([label]) => label) ? overs : undefined
  const spans = top?.map(([label, n]) => ({ label, n, at: (from += n) - n }))
  const alone = new Set(spans?.flatMap((g) => (g.label ? [] : Array.from({ length: g.n }, (_, i) => g.at + i))) ?? [])
  const headings: RowInput[] = spans
    ? [
        spans.flatMap((g): CellDef[] => (g.label ? [{ content: T(g.label), colSpan: g.n, styles: { halign: 'center' } }] : cols.slice(g.at, g.at + g.n).map((c) => ({ content: T(c.label), rowSpan: 2 })))),
        cols.flatMap((c, i): CellDef[] => (alone.has(i) ? [] : [{ content: T(c.label), styles: { fillColor: LABEL } }])),
      ]
    : [cols.map((c) => T(c.label))]
  /** `between`: how much room there is over and under what is written on a line. */
  const lay = (between: number) =>
    layTable(
      page,
      {
        head: headings,
        body: list.map((r) => cols.map((c) => shown(r, c))),
        ...(said.length ? {} : { bodyStyles: { minCellHeight: BY_HAND } }),
        styles: { font: page.letters, fontSize: size, cellPadding: { horizontal: pad, vertical: between }, textColor: INK, lineColor: THIN, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
        columnStyles: Object.fromEntries(cols.map((c, i) => [i, { cellWidth: widths[i], halign: c.type === 'tick' || c.id === sec.numbered ? 'center' : 'left', ...(c.id === sec.numbered ? { fontStyle: 'bold' as const } : {}) }])),
        didParseCell: (h) => {
          const i = h.column.index
          const col = cols[i]
          if (!col) return
          if (h.section === 'head') {
            if (col.type === 'tick' || col.id === sec.numbered) h.cell.styles.halign = 'center'
            // what stands over several of them is not one of the headings
            if (h.cell.colSpan > 1 || (spans && !h.row.index && !alone.has(i))) return
            const end = onEnd[i]
            if (end) {
              h.cell.text = ['']
              h.cell.styles.minCellHeight = headH
            } else fit(h.cell, widths[i], Math.min(size, 7.2), HEAD_LEAST, true)
            return
          }
          const raw = str(list[h.row.index]?.[col.id])
          keepWhole(page, h.cell, widths[i], pad)
          if (h.cell.styles.fontSize === size) fit(h.cell, widths[i], size, 5.6, false)
          const c = col.fact ? undefined : (outcomeColour(raw) ?? (col.type === 'select' ? wordColour(raw) : undefined))
          if (c) Object.assign(h.cell.styles, { textColor: c, fontStyle: 'bold' })
          larger(h.cell, raw, pad)
        },
        didDrawCell: (h) => {
          const end = h.section === 'head' && h.cell.colSpan === 1 && !(spans && !h.row.index && !alone.has(h.column.index)) ? onEnd[h.column.index] : undefined
          if (!end) return
          font(UP, true)
          const step = lineH(UP)
          const x = h.cell.x + h.cell.width / 2 - ((end.lines.length - 1) * step) / 2 + UP * 0.3528 * 0.36
          end.lines.forEach((ln, k) => doc.text(ln, x + k * step, h.cell.y + h.cell.height - 1.2, { angle: 90 }))
        },
      },
      { starts: new Set(spans?.map((g) => g.at)) },
    )
  const pagesOf = (x: Table) => {
    const each = page.room() - tall(x.head)
    return rowsOnPages(x.body.map((r) => r.height), Math.min(each, page.bottom() - page.y - 6.6 - tall(x.head)) - head.h, each)
  }
  let t = lay(pad)
  // lines to write on that go down to the foot of the page do not go over it, and on a page that lies on its side they always go down to the foot
  if (!said.length && (empty === down || page.landscape)) {
    list.length = pagesOf(t)[0]
    t = lay(pad)
  }
  // a few lines by themselves on the last page go back with the others where the lines can stand a little closer for it. Where they can not, some more go over with them
  const thin = endsThin(pagesOf(t))
  if (thin) for (let between = pad - 0.1; between > 0.45 && endsThin(pagesOf(t)); between -= 0.1) {
    const closer = lay(between)
    if (pagesOf(closer).length < pagesOf(t).length) t = closer
  }
  // one whose lines are always the same ones is read as a whole, so it is not split over two pages
  const [whole, signs] = [tall(t.head) + tall(t.body), on.after(sec)]
  page.open(sec.title, on.next(), head.h + ((sec.fixed || signs) && whole <= SHORT ? whole + signs : Math.max(topOf(t), bind(page, t, signs, undefined, thin ? FEW_ROWS + 1 : 2))))
  head.draw()
  drawTable(page, t)
  page.shut()
}

// ───────── What was found ─────────

const MEANS: Record<string, string> = { C1: 'Danger present: risk of injury. ', C2: 'Potentially dangerous. ' }

/** What was found, with what each code means and which of them have it over that. */
export function drawFound(on: On, sec: Of<'observations'>): void {
  const { page, data, cert, form, byHand, photos } = on
  const { doc, font, T } = page
  const head = headOf(on, sec)
  const list = numbered(observations(data))
  const listed = form.sections.flatMap((s) => (s.kind === 'checklist' ? allItems(s, data) : []))
  const urgent = (x: (typeof list)[number]) => x.o.code === 'C1' || x.o.code === 'C2'
  // one copied from another app keeps the numbers and the lists that had
  const own = list.some((x) => x.o.n)
  const toWrite = numbered(Array.from({ length: 7 }, () => ({ code: '', text: '', where: '', item: '' }))).map((x) => ({ ...x, says: '' }))
  const lists: [string, typeof list][] = own ? [...new Set(list.map((x) => x.o.board ?? ''))].map((b) => [b && `${b} — observations`, list.filter((x) => (x.o.board ?? '') === b)]) : [['', list]]
  // on the report of before this one it was called for, and a copy of one says so still
  const advised = isAdvice(form.id) && (!cert.from || cert.from.standard.includes(STANDARD))
  const means = ASKS.map(([code, asks]) => [code, (MEANS[code] ?? '') + asks.replace(/ for items$/, '').replace('investigation required', `investigation ${advised ? 'advised' : 'required'}`)] as const)
  const parts: [string, typeof list][] = form.assess && !own && list.length ? [['Part 1 — Observations classified C1 or C2', list.filter(urgent)], ['Part 2 — Observations classified C3 or FI', list.filter((x) => !urgent(x))]] : lists

  const table = (of: typeof list, again?: Again, high?: number) => {
    /** Which photos at the back are of it. */
    const shown = (n: number) => {
      const at = photos.flatMap((x, i) => (x.item === n ? [i + 1] : []))
      return at.length ? ` (Photo${at.length === 1 ? '' : 's'} ${at.join(', ')})` : ''
    }
    // which item it is against is said where there is a schedule for it to be on, by the number that it has there, or where one of them is
    // against something. A copy has no column for what its original has none of
    const [all, sched] = [observations(data), !!codedSchedule(form)]
    const item = (no: string) => (sched && !cert.from && !listed.some((x) => x.no === no) ? '' : itemLabel(no, listed))
    const has = [true, true, (sched && !cert.from) || all.some((o) => !blank(o.item)), true, !cert.from || all.some((o) => !blank(o.where) || !blank(o.circuit))]
    const those = <V,>(row: readonly V[]): V[] => row.filter((_, i) => has[i])
    const widths: CellDef['styles'][] = [{ cellWidth: 11, halign: 'center', fontStyle: 'bold' }, { cellWidth: 14, halign: 'center', fontStyle: 'bold' }, { cellWidth: 17, halign: 'center' }, {}, { cellWidth: 46 }]
    return layTable(page, {
      head: [those(['No.', 'Code', 'Item', 'Observation', 'Location'])],
      body: of.map(({ o, n, says }) => those([says, o.code === 'NOTE' ? 'Note' : o.code, T(item(o.item)), T(o.text + shown(n)), T([o.where, o.circuit].filter(Boolean).join(', '))])),
      styles: { font: page.letters, fontSize: 7.8, cellPadding: { vertical: 1.2, horizontal: 1.5 }, textColor: INK, lineColor: THIN, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
      ...(high ? { bodyStyles: { minCellHeight: high } } : {}),
      columnStyles: Object.fromEntries(those(widths).map((x, i) => [i, x!])),
      didParseCell: (h) => {
        if (h.section === 'head' && those(widths)[h.column.index]?.halign) h.cell.styles.halign = 'center'
        const c = h.section === 'body' && h.column.index === 1 && outcomeColour(str(h.cell.raw))
        if (c) Object.assign(h.cell.styles, { fillColor: c, textColor: WHITE })
      },
    }, { again })
  }

  // what each code means and asks for, and which of them have it, or with nothing found only what they stand for
  const which = (code: string) => (byHand && !list.length ? '' : lists.flatMap(([title, of]) => {
    const at = of.filter((x) => x.o.code === code).map((x) => x.says).join(', ')
    return at ? [lists.length > 1 && title ? `${title.split(' — ')[0]}: ${at}` : at] : []
  }).join('; ') || 'None')
  const [CODE, SAYS] = [14, 104]
  font(8, true)
  const against = means.map(([code]) => page.wrap(T(which(code)), page.full() - CODE - SAYS - 3))
  const rows = against.map((l) => Math.max(5.2, l.length * lineH(8) + 1.6))
  const stand = means.map(([code, says]) => `${code} ${says}`).join(' · ')
  const coded = list.length || byHand ? 5 + rows.reduce((n, x) => n + x, 0) : 0
  const drawCodes = () => {
    let x = M
    for (const [text, w] of [['Code', CODE], ['What it means', SAYS], [cert.from ? 'Item numbers' : 'Observation numbers', page.full() - CODE - SAYS]] as const) {
      page.cell(x, page.y, w, 5, GROUP)
      font(7.4, true, INK)
      if (x === M) doc.text(text, x + w / 2, page.y + 2.5 + 7.4 * 0.126, { align: 'center' })
      else doc.text(text, x + 1.5, page.y + 2.5 + 7.4 * 0.126)
      x += w
    }
    page.y += 5
    means.forEach(([code, says], i) => {
      const h = rows[i]
      page.cell(M, page.y, CODE, h, outcomeColour(code))
      font(8, true, WHITE)
      doc.text(code, M + CODE / 2, page.y + h / 2 + 8 * 0.126, { align: 'center' })
      page.cell(M + CODE, page.y, SAYS, h)
      font(7.6, false, INK)
      doc.text(T(says), M + CODE + 1.5, page.y + h / 2 + 7.6 * 0.126)
      page.cell(M + CODE + SAYS, page.y, page.full() - CODE - SAYS, h)
      font(8, true, INK)
      doc.text(against[i], M + CODE + SAYS + 1.5, page.y + (h - against[i].length * lineH(8)) / 2 + 8 * 0.3528 * 0.98, { lineHeightFactor: 1.22 })
      page.y += h
    })
  }

  for (const [i, [title, of]] of parts.entries()) {
    // which of the lists it is stands at the head of each page that it goes on to
    const again = title ? { h: BAND, draw: () => page.band(`${title} (continued)`) } : undefined
    const t = of.length ? table(of, again) : byHand ? table(toWrite, again, BY_HAND) : undefined
    const says = title ? 'None.' : saysNone(form, sec, cert)
    // what stands over a table goes with the first of its rows, and with nothing found the meaning of the codes goes with what says so
    const top = (title ? BAND : 0) + (t ? topOf(t) : page.noteHeight(says, { size: 8.2 }) + (coded ? 0 : page.noteHeight(stand, KEY)))
    if (!i) {
      page.open(sec.title, on.next(), head.h + coded + top)
      head.draw()
      if (coded) drawCodes()
    }
    if (title) {
      page.box!.again = undefined
      page.ensure(top)
      page.band(title)
      page.box!.again = again
    } else if (!i && coded) page.rule(page.y)
    if (t) {
      bind(page, t)
      drawTable(page, t)
    } else page.note(says, { size: 8.2, colour: INK })
  }
  if (!coded) {
    page.under()
    page.note(stand, KEY)
  }
  page.shut()
}
