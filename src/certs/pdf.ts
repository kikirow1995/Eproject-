// Certificate → PDF. Loaded on demand so jsPDF and the fonts stay out of the
// main bundle. Portrait A4 throughout, with landscape pages for the schedules
// of circuit details and test results, and for a table with more columns than go on an upright one.

import { jsPDF } from 'jspdf'
import { __createTable, __drawTable, type Cell, type CellDef, type CellHookData, type RowInput, type Table, type UserOptions } from 'jspdf-autotable'
import { STANDARD } from '../elec/bs7671'
import { addressLines, inLines } from '../model/address'
import type { Certificate, Project, Settings } from '../model/types'
import { getPicture } from '../platform/pictures'
import { ACCENT, AMBER, BAR, clip as clipTo, folded, GREEN, INK, LINE, MUTED, RED, appFont, loadImage, penFor, type RGB } from '../print/kit'
import { toneOf, unitFor } from './answers'
import { fixedWords } from './device'
import { fileName, frontOf } from './front'
import { certPhotos, changesIn, issuer } from './life'
import { certNo, revLabel } from './numbering'
import { BOARD_BEFORE } from './before'
import { drawSchedule } from './schedulePdf'
import { isUnwritten, saysNone } from './parts'
import { asOne } from './signing'
import { columnWidths, endsThin, FEW_ROWS, halves, rowsOnPages, tableSize } from './tablePdf'
import { allItems, askedFor, askKey, asksOn, blank, BOARD_FIELDS, BOARD_TESTER, boards, boxValue, chkKey, codedSchedule, dateText, EXPECTED_MARK, EXPECTED_NOTE, FIRM_PARTS, holds, isAdvice, isCode, isExpectedIn, itemLabel, manySaid, mayBeUnsigned, notHere, numbered, observations, OPTIONAL_ROLES, partsOn, placeOn, remKey, rolesOn, rows, rowsOf, saidRows, sigKey, str, type CheckItem, type ColumnDef, type FieldDef, type FormDef, type SectionDef, type SignRole } from './schema'

const WHITE: RGB = [255, 255, 255]
const PALE: RGB = [248, 249, 251]
const M = 12
/** The size of a note that is not to be read over. */
const LOUD = 8.4
const TOP = 33
/** On a page that lies on its side the heading is kept low, and the schedule has the rest. */
const TOP_WIDE = 23.4
/** It has been written with a unit of its own already: "60 kVA", "16 mm²". On the layouts before this one "3200 kWh/year" was not known for that, and what went out on them is printed as it was. */
const unitOn = (v: string, newest = true): boolean => (newest ? /\d\s*(?:[a-zµ%Ω]+[²2]?(?:\s?\/\s?[a-z]+)?)$/i : /\d\s*(?:[a-zµ%Ω]+[²2]?)$/i).test(v.trim())
/** A standard or a regulation with its number after it, and everything in between, and the two halves of a postcode. */
const NUMBERED = /\b(?:(?:BS|EN|IEC|ISO|HD|PD|TS) )+(?=\d)|\b(?:Regulations?|Sections?|Chapters?|Parts?|Appendix) (?=\d)|\b[A-Z]{1,2}\d[A-Z\d]? (?=\d[A-Z]{2}\b)/g
/** Held together so that a line does not end between the two. `parted`: as it is printed, once it is known where each line ends. */
const held = (v: string): string => v.replace(NUMBERED, (m) => m.replaceAll(' ', '\u00a0'))
const parted = (v: string): string => v.replaceAll('\u00a0', ' ')
/** How tall the box is that somebody signs in. */
const SIGNED = 21
/** And a line of a table that is to be written on with a pen. */
const BY_HAND = 7.4
const FOOT = 13

/** How wide some of the boxes about a board are on paper, of 24: narrower than on the screen, so that all there is to say of one goes in two rows and the page is left to its circuits. */
const BOARD_PRINT: Record<string, FieldDef['w']> = { rcdType: 2, rcdRating: 2, rcdIdn: 2 }
/** What an extra sheet belongs with, in one row over its board. */
const BELONGS_PRINT: Record<string, Pick<FieldDef, 'w'>> = { belongsTo: { w: 4 }, clientName: { w: 8 }, siteAddress: { w: 12 } }

/** Whoever signs for the testing: they are named on the schedule of results as well. */
const TESTED = new Set(['inspection', 'inspector', 'declarant'])
/** What is only on a certificate where somebody has given it: a box for it with nothing in it looks forgotten. The size of a fire alarm and its panel are among them, as no form in the standard asks for either. */
const WHERE_GIVEN = new Set(['clientPhone', 'clientEmail', 'occupier', 'zones', 'devices', 'panel', 'panelLocation'])
/** The boxes for the tester of one test each. */
const FOR_ONE_TEST = /^inst(Continuity|Insulation|Loop|Rcd|Electrode)$/

const outcomeColour = (o: string): RGB | undefined => (o === 'C1' || o === 'C2' || o === '✗' || o === 'Fail' || o === 'No' ? RED : o === 'C3' || o === 'FI' ? AMBER : o === '✓' || o === 'Pass' ? GREEN : undefined)
/** An answer in words that is not good, as it is coloured on the screen. */
const wordColour = (o: string): RGB | undefined => (toneOf(o) === 'c2' ? RED : toneOf(o) === 'c3' ? AMBER : undefined)

// ───────── Builder ─────────

/** Only the schedules of circuits, to go into a PDF that has the rest: which of its pages they are, and what stands along the foot of those. */
export interface Part {
  at: number[]
  of: number
  /** How many of them each board has. */
  each: number[]
  /** The lines under the company's name. */
  contact: string[]
  foot: string
  state: string
}

export async function buildPdf(cert: Certificate, form: FormDef, p: Project, s: Settings, part?: Part): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const { font: FONT, T: spell } = await appFont(doc)
  const T = (v: unknown) => spell(str(v))
  const data = cert.data
  // whose certificate it is: as issued, or as the copy was handed over, or as Settings stand now
  const co = issuer(cert, p, s)
  /** It went out on the first layout of its form, and is printed on that. */
  const before = cert.status === 'issued' && !cert.laid && !cert.from
  /** It is laid out as they are now. One that went out on a layout of before is printed as it was that day. */
  const newest = (form.laid ?? 3) === 3
  /** It is printed to be filled in by hand: there is every box and an empty line for whatever goes on one, and it does not say that there was nothing. */
  const unwritten = newest && isUnwritten(form, cert)
  const W = () => doc.internal.pageSize.getWidth()
  const H = () => doc.internal.pageSize.getHeight()
  let y = TOP
  let landscape = false

  const font = penFor(doc, FONT)
  const lineH = (size: number) => size * 0.3528 * 1.22
  const clip = (text: string, width: number) => clipTo(doc, text, width, T('…'))
  const wrap = (text: string, width: number): string[] => doc.splitTextToSize(text || ' ', Math.max(4, width)) as string[]
  /** As that, with no standard parted from its number at the end of a line, where there is room for the whole of its name on one. */
  const wrapWell = (text: string, width: number): string[] => {
    const one = newest ? held(text) : text
    return one === text || one.split(/[ \n]/).some((x) => doc.getTextWidth(x) > width) ? wrap(text, width) : wrap(one, width).map(parted)
  }
  const newPage = (wantLandscape = landscape) => {
    doc.addPage('a4', wantLandscape ? 'landscape' : 'portrait')
    landscape = wantLandscape
    y = landscape ? TOP_WIDE : TOP
  }
  const ensure = (h: number) => {
    if (y + h > H() - FOOT) newPage()
  }
  const orient = (wantLandscape: boolean) => {
    if (landscape !== wantLandscape) newPage(wantLandscape)
  }

  /** `keep`: how much of what comes under it a heading must have on its own page. */
  const sectionTitle = (title: string, keep = 16) => {
    ensure(8.2 + keep)
    doc.setFillColor(...BAR)
    doc.rect(M, y, W() - 2 * M, 6.4, 'F')
    doc.setFillColor(...ACCENT)
    doc.rect(M, y, 1.2, 6.4, 'F')
    font(9.5, true)
    doc.text(clip(T(title.toUpperCase()), W() - 2 * M - 5), M + 3.2, y + 4.4)
    y += 8.2
  }
  /** `title`: the heading that it is under, to be said again where it goes on over the page. */
  const paragraph = (text: string, size = 7.6, colour: RGB = MUTED, gap = 1.6, title?: string) => {
    font(size, false, colour)
    const lines = wrapWell(T(text), W() - 2 * M)
    for (const [i, ln] of lines.entries()) {
      // the first two lines of it stay together, and so do the last two
      const few = newest && lines.length > 1 && (i === 0 || i === lines.length - 2) ? (i === 0 && lines.length === 3 ? 3 : 2) : 1
      const on = doc.getNumberOfPages()
      ensure(few * lineH(size))
      if (title && doc.getNumberOfPages() > on) {
        sectionTitle(`${title} (continued)`, 0)
        font(size, false, colour)
      }
      doc.text(ln, M, y + size * 0.3528)
      y += lineH(size)
    }
    y += gap
  }

  /** Room for this much. Where that is only to be had over the page, the heading that it is under is said again there. */
  const roomUnder = (title: string, h: number) => {
    const on = doc.getNumberOfPages()
    ensure(h)
    if (newest && doc.getNumberOfPages() > on) sectionTitle(`${title} (continued)`, 0)
  }

  /** How far down a paragraph would go. */
  const paragraphHeight = (text: string, size = 7.6, gap = 1.6) => {
    font(size)
    return wrapWell(T(text), W() - 2 * M).length * lineH(size) + gap
  }

  /** Label-over-value boxes packed into rows of `cols` units, each row with how tall it has to be. */
  const layBoxes = (fields: FieldDef[], value: (f: FieldDef) => unknown, cols = 12, ofBoard = false) => {
    const unit = (W() - 2 * M) / cols
    const line: { f: FieldDef; span: number }[][] = [[]]
    let used = 0
    for (const fd of fields) {
      if ((fd.quiet || (newest && !cert.from && !unwritten && WHERE_GIVEN.has(fd.id))) && !str(value(fd)).trim()) continue
      // a box that the certificate it was copied from never had was not left empty on it
      if (cert.from && value(fd) === undefined) continue
      const span = Math.min(cols, fd.w ?? 6)
      if (used + span > cols) {
        line.push([])
        used = 0
      }
      line[line.length - 1].push({ f: fd, span })
      used += span
    }
    return line.filter((row) => row.length).map((row) => {
      // Let the last box run to the right-hand margin.
      const total = row.reduce((n, c) => n + c.span, 0)
      const cells = row.map((c, i) => ({ ...c, w: (i === row.length - 1 ? c.span + (cols - total) : c.span) * unit }))
      const laid = cells.map((c) => {
        font(6.2, false, MUTED)
        const label = wrapWell(T(c.f.label), c.w - 3)
        font(8.8)
        const cur = newest && c.f.many ? manySaid(c.f, value(c.f)) : str(value(c.f))
        // an address goes on one line where there is room for it
        const raw = c.f.type === 'date' ? dateText(cur) : /address/i.test(c.f.id) ? cur.split(/\s*,?\s*\n\s*/).filter(Boolean).join(', ') : cur
        // a mark is not a measurement: "N/A", not "N/A mA"
        const text = (raw && c.f.unit && /\d/.test(raw) && (before || !unitOn(raw, newest)) ? `${raw} ${newest ? unitFor(raw, c.f.unit) : c.f.unit}` : raw) + (raw && !ofBoard && isExpectedIn(data, c.f.id) ? ` ${EXPECTED_MARK}` : '')
        // one long word, such as an email address, is set a little smaller and not broken in two
        const over = /\s/.test(text) ? 1 : doc.getTextWidth(T(text)) / (c.w - 3.1)
        const size = over > 1 && over < 1.45 ? 8.8 / over : 8.8
        font(size)
        const val = text ? text.split('\n').flatMap((t) => wrapWell(T(t), c.w - 3)) : []
        // room to write in, until there is something in it
        const minLines = c.f.type === 'area' && !/address/i.test(c.f.id) && !(newest && val.length) ? 2 : 1
        return { ...c, label, val, size, h: 1.4 + label.length * lineH(6.2) + Math.max(minLines, val.length) * lineH(8.8) + 1.2 }
      })
      return { laid, h: Math.max(...laid.map((c) => c.h)) }
    })
  }
  /** `title`: said again over what goes on to another page. `after`: how much room the last of them has to have under it on its page. */
  const drawBoxes = (list: ReturnType<typeof layBoxes>, title?: string, after = 0) => {
    const turn = () => {
      newPage()
      if (title) sectionTitle(`${title} (continued)`, 0)
    }
    for (const [at, { laid, h }] of list.entries()) {
      /** Draw the row, or as much of its text as goes on this page. */
      const draw = (h: number, from = 0, to = Infinity) => {
        let x = M
        for (const c of laid) {
          doc.setDrawColor(...LINE)
          doc.setLineWidth(0.2)
          doc.rect(x, y, c.w, h)
          font(6.2, false, MUTED)
          const label = from && c.val.length > from ? [...c.label.slice(0, -1), `${c.label[c.label.length - 1]} (continued)`] : c.label
          doc.text(label, x + 1.5, y + 1.2 + 6.2 * 0.3528)
          // "AFDD fitted: No" is a fact, not a failure
          const colour = (c.f.type === 'choice' || c.f.type === 'select') && !c.f.fact && !/fitted|attached/i.test(c.f.label) ? (outcomeColour(c.val.join(' ')) ?? (newest ? wordColour(c.val.join(' ')) : undefined)) : undefined
          font(c.size, c.f.id === 'overall', c.f.id === 'overall' ? ((newest ? /^(un|not\b|no$|fail)/i : /UNSAT/i).test(c.val.join(' ')) ? RED : GREEN) : colour ?? INK)
          const text = c.val.slice(from, to)
          if (text.length) doc.text(text, x + 1.5, y + 1.4 + c.label.length * lineH(6.2) + 8.8 * 0.3528)
          x += c.w
        }
        y += h
      }
      const page = H() - FOOT - TOP - (title ? 8.2 : 0)
      if (h <= page) {
        if (y + h + (at === list.length - 1 && h + after <= page ? after : 0) > H() - FOOT) turn()
        draw(h)
        continue
      }
      // more than a page of writing: it runs on from page to page, a boxful at a time
      const lines = Math.max(...laid.map((c) => c.val.length))
      const head = 2.6 + Math.max(...laid.map((c) => c.label.length)) * lineH(6.2)
      for (let from = 0; from < lines; ) {
        let n = Math.floor((H() - FOOT - y - head) / lineH(8.8))
        if (n < Math.min(4, lines - from)) {
          turn()
          n = Math.floor((page - head) / lineH(8.8))
        }
        n = Math.min(n, lines - from)
        draw(head + n * lineH(8.8), from, from + n)
        from += n
        if (from < lines) turn()
      }
    }
    y += 3
  }

  /** A reading broken over two lines reads as another figure, so it is set small enough to stay on one. */
  const keepWhole = (cell: { text: string[]; styles: { fontSize: number } }, width: number, pad: number) => {
    const text = cell.text.join('')
    const standard = /^BS\b/.test(text)
    if (!standard && !/^\S*\d\S*$/.test(text)) return
    font(cell.styles.fontSize)
    const over = doc.getTextWidth(text) / (width - 2 * pad - 0.1)
    // past that it is a long reference, not a reading, and too small to read
    if (over > 1 && over < (standard ? 1.2 : 1.7)) cell.styles.fontSize /= over
  }
  /**
   * Work a table out without drawing it, so that it is known how tall it is. `title` is said again on every page it runs on
   * to; `under` is room to be left for something at the foot of it.
   */
  const layTable = (opts: UserOptions, title?: string, under = 0): Table => {
    const top = landscape ? TOP_WIDE : TOP
    const t = __createTable(doc, {
      margin: { left: M, right: M, top: top + (title ? 8.2 : 0), bottom: FOOT + 1 + under },
      willDrawPage: (h) => {
        if (!title || h.pageNumber === 1) return
        y = top
        sectionTitle(`${title} (continued)`, 0)
      },
      theme: 'grid',
      // a row is never cut in two by the foot of a page
      rowPageBreak: 'avoid',
      styles: { font: FONT, fontSize: 7.8, cellPadding: 1.1, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
      headStyles: { font: FONT, fontStyle: 'bold', fillColor: BAR, textColor: INK, lineColor: LINE, lineWidth: 0.2 },
      ...opts,
    })
    if (newest) for (const row of t.body) for (const cell of Object.values(row.cells) as Cell[]) cell.text = cell.text.map(parted)
    return t
  }
  const tall = (list: Table['body']) => list.reduce((n, r) => n + r.height, 0)
  /** Its heading and the first of its rows: what stands over a table must not be left behind on another page. Nor is it begun for one line of several, and one of up to four stays whole. */
  const topOf = (t: Table, n = 1) => {
    const few = newest ? t.body.slice(0, t.body.length > 4 ? 2 : 4) : []
    return tall(t.head) + tall(few.length > n && tall(few) <= 30 ? few : t.body.slice(0, n))
  }
  /**
   * What goes over the page as one, so that no line is left by itself: a heading in a list with the line under it (`heads`), the last two
   * lines of several (or the last `end` of them), and the last one with what has to come straight after it, `after` tall. Gives back how much
   * room its first line needs.
   */
  const bind = (t: Table, after = 0, heads?: (i: number) => boolean, end = 2): number => {
    const [rows, most] = [t.body, H() - FOOT - 1 - (landscape ? TOP_WIDE : TOP) - 8.2 - tall(t.head)]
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
  const drawTable = (t: Table) => {
    t.settings.startY = y
    __drawTable(doc, t)
    y = (t.finalY ?? y) + 3.5
  }

  const photos = certPhotos(p, cert)
  const listed = form.sections.flatMap((s) => (s.kind === 'checklist' ? allItems(s, data) : []))
  /** `title`: the heading that it is under, to be said again where it goes on over the page. */
  const obsTable = (list: ReturnType<typeof numbered>, title: string, high?: number) => {
    /** Which photos at the back are of it. */
    const shown = (n: number) => {
      const at = photos.flatMap((x, i) => (x.item === n ? [i + 1] : []))
      return at.length ? ` (Photo${at.length === 1 ? '' : 's'} ${at.join(', ')})` : ''
    }
    // which item it is against is said where there is a schedule for it to be on, by the number that it has there, or where one of them is
    // against something. A copy has no column for what its original has none of
    const [all, sched] = [observations(data), !!codedSchedule(form)]
    const item = (no: string) => (newest && sched && !cert.from && !listed.some((x) => x.no === no) ? '' : itemLabel(no, listed))
    const has = [true, true, !newest || (sched && !cert.from) || all.some((o) => !blank(o.item)), true, !newest || !cert.from || all.some((o) => !blank(o.where) || !blank(o.circuit))]
    const those = <V,>(row: readonly V[]): V[] => row.filter((_, i) => has[i])
    const widths: CellDef['styles'][] = [{ cellWidth: 9, halign: 'center' }, { cellWidth: 13, halign: 'center', fontStyle: 'bold' }, { cellWidth: 14, halign: 'center' }, {}, { cellWidth: 46 }]
    return layTable({
      head: [those(['No.', 'Code', 'Item', 'Observation', 'Location'])],
      body: list.map(({ o, n, says }) => those([says, o.code === 'NOTE' ? 'Note' : o.code, T(item(o.item)), T(o.text + shown(n)), T([o.where, o.circuit].filter(Boolean).join(', '))])),
      ...(high ? { bodyStyles: { minCellHeight: high } } : {}),
      columnStyles: Object.fromEntries(those(widths).map((x, i) => [i, x!])),
      didParseCell: (h) => {
        const c = h.section === 'body' && h.column.index === 1 && outcomeColour(str(h.cell.raw))
        if (c) Object.assign(h.cell.styles, { fillColor: c, textColor: WHITE })
      },
    }, newest ? title : undefined)
  }

  /**
   * At the top of the first page, for whoever only reads that: where it is, how it came out, and when the next one is. It
   * says nothing that is not on the certificate.
   */
  const frontStrip = () => {
    const f = { ...frontOf(cert, p), ...(unwritten ? { codes: undefined } : {}) }
    // a further sheet that was copied by itself says nothing of where it is from
    if (cert.from && !f.address && !f.who && !f.facts.length && !f.result && !f.codes) return
    const full = W() - 2 * M
    const side = f.result || f.codes ? 62 : 0
    const pad = 4
    const room = full - 2 * pad - (side ? side + 5 : 0)
    // as large as goes on two lines, and on more of them where it is longer than that: none of it is left out
    let most = 13
    font(most, true)
    let at = folded(doc, T(f.address || 'No address given'), room)
    while (newest && at.length > 2 && most > 10) {
      font((most -= 0.5), true)
      at = folded(doc, T(f.address), room)
    }
    at = at.slice(0, newest ? 4 : 2)
    // what stands side by side is set smaller where it would not all go in
    let size = 9.6
    const wide = () => f.facts.map(([label, v]) => {
      font(6.4)
      const l = doc.getTextWidth(T(label))
      font(size, true)
      return Math.max(l, doc.getTextWidth(T(v)))
    })
    while (size > 6.4 && wide().reduce((n, x) => n + x, 0) + 7 * (f.facts.length - 1) > room) size -= 0.3
    const w = wide()
    const said = f.facts.map(([, v]) => T(v))
    // what is still too long gives up the end of the longest of them, and not of the date that comes last
    const past = w.reduce((n, x) => n + x, 0) + 7 * (f.facts.length - 1) - room
    if (newest && past > 0) {
      const long = w.indexOf(Math.max(...w))
      font(size, true)
      said[long] = clip(said[long], w[long] - past)
      w[long] -= past
    }
    const across = w.reduce((n, x) => n + x, 0) + 7 * (f.facts.length - 1)
    // with nothing else on the right, they go there where the address leaves room for them, or can be made to
    let big = most
    const fits = () => {
      font(big, true)
      return doc.getTextWidth(at[0]) + 6 + across < room
    }
    if (!side && at.length === 1) while (!fits() && big > 11) big -= 0.4
    const beside = !side && f.facts.length > 0 && at.length === 1 && fits()
    if (!beside) big = most
    const low = pad + at.length * 5.6 + (f.who ? 4.4 : 0)
    const h = Math.max(low + (f.facts.length && !beside ? 11.6 : 0) + 2.4, side ? (f.codes ? 27 : 19) : beside ? 16 : 0)
    ensure(h + 4)
    doc.setFillColor(...PALE)
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.roundedRect(M, y, full, h, 1.4, 1.4, 'FD')
    font(big, true)
    at.forEach((ln, i) => doc.text(ln, M + pad, y + pad + 4.2 + i * 5.6))
    if (f.who) {
      const free = beside ? room - across - 6 : room
      let small = 9
      font(small, false, MUTED)
      while (newest && small > 7 && doc.getTextWidth(T(f.who)) > free) font((small -= 0.2), false, MUTED)
      doc.text(clip(T(f.who), free), M + pad, y + pad + at.length * 5.6 + 2.9)
    }
    let x = beside ? M + full - pad - across : M + pad
    const facts = beside ? (h - 11.6) / 2 - 1.2 : low
    f.facts.forEach(([label], i) => {
      font(6.4, false, MUTED)
      doc.text(T(label), x, y + facts + 4.9)
      font(size, true)
      doc.text(clip(said[i], M + pad + room - x + 0.1), x, y + facts + 9.4)
      x += w[i] + 7
    })
    if (side) {
      const left = M + full - pad - side
      const box = f.codes ? 10.4 : h - 2 * pad
      if (f.result) {
        doc.setFillColor(...(f.result.cls === 'bad' ? RED : f.result.cls === 'warn' ? AMBER : GREEN))
        doc.roundedRect(left, y + pad, side, box, 1.4, 1.4, 'F')
        let bold = 13
        font(bold, true, WHITE)
        while (bold > 7 && doc.getTextWidth(T(f.result.label)) > side - 6) font((bold -= 0.4), true, WHITE)
        doc.text(T(f.result.label), left + side / 2, y + pad + box / 2 + bold * 0.125, { align: 'center' })
      }
      if (f.codes) {
        const each = (side - 3 * 1.6) / 4
        const top = y + h - pad - 7
        Object.entries(f.codes).forEach(([code, n], i) => {
          const cx = left + i * (each + 1.6)
          doc.setFillColor(...WHITE)
          doc.roundedRect(cx, top, each, 7, 1, 1, 'FD')
          font(7.4, true, MUTED)
          doc.text(code, cx + 1.8, top + 4.6)
          font(10.5, true, n ? outcomeColour(code) : MUTED)
          doc.text(String(n), cx + each - 1.8, top + 4.9, { align: 'right' })
        })
      }
    }
    y += h + 3.5
  }

  // ───────── Sections ─────────

  // an amendment says what it replaces; a certificate that has been replaced says so
  const older = cert.replaces ? p.certificates.find((c) => c.id === cert.replaces) : undefined
  const newer = cert.replacedBy ? p.certificates.find((c) => c.id === cert.replacedBy) : undefined
  if (cert.rev)
    paragraph(`Revision ${revLabel(cert.rev)}. This certificate replaces ${older ? certNo(older) : cert.number}${older?.issued ? `, issued ${dateText(older.issued)}` : ''}.${cert.firstIssued ? ` First issued ${dateText(cert.firstIssued)}.` : ''}`, 7.8, INK, 2.4)
  if (cert.rev && cert.reason?.trim()) paragraph(`Reason for this revision: ${cert.reason.trim()}`, 7.8, INK, 2.4)
  const changes = cert.rev ? changesIn(p, cert, form) : []
  if (changes.length) {
    const most = 40
    paragraph(`What has changed: ${changes.slice(0, most).join('; ')}${changes.length > most ? `; and ${changes.length - most} more` : ''}.`, 7.2, MUTED, 2.6)
  }
  if (cert.replacedBy) paragraph(`Superseded. This certificate has been replaced by ${newer ? certNo(newer) : 'a later revision'}${newer?.issued ? `, issued ${dateText(newer.issued)}` : ''}.`, 7.8, RED, 2.4)

  /** There is a schedule of circuits at the back, which is an empty one where it is to be filled in by hand. */
  const scheduled = unwritten || boards(data).length > 0
  /** The extra sheet for a board is the board itself, as it is on paper. What it belongs with stands over that, and there is no page before it. */
  const alone = newest && form.id === 'sheet-board' && !part && !cert.from && !cert.rev && !cert.replacedBy && scheduled
  if (!part && !alone) {
    frontStrip()
    drawFirm()
  }

  // who it is from, on every form: a box left blank is there to be seen, not left out
  function drawFirm() {
    const from: Record<string, string> = { ...co, address: inLines(co.address, co.postcode) }
    if (cert.from && ![co.name, from.address, co.phone, co.registration].some((x) => x?.trim())) return
    const firm = layBoxes(
      [
        { id: 'name', label: 'Company name', type: 'text', w: 6 },
        // whose scheme it is may well be in front of the number, and then there is no empty box for it
        { id: 'scheme', label: 'Registered with', type: 'text', w: 3, quiet: newest && !cert.from },
        { id: 'registration', label: 'Registration number', type: 'text', w: 3 },
        { id: 'address', label: 'Address', type: 'text', w: 4 },
        { id: 'phone', label: 'Phone', type: 'text', w: 2 },
        { id: 'email', label: 'Email', type: 'text', w: 3 },
        { id: 'website', label: 'Website', type: 'text', w: 3, quiet: true },
      ],
      (fd) => from[fd.id],
    )
    sectionTitle('Company details', firm[0].h)
    drawBoxes(firm)
  }

  /** Who signed, for whom, when, and the signature itself. */
  async function drawSigned(role: string) {
    const k = (part: string) => str(data[sigKey(role, part)])
    const sig = await loadImage(k('signature'))
    const { cells, rows: tallest, h: high } = laySigned(role)
    const firm = firmOf(role)
    const more = firm.reduce((n, r) => n + r.h, 0)
    ensure(high + more)
    const full = W() - 2 * M
    const left = full * 0.58
    const cellW = left / 2
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    cells.forEach((c, i) => {
      const cellH = tallest[Math.floor(i / 2)]
      const cx = M + (i % 2) * cellW
      const cy = y + (i < 2 ? 0 : tallest[0])
      doc.rect(cx, cy, cellW, cellH)
      font(6.2, false, MUTED)
      doc.text(T(c.label), cx + 1.5, cy + 3.3)
      font(c.size)
      doc.text(c.lines, cx + 1.5, newest ? cy + 3.9 + Math.max(0, cellH - 4.7 - c.lines.length * lineH(c.size)) / 2 + c.size * 0.3528 : cy + 7.6)
    })
    doc.rect(M + left, y, full - left, high)
    font(6.2, false, MUTED)
    doc.text('Signature', M + left + 1.5, y + 3.3)
    if (sig) {
      const maxW = full - left - 8
      const maxH = high - 6
      const k2 = Math.min(maxW / sig.w, maxH / sig.h)
      try {
        doc.addImage(sig.data, sig.type, M + left + 4, y + 4.5 + (maxH - sig.h * k2) / 2, sig.w * k2, sig.h * k2)
      } catch {
        /* leave the box empty */
      }
    }
    y += high
    if (firm.length) {
      drawBoxes(firm)
      y -= 3
    }
    y += 3.5
  }

  /** What is written in the four boxes beside a signature. A long name or company is set smaller, and has a taller box where that is not enough. */
  function laySigned(role: string) {
    const k = (part: string) => str(data[sigKey(role, part)])
    const cellW = ((W() - 2 * M) * 0.58) / 2
    // whoever puts the supply back on another day may be from anywhere: our own name is not there for them before they are
    const open = role === 'customer' || (newest && role === 'restored' && !k('name').trim())
    const said: [string, string][] = [
      ['Name', k('name')],
      ['Position', k('position')],
      [role === 'customer' ? 'Organisation' : 'For and on behalf of', k('company') || (open ? '' : co.name)],
      ['Date', dateText(k('date'))],
    ]
    const cells = said.map(([label, val]) => {
      let size = 8.8
      font(size)
      let lines = wrap(T(val), cellW - 3)
      if (!newest) return { label, size, lines: lines.slice(0, 2), h: SIGNED / 2 }
      const need = () => 4.7 + lines.length * lineH(size)
      while (size > 6.6 && need() > SIGNED / 2) {
        font((size -= 0.2))
        lines = wrap(T(val), cellW - 3)
      }
      return { label, size, lines, h: Math.max(SIGNED / 2, need()) }
    })
    const rows = [Math.max(cells[0].h, cells[1].h), Math.max(cells[2].h, cells[3].h)]
    return { cells, rows, h: rows[0] + rows[1] }
  }
  /** Another firm that signed for this part, as far as anything has been put in about it. */
  function firmOf(role: string) {
    const has = newest && FIRM_PARTS.some(([part]) => !blank(data[sigKey(role, part)]))
    return has ? layBoxes(FIRM_PARTS.map(([part, label, w]) => ({ id: part, label, type: 'text', w })), (fd) => str(data[sigKey(role, fd.id)])) : []
  }

  /** Who signs it, and how tall each of them is with what they say. */
  function signing(sec: Extract<SectionDef, { kind: 'signatures' }>) {
    // once it is issued, a second pair of eyes that nobody gave is left out. Whoever receives it can still sign by hand, and so
    // can whoever turns the supply back on after an isolation that goes out while the work is being done
    const on = newest ? rolesOn(sec, data) : sec.roles
    const byHand = (r: SignRole) => r.id === 'customer' || (newest && r.id === 'restored')
    const shown = on.filter((r) => cert.status !== 'issued' || !(newest ? mayBeUnsigned(r) : OPTIONAL_ROLES.has(r.id)) || byHand(r) || ['name', 'signature', 'date'].some((k) => str(data[sigKey(r.id, k)]).trim()))
    // the same person for all of it signs once, and whoever receives it has a place of their own beside that
    const once = before ? undefined : asOne(sec, data)
    const roles = once ? [{ ...once.role, id: once.ids[0] }, ...shown.filter((r) => !once.ids.includes(r.id))] : shown
    const boxH = (r: SignRole) => laySigned(r.id).h + firmOf(r.id).reduce((n, x) => n + x.h, 0)
    const words = (r: SignRole) => {
      font(7.4, false, MUTED)
      return r.declaration ? wrapWell(T(r.declaration), W() - 2 * M) : []
    }
    const needs = (r: SignRole, most = 6) => 6.4 + Math.min(words(r).length, most) * lineH(7.4) + boxH(r)
    return { roles, boxH, words, needs }
  }
  /** A table with too many columns for an upright page, where there is something in it or it is to be written in by hand. */
  const onSide = (x: SectionDef) => x.kind === 'table' && !!x.wide && (unwritten || saidRows(x, data).length > 0)
  /** It has pages of its own, which lie on their side. */
  const aside = (x: SectionDef) => (x.kind === 'boards' ? scheduled : onSide(x))
  /** No more upright pages come after it. */
  const isLast = (sec: SectionDef) => newest && order.slice(order.indexOf(sec) + 1).every(aside)
  /**
   * A signature by itself on the last page says nothing of what it is for. This is how much room the signatures take where they come straight
   * after a part and nothing comes after them, for the end of that part to go over the page with them, or the whole of it where it is short.
   */
  function signsAfter(sec: SectionDef): number {
    const next = order[order.indexOf(sec) + 1]
    const own = copiedAfter(sec)
    if (next?.kind !== 'signatures' || !isLast(next)) return own
    const { roles, needs } = signing(next)
    const all = 3.5 + 8.2 + over(next) + roles.reduce((n, r) => n + needs(r, Infinity) + 3.5, copiedAfter(next) || -3.5)
    return own + (roles.length && all + 30 <= H() - FOOT - TOP - 8.2 ? all : 0)
  }
  /** A part that is not split over two pages where the signatures come after it. */
  const SHORT = 60
  /** One that never is. */
  const FEW = 45

  // the schedules of circuits go at the back, on pages of their own that lie on their side, and any other table that does before them. Where
  // there is no board that is said in its place among the rest, and not by itself on a page at the end
  const back = (x: SectionDef) => (x.kind === 'boards' ? (newest && !scheduled ? 0 : 2) : x.kind === 'table' && x.wide ? 1 : 0)
  /** What is said once of a certificate that was copied from another app. */
  const saysOfCopy = (): string[] => {
    // a letter that was put right is not what the original says, and whoever is given this has to know that
    const right = fixedWords(data, cert.from?.fixed)
    return !cert.from ? [] : [cert.from.model ?? '', cert.from.quiet ? '' : `This is a copy, laid out afresh, of the certificate made in ${cert.from.app}. It says what that one says${right ? ', but for what stood in the wrong box' : ''}, and the original is kept with it.${right ? ` ${right}` : ''}`].filter(Boolean)
  }
  const copied = () => saysOfCopy().forEach((x) => paragraph(x, 7.6, MUTED, 1.8))
  /** How much room that takes where it comes straight after this part. It goes over the page with the end of the part, and never by itself. */
  function copiedAfter(sec: SectionDef): number {
    const next = order[order.indexOf(sec) + 1]
    const here = sec === words || (!told && (!next || (next.kind === 'boards' && boards(data).length > 0)))
    return newest && here ? saysOfCopy().reduce((n, x) => n + paragraphHeight(x, 7.6, 1.8), 0) : 0
  }
  /** Filled in by hand, it has on it whatever waits for an answer that nobody has given yet, such as the lists for each kind of visit. One that waits for itself is only there with something in it. */
  const waits = (when: string | undefined, id?: string): boolean => {
    const of = unwritten && when ? /^[^!=]+/.exec(when)?.[0] : undefined
    return !!of && of !== id && blank(data[of])
  }
  const now = partsOn(form, data)
  const parts = newest ? form.sections.filter((x) => now.includes(x) || (x.kind === 'checklist' && waits(x.when))) : form.sections
  const words = parts.filter((x) => x.kind === 'text').at(-1)
  let told = !newest || !!words || !!part
  /** One tester does everything more often than not, and is then against each of the tests: a box with nothing in it would leave it open what was used. Where there is no rod there was nothing to measure of one. */
  const every = newest && !cert.from && !notHere(data.instMft) ? str(data.instMft).trim() : ''
  const saidIn = (fd: FieldDef): unknown => {
    if (!every || !FOR_ONE_TEST.test(fd.id) || !blank(data[fd.id])) return boxValue(fd, data, cert.status === 'issued')
    return fd.id === 'instElectrode' && !/electrode/i.test(str(data.meansEarthing)) ? 'N/A' : every
  }
  const boxesOf = (x: Extract<SectionDef, { kind: 'fields' }>) => layBoxes(x.fields.filter((f) => askedFor([f], data).length > 0 || waits(f.when, f.id)), saidIn)
  // a part that prints nothing is left out, as what is before it would not be known for the last thing there is. A copy ends with one of those, for what ours has no box for
  const printed = (x: SectionDef) => !newest || (x.kind === 'fields' ? boxesOf(x).length > 0 : x.kind !== 'signatures' || signing(x).roles.length > 0)
  const order = parts.filter(printed).sort((a, b) => back(a) - back(b))
  for (const sec of order) {
    if ((part || alone) && sec.kind !== 'boards') continue
    // the testers are named on the schedules, where there are any
    if (sec.id === 'instruments' && scheduled && form.sections.some((x) => x.kind === 'boards')) continue
    // before the schedules, which fill the pages that they are on
    if (!told && sec.kind === 'boards' && boards(data).length) {
      copied()
      told = true
    }
    if (sec.kind !== 'boards') orient(onSide(sec))
    switch (sec.kind) {
      case 'fields': {
        const list = boxesOf(sec)
        if (!list.length) break
        const [all, signs] = [list.reduce((n, r) => n + r.h, 0), signsAfter(sec)]
        // the heading and its note stay with the first row of boxes, or with the start of one that runs over a page. A few boxes are not parted, and what has more of them is not begun for one row, as no table is
        const first = list.slice(0, newest ? 2 : 1).reduce((n, r) => n + r.h, 0)
        sectionTitle(sec.title, over(sec) + (signs && all <= SHORT ? all + signs : newest && all <= FEW ? all : Math.min(first, 40)))
        under(sec)
        drawBoxes(list, newest ? sec.title : undefined, signs)
        if (sec.fields.some((fd) => isExpectedIn(data, fd.id))) {
          y -= 1.4
          paragraph(EXPECTED_NOTE, 7.6, INK, 2.4)
        }
        break
      }

      case 'checklist': {
        if (newest) {
          await drawList(sec)
          break
        }
        const noOf = (it: CheckItem) => it.as ?? itemLabel(it.no)
        const body: RowInput[] = allItems(sec, data).map((it) =>
          it.note
            ? [{ content: T(it.text), colSpan: 3, styles: { fontSize: 6.4, textColor: MUTED } } as CellDef]
            : it.head
            ? [
                { content: T(noOf(it)), styles: { fontStyle: 'bold', fillColor: [244, 245, 248] } } as CellDef,
                { content: T(it.text + (it.ref ? ` (${it.ref})` : '')), colSpan: 2, styles: { fontStyle: 'bold', fillColor: [244, 245, 248] } } as CellDef,
              ]
            : [T(noOf(it)), T(it.text + (it.ref ? ` (${it.ref})` : '')), T(data[chkKey(sec.id, it.no)])],
        )
        const t = layTable(
          {
            head: [['Item', 'Description', 'Outcome']],
            body,
            styles: { font: FONT, fontSize: 7.2, cellPadding: 0.72, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
            columnStyles: { 0: { cellWidth: 13 }, 2: { cellWidth: 17, halign: 'center', fontStyle: 'bold' } },
            didParseCell: (h) => {
              if (h.section === 'body' && h.column.index === 2) {
                const raw = Array.isArray(h.row.raw) ? str((h.row.raw as unknown[])[2]) : ''
                const c = outcomeColour(FONT === 'helvetica' ? (raw === 'OK' ? '✓' : raw === 'X' ? '✗' : raw) : raw)
                if (c && isCode(raw)) Object.assign(h.cell.styles, { fillColor: c, textColor: WHITE })
                else if (c) h.cell.styles.textColor = c
              }
            },
          },
          sec.title,
        )
        sectionTitle(sec.title, (sec.note ? paragraphHeight(sec.note) : 0) + topOf(t, 3))
        if (sec.note) paragraph(sec.note)
        drawTable(t)
        // who looked: whoever signs for the inspection, unless it says somebody else
        const by = data[sigKey(sec.id, 'name')] !== undefined ? sec.id : 'inspector'
        if (!before && sec.outcomes.includes('C1') && str(data[sigKey(by, 'name')]).trim()) {
          ensure(5 + SIGNED)
          font(8.8, true)
          doc.text('Inspected by', M, y + 3)
          y += 4.6
          await drawSigned(by)
        }
        break
      }

      case 'table': {
        if (newest) {
          drawColumns(sec)
          break
        }
        const list = rows(data, sec.id)
        const note = sec.note ? paragraphHeight(sec.note) : 0
        if (!list.length) {
          sectionTitle(sec.title, note + 6)
          if (sec.note) paragraph(sec.note)
          paragraph('Nothing recorded.', 8, INK, 2.5)
          break
        }
        const totalW = sec.columns.reduce((n, c) => n + (c.w ?? 4), 0)
        const avail = W() - 2 * M
        const t = layTable(
          {
            head: [sec.columns.map((c) => T(c.label))],
            body: list.map((r) => sec.columns.map((c) => T(c.type === 'date' ? dateText(str(r[c.id])) : r[c.id]))),
            styles: { font: FONT, fontSize: sec.columns.length > 7 ? 6.8 : 7.8, cellPadding: 1, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
            columnStyles: Object.fromEntries(sec.columns.map((c, i) => [i, { cellWidth: (avail * (c.w ?? 4)) / totalW, halign: c.type === 'tick' ? 'center' : 'left' }])),
            didParseCell: (h) => {
              if (h.section !== 'body') return
              const col = sec.columns[h.column.index]
              if (col) keepWhole(h.cell, (avail * (col.w ?? 4)) / totalW, 1)
              const c = outcomeColour(str(list[h.row.index]?.[col?.id]))
              if (c) h.cell.styles.textColor = c
            },
          },
          sec.title,
        )
        sectionTitle(sec.title, note + topOf(t))
        if (sec.note) paragraph(sec.note)
        drawTable(t)
        break
      }

      case 'boards': {
        const list = unwritten && !boards(data).length ? [{ id: '', f: {}, circuits: [{}] }] : boards(data)
        if (!list.length) {
          orient(false)
          sectionTitle(sec.title)
          paragraph('No schedule recorded on this certificate.', 8, INK, 2.5)
          break
        }
        const signed = form.sections.flatMap((x) => (x.kind === 'signatures' ? x.roles : [])).find((r) => TESTED.has(r.id))
        const by = (part: string) => str(data[sigKey(signed!.id, part)])
        const whole = signed && { name: by('name'), position: by('position'), date: dateText(by('date')), signature: await loadImage(by('signature')) }
        const fields = before ? BOARD_BEFORE : BOARD_FIELDS.filter((f) => f.id !== 'other').map((f) => (newest && BOARD_PRINT[f.id] ? { ...f, w: BOARD_PRINT[f.id] } : f))
        const belongs = alone ? form.sections.flatMap((x) => (x.kind === 'fields' && x.id === 'belongs' ? x.fields.map((f) => ({ ...f, ...BELONGS_PRINT[f.id] })) : [])) : []
        const only = alone ? str(signed?.declaration) : ''
        const used = form.sections.find((x) => x.id === 'instruments')
        for (const [n, board] of list.entries()) {
          newPage(true)
          const about = [...layBoxes(belongs, (fd) => data[fd.id], 24, true), ...layBoxes(fields, (fd) => board.f[fd.id], 24, true)]
          const [name, position, date, signature] = BOARD_TESTER.map((k) => board.f[k] ?? '')
          const tester = board.f.byName !== undefined ? { name, position, date: dateText(date), signature: await loadImage(signature) } : whole
          drawSchedule({
            doc,
            font,
            T,
            M,
            top: TOP_WIDE,
            bottom: H() - FOOT,
            title: `${sec.title} — ${board.f.name || 'Distribution board'}`,
            board,
            least: part?.each[n],
            even: newest,
            boxes: {
              h: about.reduce((n, x) => n + x.h, 0) + (only ? paragraphHeight(only, 6.8, 1) : 0),
              draw: (at) => {
                y = at
                if (only) paragraph(only, 6.8, MUTED, 1)
                drawBoxes(about)
              },
            },
            heading: (text, at) => {
              y = at
              sectionTitle(text, 0)
            },
            newPage: () => newPage(true),
            instruments: used?.kind === 'fields' ? used.fields.map((fd) => [fd.label, str(saidIn(fd))]) : undefined,
            tester,
          })
        }
        break
      }

      case 'observations': {
        const list = numbered(observations(data))
        const urgent = (x: (typeof list)[number]) => x.o.code === 'C1' || x.o.code === 'C2'
        // one copied from another app keeps the numbers and the lists that had
        const own = list.some((x) => x.o.n)
        const toWrite = numbered(Array.from({ length: 7 }, () => ({ code: '', text: '', where: '', item: '' }))).map((x) => ({ ...x, says: '' }))
        const lists: [string, typeof list][] = own ? [...new Set(list.map((x) => x.o.board ?? ''))].map((b) => [b && `${b} — observations`, list.filter((x) => (x.o.board ?? '') === b)]) : [['', list]]
        // on the report of before this one it was called for, and a copy of one says so still
        const advised = newest && isAdvice(form.id) && (!cert.from || cert.from.standard.includes(STANDARD))
        const stand = `C1 Danger present: risk of injury, immediate remedial action required · C2 Potentially dangerous: urgent remedial action required · C3 Improvement recommended · FI Further investigation ${advised ? 'advised' : 'required'}`
        const parts: [string, typeof list][] =
          form.assess && !own && (before || list.length) ? [['Part 1 — Observations classified C1 or C2', list.filter(urgent)], ['Part 2 — Observations classified C3 or FI', list.filter((x) => !urgent(x))]] : lists
        for (const [i, [title, of]] of parts.entries()) {
          const t = of.length ? obsTable(of, sec.title) : unwritten ? obsTable(toWrite, sec.title, BY_HAND) : undefined
          // what stands over a table goes with the first of its rows, and with nothing found the meaning of the codes goes with what says so
          const top = (title ? 4.6 : 0) + (t ? topOf(t) : 6 + (newest && !list.length ? paragraphHeight(stand, 6.6, 0) : 0))
          if (!i) {
            sectionTitle(sec.title, (sec.note ? paragraphHeight(sec.note) : 0) + top)
            if (sec.note) paragraph(sec.note)
          }
          if (title) {
            const on = doc.getNumberOfPages()
            ensure(top)
            if (newest && doc.getNumberOfPages() > on) sectionTitle(`${sec.title} (continued)`, 0)
            font(8.4, true)
            doc.text(T(title), M, y + 3)
            y += 4.6
          }
          if (t) drawTable(t)
          else paragraph(title ? 'None.' : saysNone(form, sec, cert), 8, INK, 2.5)
        }
        // what each code asks for, and of which
        if (!before && (form.assess || sec.asks) && list.length) {
          for (const [title, of] of lists) {
            const asks = layBoxes(
              asksOn(advised, newest && !cert.from).map(([id, label]) => ({ id, label: title ? `${label} (${title.split(' — ')[0]})` : label, type: 'text', w: 3 })),
              (fd) => of.filter((x) => x.o.code === fd.id).map((x) => x.says).join(', ') || 'None',
            )
            // what the codes stand for goes with them
            roomUnder(sec.title, asks[0].h + (newest && of === lists.at(-1)![1] ? 3 + paragraphHeight(stand, 6.6, 0) : 0))
            drawBoxes(asks)
          }
        }
        paragraph(stand, 6.6, MUTED, newest ? 3 : 1.6, newest ? sec.title : undefined)
        break
      }

      case 'signatures': {
        const { roles, boxH, words, needs } = signing(sec)
        if (newest && !roles.length) break
        const after = copiedAfter(sec) && 3.5 + copiedAfter(sec)
        /** How much has to be left for one of them. The last is not by itself on a page where the one before it can go with it. */
        const keep = (i: number) => {
          const two = isLast(sec) && i === roles.length - 2 ? needs(roles[i]) + 3.5 + needs(roles[i + 1]) + after : 0
          return two && two <= H() - FOOT - TOP - 8.2 - over(sec) ? two : roles[i] ? needs(roles[i]) + (i === roles.length - 1 ? after : 0) : 0
        }
        sectionTitle(sec.title, over(sec) + keep(0))
        under(sec)
        for (const [i, r] of roles.entries()) {
          const high = boxH(r)
          const on = doc.getNumberOfPages()
          ensure(keep(i))
          if (newest && doc.getNumberOfPages() > on) sectionTitle(`${sec.title} (continued)`, 0)
          const decl = words(r)
          font(8.8, true)
          doc.text(T(r.label), M, y + 3.2)
          y += 5.2
          font(7.4, false, MUTED)
          for (const ln of decl) {
            ensure(lineH(7.4) + high + (i === roles.length - 1 ? after : 0))
            doc.text(ln, M, y + 7.4 * 0.3528)
            y += lineH(7.4)
          }
          y += 1.2
          await drawSigned(r.id)
        }
        break
      }

      case 'text': {
        const whole = (size: number, gap: number) => sec.body.reduce((n, x) => n + paragraphHeight(x, size, gap), -gap)
        const signs = signsAfter(sec)
        const room = H() - FOOT - y - 8.2 - signs
        // it is set a little smaller where that keeps the last few lines of it from having a page to themselves
        const [size, gap] = newest && whole(7.6, 1.8) > room && whole(7.1, 1.2) <= room ? [7.1, 1.2] : [7.6, 1.8]
        // it stays together with its heading, so what does not go in under the rest has a page of its own. Of what is longer than a page two
        // lines of a paragraph stay together at either end of one, and the next begins with its heading again
        const all = whole(size, gap) + signs
        sectionTitle(sec.title, newest && all <= H() - FOOT - (landscape ? TOP_WIDE : TOP) - 8.2 ? all : 16)
        for (const para of sec.body) paragraph(para, size, MUTED, gap, newest ? sec.title : undefined)
        if (!newest || sec === words) copied()
        y += 1.5
        break
      }
    }
  }
  if (!told) copied()

  /** How much room is taken by what stands between a heading and what is under it: its note, and what the letters in it stand for. */
  function over(sec: SectionDef): number {
    const key = newest && keyOf(sec)
    return (sec.note ? (sec.loud ? loudLines(sec.note).length * lineH(LOUD) + 2 : paragraphHeight(sec.note)) : 0) + (key ? paragraphHeight(key, 6.6) : 0)
  }
  /** What the letters in a part stand for. A limit may be on any line of ticks, and the forms where one is seldom needed say nothing of it. */
  function keyOf(sec: SectionDef): string {
    const limited = sec.kind === 'table' && !/\bLIM\b/.test(sec.key ?? '') && rowsOf(sec, data).some((r) => sec.columns.some((c) => r[c.id] === 'LIM'))
    const of = sec.kind === 'table' ? sec.columns.filter((c) => c.key && rowsOf(sec, data).some((r) => !blank(r[c.id]))).map((c) => c.key) : []
    const says = [sec.key ?? '', ...of, limited ? 'LIM: it could not be tested.' : ''].filter((x): x is string => !!x)
    // one that does not end as a sentence is parted from the next as the pieces of it are
    return says.map((x, i) => (i === says.length - 1 || x.endsWith('.') ? x : `${x} ·`)).join(' ')
  }
  function loudLines(text: string): string[] {
    font(LOUD, true, INK)
    return wrapWell(T(text), W() - 2 * M)
  }
  function under(sec: SectionDef) {
    if (sec.note && sec.loud) {
      for (const ln of loudLines(sec.note)) {
        doc.text(ln, M, y + LOUD * 0.3528)
        y += lineH(LOUD)
      }
      y += 2
    } else if (sec.note) paragraph(sec.note)
    const key = newest && keyOf(sec)
    if (key) paragraph(key, 6.6)
  }

  /** A list of items with what each came to. The clauses and who each is for have columns of their own where the list has them. */
  async function drawList(sec: Extract<SectionDef, { kind: 'checklist' }>) {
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
      const on = sec.pick ? !blank(data[chkKey(sec.id, it.no)]) : !notHere(data[chkKey(sec.id, it.no)])
      const words = T(
        [
          it.text + (it.ref && !sec.clause ? ` (${it.ref})` : ''),
          ...(it.asks && (v || unwritten || (on && !cert.from)) ? [`${it.asks}: ${v ? (it.unit && /\d/.test(v) && !unitOn(v) ? `${v} ${it.unit}` : v) : unwritten ? '………………' : '—'}`] : []),
          ...(rem ? [`Note: ${rem}`] : []),
        ].join('\n'),
      )
      return held(words)
    }
    const came = (it: CheckItem) => T(data[chkKey(sec.id, it.no)])
    const last = sec.ticked ?? (sec.pick ? 'Applies' : 'Outcome')
    font(7.2, true)
    const wide = Math.min(36, Math.max(17, ...items.map((it) => doc.getTextWidth(came(it)) + 3)))
    const styles: UserOptions['styles'] = { font: FONT, fontSize: 7.2, cellPadding: 0.72, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' }
    const HEADING: CellDef['styles'] = { fontStyle: 'bold', fillColor: [244, 245, 248] }
    /** The colour of what an item came to: a code is white on its colour, and the rest are written in it. */
    const paint = (h: CellHookData, raw: string) => {
      const c = outcomeColour(FONT === 'helvetica' ? (raw === 'OK' ? '✓' : raw === 'X' ? '✗' : raw) : raw)
      if (c && isCode(raw)) Object.assign(h.cell.styles, { fillColor: c, textColor: WHITE })
      else if (c) h.cell.styles.textColor = c
    }
    const one = () => {
      const cols = [...(numbers ? ['Item'] : []), 'Description', ...(clause ? [clause] : []), ...(sec.who ? [sec.who] : []), last]
      const n = cols.length
      font(7.2, true)
      const narrow = (label: string, of: (it: CheckItem) => string | undefined, least: number, most: number) => {
        font(7.2, true)
        const head = Math.max(...label.split(' ').map((x) => doc.getTextWidth(T(x))))
        font(7.2)
        return Math.min(most, Math.max(least, head + 2, ...items.map((it) => doc.getTextWidth(T(of(it) ?? '')) + 2)))
      }
      const at = numbers ? 1 : 0
      return layTable(
        {
          head: [cols.map((c) => T(c))],
          body: items.map((it): RowInput =>
            it.note
              ? [{ content: T(it.text), colSpan: n, styles: { fontSize: 6.4, textColor: MUTED } } as CellDef]
              : it.head
                ? [...(numbers ? [{ content: noOf(it), styles: HEADING } as CellDef] : []), { content: T(it.text + (it.ref ? ` (${it.ref})` : '')), colSpan: n - at, styles: HEADING } as CellDef]
                : [...(numbers ? [noOf(it)] : []), said(it), ...(clause ? [T(it.ref)] : []), ...(sec.who ? [T(it.who)] : []), came(it)],
          ),
          styles,
          columnStyles: {
            ...(numbers ? { 0: { cellWidth: narrow('Item', (it) => (it.note || it.head ? '' : noOf(it)), 11, 16) } } : {}),
            ...(clause ? { [at + 1]: { cellWidth: narrow(clause, (it) => (it.note || it.head ? '' : it.ref), 14, 32) } } : {}),
            ...(sec.who ? { [n - 2]: { cellWidth: narrow(sec.who, (it) => it.who, 12, 30), halign: 'center' as const } } : {}),
            [n - 1]: { cellWidth: wide, halign: 'center', fontStyle: 'bold' },
          },
          didParseCell: (h) => {
            const it = h.section === 'body' ? items[h.row.index] : undefined
            if (it && !it.head && !it.note && h.column.index === n - 1) paint(h, came(it))
          },
        },
        sec.title,
      )
    }
    const two = () => {
      const [a, b] = halves(items)
      const gap: CellDef = { content: '', styles: { lineWidth: 0, fillColor: false } }
      const n = numbers ? 3 : 2
      const side = (it: CheckItem | undefined): (CellDef | string)[] =>
        !it
          ? Array.from({ length: n }, () => ({ ...gap }))
          : it.note
            ? [{ content: T(it.text), colSpan: n, styles: { fontSize: 6.4, textColor: MUTED } } as CellDef]
            : it.head
              ? [...(numbers ? [{ content: noOf(it), styles: HEADING } as CellDef] : []), { content: T(it.text), colSpan: 2, styles: HEADING } as CellDef]
              : [...(numbers ? [noOf(it)] : []), said(it), came(it)]
      const head = [...(numbers ? ['Item'] : []), 'Description', last].map((c) => T(c))
      const room = (W() - 2 * M - 3) / 2
      const widths = [...(numbers ? [11] : []), room - (numbers ? 11 : 0) - wide, wide]
      return layTable(
        {
          head: [[...head, gap, ...head]],
          body: Array.from({ length: Math.max(a.length, b.length) }, (_, i): RowInput => [...side(a[i]), gap, ...side(b[i])]),
          styles,
          columnStyles: Object.fromEntries([...widths, 3, ...widths].map((w, i) => [i, { cellWidth: w, ...(i === n - 1 || i === 2 * n ? { halign: 'center' as const, fontStyle: 'bold' as const } : {}) }])),
          didParseCell: (h) => {
            if (h.section !== 'body' || (h.column.index !== n - 1 && h.column.index !== 2 * n)) return
            const it = (h.column.index === n - 1 ? a : b)[h.row.index]
            if (it && !it.head && !it.note) paint(h, came(it))
          },
        },
        sec.title,
      )
    }
    let t = sec.cols === 2 ? two() : one()
    // two lists side by side are only read as such where the whole of them is on one page
    const page = H() - FOOT - 1 - TOP - 8.2 - over(sec)
    let whole = tall(t.head) + tall(t.body)
    const beside = sec.cols === 2 && whole <= page
    if (sec.cols === 2 && !beside) {
      t = one()
      whole = tall(t.head) + tall(t.body)
    }
    const signs = signsAfter(sec)
    // a table stops a millimetre short of the foot of the page
    const all = whole + 1 + (over(sec) + whole + signs <= page ? signs : 0)
    // a few lines are not parted, as a few boxes are not
    sectionTitle(sec.title, over(sec) + (beside || whole <= (signs ? SHORT : FEW) ? all : Math.max(topOf(t, 3), bind(t, signs, (i) => !!items[i].head))))
    under(sec)
    drawTable(t)
    // who looked: whoever signs for the inspection, unless it says somebody else. Filled in by hand, it has a place for them to sign
    const by = data[sigKey(sec.id, 'name')] !== undefined ? sec.id : 'inspector'
    const blankFor = unwritten && form.sections.some((x) => x.kind === 'signatures' && x.roles.some((r) => r.id === by))
    if (sec.outcomes.includes('C1') && (blankFor || str(data[sigKey(by, 'name')]).trim())) {
      roomUnder(sec.title, 5 + laySigned(by).h)
      font(8.8, true)
      doc.text('Inspected by', M, y + 3)
      y += 4.6
      await drawSigned(by)
    }
  }

  /** A table, on its side where it says so, with headings that stand on end where there is no room for them to lie. */
  function drawColumns(sec: Extract<SectionDef, { kind: 'table' }>) {
    const said = saidRows(sec, data)
    // of what there is a lot of, such as every device there is, there are lines to write on down to the foot of the page. Headings that stand on end take up too much of it to tell
    const down = sec.columns.some((c) => c.upright) ? 0 : Math.floor((H() - FOOT - y - 8.2 - over(sec) - 10) / BY_HAND)
    const empty = sec.none ? 4 : sec.columns.length > 7 || sec.id === 'devices' ? (down < 6 ? 16 : down) : 6
    const list: Record<string, string>[] = said.length || !unwritten ? said : Array.from({ length: empty }, () => ({}))
    if (!list.length) {
      sectionTitle(sec.title, over(sec) + 6 + signsAfter(sec))
      under(sec)
      paragraph(sec.none ?? 'Nothing recorded.', 8, INK, 2.5)
      return
    }
    // a column that is for the odd line only is there where one of them has something in it, and so is any on a copy, as the original may never have had it
    const some = sec.columns.filter((c) => (!c.quiet && !cert.from && holds(c.when, data)) || list.some((r) => !blank(r[c.id])))
    const cols = some.length ? some : sec.columns
    const room = W() - 2 * M
    const size = tableSize(room, cols.length)
    const pad = size < 7 ? 0.8 : 1
    const shown = (r: Record<string, string>, c: ColumnDef) => T(c.type === 'date' ? dateText(str(r[c.id])) : r[c.id])
    const wordWidth = (text: string, at: number, bold = false) => {
      font(at, bold)
      return Math.max(0, ...text.split(/\s+/).map((x) => doc.getTextWidth(x)))
    }
    const HEAD_LEAST = 5.4
    const heads = cols.map((c) => (c.upright ? 3.4 : wordWidth(T(c.label), HEAD_LEAST, true)) + 2 * pad + 0.3)
    const least = cols.map((c, i) => Math.max(heads[i], ...list.map((r) => Math.min(24, wordWidth(shown(r, c), Math.max(5.6, size * 0.8))) + 2 * pad + 0.3)))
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
      while (h < 58 && (wrap(T(c.label), h - 2).length > most || wordWidth(T(c.label), UP, true) > h - 2)) h += 1
      font(UP, true)
      return { h, lines: wrap(T(c.label), h - 2) }
    })
    const headH = Math.max(0, ...onEnd.map((x) => x?.h ?? 0))
    let [of, from] = [0, 0]
    const overs = sec.groups?.map(([label, n]) => [label, sec.columns.slice(of, (of += n)).filter((c) => cols.includes(c)).length] as const).filter(([, n]) => n)
    const top = overs?.some(([label]) => label) ? overs : undefined
    const spans = top?.map(([label, n]) => ({ label, n, at: (from += n) - n }))
    const alone = new Set(spans?.flatMap((g) => (g.label ? [] : Array.from({ length: g.n }, (_, i) => g.at + i))) ?? [])
    const head: RowInput[] = spans
      ? [
          spans.flatMap((g): CellDef[] => (g.label ? [{ content: T(g.label), colSpan: g.n, styles: { halign: 'center' } }] : cols.slice(g.at, g.at + g.n).map((c) => ({ content: T(c.label), rowSpan: 2 })))),
          cols.flatMap((c, i) => (alone.has(i) ? [] : [T(c.label)])),
        ]
      : [cols.map((c) => T(c.label))]
    /** `between`: how much room there is over and under what is written on a line. */
    const lay = (between: number) => layTable(
      {
        head,
        body: list.map((r) => cols.map((c) => shown(r, c))),
        ...(said.length ? {} : { bodyStyles: { minCellHeight: BY_HAND } }),
        styles: { font: FONT, fontSize: size, cellPadding: { horizontal: pad, vertical: between }, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
        columnStyles: Object.fromEntries(cols.map((c, i) => [i, { cellWidth: widths[i], halign: c.type === 'tick' || c.id === sec.numbered ? 'center' : 'left' }])),
        didParseCell: (h) => {
          const i = h.column.index
          const col = cols[i]
          if (!col) return
          if (h.section === 'head') {
            // what stands over several of them is not one of the headings
            if (h.cell.colSpan > 1 || (spans && !h.row.index && !alone.has(i))) return
            const end = onEnd[i]
            if (end) {
              h.cell.text = ['']
              h.cell.styles.minCellHeight = headH
            } else fit(h.cell, widths[i], Math.min(size, 7), HEAD_LEAST, true)
            return
          }
          const raw = str(list[h.row.index]?.[col.id])
          keepWhole(h.cell, widths[i], pad)
          if (h.cell.styles.fontSize === size) fit(h.cell, widths[i], size, 5.6, false)
          const c = col.fact ? undefined : (outcomeColour(raw) ?? (col.type === 'select' ? wordColour(raw) : undefined))
          if (c) h.cell.styles.textColor = c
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
      sec.title,
    )
    const pagesOf = (x: Table) => {
      const page = H() - FOOT - 1 - (landscape ? TOP_WIDE : TOP) - 8.2 - tall(x.head)
      return rowsOnPages(x.body.map((r) => r.height), Math.min(page, H() - FOOT - 1 - y - 8.2 - tall(x.head)) - over(sec), page)
    }
    let t = lay(pad)
    // lines to write on that go down to the foot of the page do not go over it, and on a page that lies on its side they always go down to the foot
    if (!said.length && (empty === down || landscape)) {
      list.length = pagesOf(t)[0]
      t = lay(pad)
    }
    // a few lines by themselves on the last page go back with the others where the lines can stand a little closer for it. Where they can not, some more go over with them
    const thin = newest && endsThin(pagesOf(t))
    if (thin) for (let between = pad - 0.1; between > 0.45 && endsThin(pagesOf(t)); between -= 0.1) {
      const closer = lay(between)
      if (pagesOf(closer).length < pagesOf(t).length) t = closer
    }
    // one whose lines are always the same ones is read as a whole, so it is not split over two pages
    const [whole, signs] = [tall(t.head) + tall(t.body), signsAfter(sec)]
    sectionTitle(sec.title, over(sec) + ((sec.fixed || signs) && whole <= SHORT ? whole + 1 + signs : Math.max(topOf(t), bind(t, signs, undefined, thin ? FEW_ROWS + 1 : 2))))
    under(sec)
    drawTable(t)
  }

  // ───────── Photos ─────────

  if (photos.length) {
    // those of a danger go in one row on the page that says what to do about it, where there are no more than four: what is handed over is one sheet of paper
    const beside = newest && form.id === 'danger' && photos.length <= 4 && !landscape && H() - FOOT - y >= 60
    if (!beside) newPage(false)
    sectionTitle('Photographs')
    // two side by side, and a single one as large as there is room for
    const gap = beside ? 4 : 6
    const across = beside ? photos.length : photos.length === 1 ? 1 : 2
    const maxW = (W() - 2 * M - gap * (across - 1)) / across
    const list = numbered(observations(data))
    for (let i = 0; i < photos.length; i += across) {
      const row = await Promise.all(
        photos.slice(i, i + across).map(async (x, n) => {
          const img = await loadImage(await getPicture(x.id).catch(() => undefined))
          const q = list.find((y) => y.n === x.item)
          const o = q?.o
          font(8)
          return { img, words: wrap(T(`Photo ${i + n + 1}${x.item ? ` — observation ${q?.says ?? x.item}` : ''}${o?.code ? ` (${o.code})` : ''}${x.caption ? `: ${x.caption}` : ''}`), maxW) }
        }),
      )
      const upright = row.every(({ img }) => !img || img.h > img.w)
      const below = 1.4 + Math.max(...row.map((x) => x.words.length)) * lineH(8)
      const maxH = beside ? Math.min(110, H() - FOOT - y - below - 1) : across === 1 ? 110 : upright ? 88 : 68
      const size = (img: (typeof row)[number]['img']) => (img ? Math.min(maxW / img.w, maxH / img.h) : 0)
      const pics = Math.max(...row.map(({ img }) => (img ? img.h * size(img) : 12)))
      ensure(pics + below + (beside ? 0 : 5))
      row.forEach(({ img, words }, n) => {
        const x = M + n * (maxW + gap)
        if (img) {
          try {
            doc.addImage(img.data, img.type, x, y, img.w * size(img), img.h * size(img))
          } catch {
            /* the words still say what it was of */
          }
        } else {
          doc.setDrawColor(...LINE)
          doc.setLineWidth(0.2)
          doc.rect(x, y, maxW, 12)
          font(7.6, false, MUTED)
          doc.text(wrap(T('This photo is not kept on the device this was printed from.'), maxW - 6), x + 3, y + 5)
        }
        font(8)
        doc.text(words, x, y + (img ? img.h * size(img) : 12) + 1.4 + 8 * 0.3528)
      })
      y += pics + below + 5
    }
  }

  // ───────── Header, footer and draft mark on every page ─────────

  const logo = await loadImage(co.logo)
  // the page that every one of them starts with has nothing on it
  if (part || alone) doc.deletePage(1)
  const pages = doc.getNumberOfPages()
  const no = certNo(cert)
  // the address on the certificate itself: the project's may have been changed since
  const address = (placeOn(data) || p.siteAddress).split('\n')[0].trim()
  const state = cert.replacedBy
    ? `SUPERSEDED${newer ? ` by ${certNo(newer)}` : ''}`
    : cert.status === 'issued' && cert.issued
      ? `Issued ${dateText(cert.issued)}${cert.rev && cert.firstIssued ? ` · first issued ${dateText(cert.firstIssued)}` : ''}`
      : cert.status === 'draft'
        ? 'DRAFT — not for issue'
        : cert.from
          ? ''
          : 'Not yet issued'
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    const w = W()
    const h = H()
    let x = M
    // on its side: nearer the top, and less of it
    const wide = w > h
    const up = wide ? 2.6 : 0
    const tall = wide ? 13.4 : 18.4
    const line = wide ? 20.6 : 29.2
    if (logo) {
      const k = Math.min(34 / logo.w, tall / logo.h)
      try {
        doc.addImage(logo.data, logo.type, M, (wide ? 6 : 9) + (tall - logo.h * k) / 2, logo.w * k, logo.h * k)
        x = M + logo.w * k + 3.5
      } catch {
        /* no logo */
      }
    }
    // the title takes only as much of the width as its two lines need, and leaves the rest to the company
    font(11, true)
    let rightW = wide ? 120 : 66
    const called = T(form.title.toUpperCase())
    const longest = (x: readonly string[]) => Math.max(...x.map((s) => doc.getTextWidth(s)))
    // one that says what it is about, and then which certificate of that, has a line for each, in letters a little smaller where that is what it takes
    const both = form.title.split(' — ').map((s) => T(s.toUpperCase()))
    const two = newest && !wide && both.length === 2 && longest(both) <= 118 && wrap(called, rightW).length > 1 ? both : undefined
    const smaller = two ? Math.min(1, 108 / longest(two)) : 1
    if (two) rightW = Math.max(rightW, longest(two) * smaller)
    while (!two && rightW < 108 && wrap(called, rightW).length > 2) rightW += 3
    // on its side there is only room for one line of it
    let head = 11 * smaller
    while (wide && head > 8 && doc.getTextWidth(called) > rightW) font((head -= 0.2), true)
    // a longer name still has more of the width there, and on an upright page a third line in smaller letters
    if (newest && wide) while (rightW < 176 && doc.getTextWidth(called) > rightW) rightW += 3
    const three = newest && !wide && !two && wrap(called, rightW).length > 2
    // any other that takes two lines is broken where they come out nearest to the same
    const each = newest && !wide && !two && !three && doc.getTextWidth(called) > rightW ? called.split(' ') : []
    const even = each.slice(1).map((_, k) => [each.slice(0, k + 1).join(' '), each.slice(k + 1).join(' ')]).filter((s) => longest(s) <= rightW).sort((a, b) => longest(a) - longest(b))[0]
    if (three) head = 9
    const leftW = w - x - rightW - M - 4
    // the whole of the company's name, always: smaller where it is long, and over two lines where it is longer still
    const name = T(co.name || (cert.from ? '' : 'Company name — add yours in Settings'))
    let size = 10.5
    font(size, true)
    while (size > 8.4 && doc.getTextWidth(name) > leftW) font((size -= 0.3), true)
    while (size > 6 && wrap(name, leftW).length > 2) font((size -= 0.3), true)
    const lines = wrap(name, leftW)
    doc.text(lines, x, (lines.length > 1 ? 11.6 : 13) - up)
    const below = 16.8 - up - (wide ? 0.6 : 0) + (lines.length > 1 ? 1.6 : 0)
    const contact = part?.contact ?? [addressLines(co.address, co.postcode, co.name).join(', '), [co.phone, co.email, co.website].filter(Boolean).join(' · '), [co.scheme, co.registration && `Reg. no. ${co.registration}`].filter(Boolean).join(' · ')].filter(Boolean)
    // everything there is to say, set a little smaller where it would run past the line beneath
    let small = 6.8
    font(small, false, MUTED)
    // what parts two of them is not left at the end of a line
    const said = () => contact.flatMap((c) => folded(doc, T(c), leftW).map((l) => (newest ? l.replace(/^ *· *| *· *$/g, '') : l)))
    while (small > 5 && below + (said().length - 1) * lineH(small) > line - 1.4) font((small -= 0.2), false, MUTED)
    // the first page has it all in the box beneath
    if (i > 1 || part || alone) doc.text(said(), x, below)

    font(head, true)
    const title = two ?? even ?? wrap(called, rightW).slice(0, three ? 3 : 2)
    doc.text(title, w - M, (three ? 11.8 : 12.6) - up, { align: 'right' })
    const under = three ? title.length * 3.87 - 0.8 : title.length * 4.6
    font(6.8, false, MUTED)
    doc.text(T(form.standard), w - M, 12.6 - up + under, { align: 'right' })
    font(8.6, true)
    if (no || !cert.from) doc.text(T(`No. ${no}`), w - M, 16.4 - up - (wide ? 0.4 : 0) + under, { align: 'right' })

    doc.setDrawColor(...ACCENT)
    doc.setLineWidth(0.6)
    doc.line(M, line, w - M, line)

    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(M, h - 9.5, w - M, h - 9.5)
    font(6.6, false, MUTED)
    const page = T(`Page ${part?.at[i - 1] ?? i} of ${part?.of ?? pages}`)
    // one of the app's own examples, or a copy of one, has a number and a name on it like any other
    const mid = T([part?.state ?? state, p.example && 'Example: made up, not a real installation'].filter(Boolean).join(' · '))
    doc.text(page, w - M, h - 6, { align: 'right' })
    const foot = T(part?.foot ?? `${[form.short, ...(no || !cert.from ? [no] : [])].join(' · ')}${address ? ` · ${address}` : ''}`)
    const midW = doc.getTextWidth(mid)
    // it makes way for a longer address, as far as the number of the page
    const midAt = newest ? Math.max(w / 2, Math.min(M + doc.getTextWidth(foot) + 4 + midW / 2, w - M - doc.getTextWidth(page) - 4 - midW / 2)) : w / 2
    doc.text(mid, midAt, h - 6, { align: 'center' })
    // the left-hand line stops short of the middle one
    doc.text(clip(foot, midAt - midW / 2 - M - 3), M, h - 6)

    const mark = cert.replacedBy ? 'SUPERSEDED' : cert.status === 'draft' ? 'DRAFT' : cert.status === 'complete' ? 'NOT ISSUED' : ''
    if (mark) {
      const g = doc as unknown as { GState: new (o: { opacity: number }) => unknown; setGState: (s: unknown) => void }
      try {
        g.setGState(new g.GState({ opacity: 0.07 }))
        font(mark.length > 6 ? 64 : 110, true, [0, 0, 0])
        doc.text(mark, w / 2, h / 2 + 20, { align: 'center', angle: 32 })
        g.setGState(new g.GState({ opacity: 1 }))
      } catch {
        /* no watermark */
      }
    }
  }
  doc.setProperties({ title: `${form.title} ${no}`, subject: form.standard, creator: 'EProject' })
  return doc
}

/** The certificate as a file, with the name it goes by: its number and where it is, which is what somebody looks for it by. */
export async function pdfFile(cert: Certificate, form: FormDef, p: Project, s: Settings): Promise<{ blob: Blob; name: string }> {
  const doc = await buildPdf(cert, form, p, s)
  return { blob: doc.output('blob'), name: `${fileName(cert, form.short, frontOf(cert, p).address.split(', ')[0])}.pdf` }
}
