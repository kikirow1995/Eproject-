// Certificate → PDF. Loaded on demand so jsPDF and the fonts stay out of the
// main bundle. Portrait A4 throughout, with landscape pages for the schedules
// of circuit details and test results.

import { jsPDF } from 'jspdf'
import { __createTable, __drawTable, type CellDef, type RowInput, type Table, type UserOptions } from 'jspdf-autotable'
import { addressLines, inLines } from '../model/address'
import type { Certificate, Project, Settings } from '../model/types'
import { getPicture } from '../platform/pictures'
import { ACCENT, AMBER, BAR, clip as clipTo, folded, GREEN, INK, LINE, MUTED, RED, appFont, loadImage, penFor, type RGB } from '../print/kit'
import { fileName, frontOf } from './front'
import { certPhotos, changesIn, issuer } from './life'
import { certNo, revLabel } from './numbering'
import { BOARD_BEFORE } from './before'
import { drawSchedule } from './schedulePdf'
import { allItems, ASKS, askedFor, BOARD_FIELDS, BOARD_TESTER, boards, boxValue, chkKey, dateText, EXPECTED_MARK, EXPECTED_NOTE, isCode, isExpectedIn, itemLabel, numbered, observations, OPTIONAL_ROLES, placeOn, rows, sigKey, str, type CheckItem, type FieldDef, type FormDef, type SignRole } from './schema'

const WHITE: RGB = [255, 255, 255]
const PALE: RGB = [248, 249, 251]
const M = 12
const TOP = 33
/** On a page that lies on its side the heading is kept low, and the schedule has the rest. */
const TOP_WIDE = 23.4
/** It has been written with a unit of its own already: "60 kVA", "16 mm²". */
const unitOn = (v: string): boolean => /\d\s*(?:[a-zµ%Ω]+[²2]?)$/i.test(v.trim())
/** How tall the box is that somebody signs in. */
const SIGNED = 21
const FOOT = 13

/** Whoever signs for the testing: they are named on the schedule of results as well. */
const TESTED = new Set(['inspection', 'inspector'])

const outcomeColour = (o: string): RGB | undefined => (o === 'C1' || o === 'C2' || o === '✗' || o === 'Fail' || o === 'No' ? RED : o === 'C3' || o === 'FI' ? AMBER : o === '✓' || o === 'Pass' ? GREEN : undefined)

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
  const W = () => doc.internal.pageSize.getWidth()
  const H = () => doc.internal.pageSize.getHeight()
  let y = TOP
  let landscape = false

  const font = penFor(doc, FONT)
  const lineH = (size: number) => size * 0.3528 * 1.22
  const clip = (text: string, width: number) => clipTo(doc, text, width, T('…'))
  const wrap = (text: string, width: number): string[] => doc.splitTextToSize(text || ' ', Math.max(4, width)) as string[]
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
  const paragraph = (text: string, size = 7.6, colour: RGB = MUTED, gap = 1.6) => {
    font(size, false, colour)
    const lines = wrap(T(text), W() - 2 * M)
    for (const ln of lines) {
      ensure(lineH(size))
      doc.text(ln, M, y + size * 0.3528)
      y += lineH(size)
    }
    y += gap
  }

  /** How far down a paragraph would go. */
  const paragraphHeight = (text: string, size = 7.6, gap = 1.6) => {
    font(size)
    return wrap(T(text), W() - 2 * M).length * lineH(size) + gap
  }

  /** Label-over-value boxes packed into rows of `cols` units, each row with how tall it has to be. */
  const layBoxes = (fields: FieldDef[], value: (f: FieldDef) => unknown, cols = 12, ofBoard = false) => {
    const unit = (W() - 2 * M) / cols
    const line: { f: FieldDef; span: number }[][] = [[]]
    let used = 0
    for (const fd of fields) {
      if (fd.quiet && !str(value(fd)).trim()) continue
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
        const label = wrap(T(c.f.label), c.w - 3)
        font(8.8)
        const cur = str(value(c.f))
        // an address goes on one line where there is room for it
        const raw = c.f.type === 'date' ? dateText(cur) : /address/i.test(c.f.id) ? cur.split(/\s*,?\s*\n\s*/).filter(Boolean).join(', ') : cur
        // a mark is not a measurement: "N/A", not "N/A mA"
        const text = (raw && c.f.unit && /\d/.test(raw) && (before || !unitOn(raw)) ? `${raw} ${c.f.unit}` : raw) + (raw && !ofBoard && isExpectedIn(data, c.f.id) ? ` ${EXPECTED_MARK}` : '')
        // one long word, such as an email address, is set a little smaller and not broken in two
        const over = /\s/.test(text) ? 1 : doc.getTextWidth(T(text)) / (c.w - 3.1)
        const size = over > 1 && over < 1.45 ? 8.8 / over : 8.8
        font(size)
        const val = text ? text.split('\n').flatMap((t) => wrap(T(t), c.w - 3)) : []
        const minLines = c.f.type === 'area' && !/address/i.test(c.f.id) ? 2 : 1
        return { ...c, label, val, size, h: 1.4 + label.length * lineH(6.2) + Math.max(minLines, val.length) * lineH(8.8) + 1.2 }
      })
      return { laid, h: Math.max(...laid.map((c) => c.h)) }
    })
  }
  const drawBoxes = (list: ReturnType<typeof layBoxes>) => {
    for (const { laid, h } of list) {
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
          const colour = (c.f.type === 'choice' || c.f.type === 'select') && !/fitted|attached/i.test(c.f.label) ? outcomeColour(c.val.join(' ')) : undefined
          font(c.size, c.f.id === 'overall', c.f.id === 'overall' ? (/UNSAT/i.test(c.val.join(' ')) ? RED : GREEN) : colour ?? INK)
          const text = c.val.slice(from, to)
          if (text.length) doc.text(text, x + 1.5, y + 1.4 + c.label.length * lineH(6.2) + 8.8 * 0.3528)
          x += c.w
        }
        y += h
      }
      const page = H() - FOOT - TOP
      if (h <= page) {
        ensure(h)
        draw(h)
        continue
      }
      // more than a page of writing: it runs on from page to page, a boxful at a time
      const lines = Math.max(...laid.map((c) => c.val.length))
      const head = 2.6 + Math.max(...laid.map((c) => c.label.length)) * lineH(6.2)
      for (let from = 0; from < lines; ) {
        let n = Math.floor((H() - FOOT - y - head) / lineH(8.8))
        if (n < Math.min(4, lines - from)) {
          newPage()
          n = Math.floor((page - head) / lineH(8.8))
        }
        n = Math.min(n, lines - from)
        draw(head + n * lineH(8.8), from, from + n)
        from += n
        if (from < lines) newPage()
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
  const layTable = (opts: UserOptions, title?: string, under = 0): Table =>
    __createTable(doc, {
      margin: { left: M, right: M, top: TOP + (title ? 8.2 : 0), bottom: FOOT + 1 + under },
      willDrawPage: (h) => {
        if (!title || h.pageNumber === 1) return
        y = TOP
        sectionTitle(`${title} (continued)`, 0)
      },
      theme: 'grid',
      // a row is never cut in two by the foot of a page
      rowPageBreak: 'avoid',
      styles: { font: FONT, fontSize: 7.8, cellPadding: 1.1, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
      headStyles: { font: FONT, fontStyle: 'bold', fillColor: BAR, textColor: INK, lineColor: LINE, lineWidth: 0.2 },
      ...opts,
    })
  const tall = (list: Table['body']) => list.reduce((n, r) => n + r.height, 0)
  /** Its heading and the first of its rows: what stands over a table must not be left behind on another page. */
  const topOf = (t: Table, n = 1) => tall(t.head) + tall(t.body.slice(0, n))
  const drawTable = (t: Table) => {
    t.settings.startY = y
    __drawTable(doc, t)
    y = (t.finalY ?? y) + 3.5
  }

  const photos = certPhotos(p, cert)
  const listed = form.sections.flatMap((s) => (s.kind === 'checklist' ? allItems(s, data) : []))
  const obsTable = (list: ReturnType<typeof numbered>) => {
    /** Which photos at the back are of it. */
    const shown = (n: number) => {
      const at = photos.flatMap((x, i) => (x.item === n ? [i + 1] : []))
      return at.length ? ` (Photo${at.length === 1 ? '' : 's'} ${at.join(', ')})` : ''
    }
    return layTable({
      head: [['No.', 'Code', 'Item', 'Observation', 'Location']],
      body: list.map(({ o, n, says }) => [says, o.code === 'NOTE' ? 'Note' : o.code, T(itemLabel(o.item, listed)), T(o.text + shown(n)), T([o.where, o.circuit].filter(Boolean).join(', '))]),
      columnStyles: { 0: { cellWidth: 9, halign: 'center' }, 1: { cellWidth: 13, halign: 'center', fontStyle: 'bold' }, 2: { cellWidth: 14, halign: 'center' }, 4: { cellWidth: 46 } },
      didParseCell: (h) => {
        const c = h.section === 'body' && h.column.index === 1 && outcomeColour(str(h.cell.raw))
        if (c) Object.assign(h.cell.styles, { fillColor: c, textColor: WHITE })
      },
    })
  }

  /**
   * At the top of the first page, for whoever only reads that: where it is, how it came out, and when the next one is. It
   * says nothing that is not on the certificate.
   */
  const frontStrip = () => {
    const f = frontOf(cert, p)
    const full = W() - 2 * M
    const side = f.result || f.codes ? 62 : 0
    const pad = 4
    const room = full - 2 * pad - (side ? side + 5 : 0)
    font(13, true)
    const at = folded(doc, T(f.address || 'No address given'), room).slice(0, 2)
    // what stands side by side is set smaller where it would not all go in
    let size = 9.6
    const wide = () => f.facts.map(([label, v]) => {
      font(6.4)
      const l = doc.getTextWidth(T(label))
      font(size, true)
      return Math.max(l, doc.getTextWidth(T(v)))
    })
    while (size > 6.4 && wide().reduce((n, x) => n + x, 0) + 7 * (f.facts.length - 1) > room) size -= 0.3
    const across = wide().reduce((n, x) => n + x, 0) + 7 * (f.facts.length - 1)
    // with nothing else on the right, they go there where the address leaves room for them, or can be made to
    let big = 13
    const fits = () => {
      font(big, true)
      return doc.getTextWidth(at[0]) + 6 + across < room
    }
    if (!side && at.length === 1) while (!fits() && big > 11) big -= 0.4
    const beside = !side && f.facts.length > 0 && at.length === 1 && fits()
    if (!beside) big = 13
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
      font(9, false, MUTED)
      doc.text(clip(T(f.who), beside ? room - across - 6 : room), M + pad, y + pad + at.length * 5.6 + 2.9)
    }
    let x = beside ? M + full - pad - across : M + pad
    const facts = beside ? (h - 11.6) / 2 - 1.2 : low
    const w = wide()
    f.facts.forEach(([label, v], i) => {
      font(6.4, false, MUTED)
      doc.text(T(label), x, y + facts + 4.9)
      font(size, true)
      doc.text(clip(T(v), M + pad + room - x + 0.1), x, y + facts + 9.4)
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

  if (!part) {
    frontStrip()
    drawFirm()
  }

  // who it is from, on every form: a box left blank is there to be seen, not left out
  function drawFirm() {
    const from: Record<string, string> = { ...co, address: inLines(co.address, co.postcode) }
    const firm = layBoxes(
      [
        { id: 'name', label: 'Company name', type: 'text', w: 6 },
        { id: 'scheme', label: 'Registered with', type: 'text', w: 3 },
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
    ensure(SIGNED)
    const full = W() - 2 * M
    const left = full * 0.58
    const cellW = left / 2
    const cellH = SIGNED / 2
    const cells: [string, string][] = [
      ['Name', k('name')],
      ['Position', k('position')],
      [role === 'customer' ? 'Organisation' : 'For and on behalf of', k('company') || (role === 'customer' ? '' : co.name)],
      ['Date', dateText(k('date'))],
    ]
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    cells.forEach(([label, val], i) => {
      const cx = M + (i % 2) * cellW
      const cy = y + Math.floor(i / 2) * cellH
      doc.rect(cx, cy, cellW, cellH)
      font(6.2, false, MUTED)
      doc.text(T(label), cx + 1.5, cy + 3.3)
      font(8.8)
      doc.text(wrap(T(val), cellW - 3).slice(0, 2), cx + 1.5, cy + 7.6)
    })
    doc.rect(M + left, y, full - left, SIGNED)
    font(6.2, false, MUTED)
    doc.text('Signature', M + left + 1.5, y + 3.3)
    if (sig) {
      const maxW = full - left - 8
      const maxH = SIGNED - 6
      const k2 = Math.min(maxW / sig.w, maxH / sig.h)
      try {
        doc.addImage(sig.data, sig.type, M + left + 4, y + 4.5 + (maxH - sig.h * k2) / 2, sig.w * k2, sig.h * k2)
      } catch {
        /* leave the box empty */
      }
    }
    y += SIGNED + 3.5
  }

  // the schedules of circuits go at the back, on pages of their own that lie on their side
  for (const sec of [...form.sections].sort((a, b) => Number(a.kind === 'boards') - Number(b.kind === 'boards'))) {
    if (part && sec.kind !== 'boards') continue
    // the testers are named on the schedules, where there are any
    if (sec.id === 'instruments' && boards(data).length && form.sections.some((x) => x.kind === 'boards')) continue
    if (sec.kind !== 'boards') orient(false)
    switch (sec.kind) {
      case 'fields': {
        const list = layBoxes(askedFor(sec.fields, data), (fd) => boxValue(fd, data, cert.status === 'issued'))
        if (!list.length) break
        // the heading and its note stay with the first row of boxes, or with the start of one that runs over a page
        sectionTitle(sec.title, (sec.note ? paragraphHeight(sec.note) : 0) + Math.min(list[0]?.h ?? 0, 40))
        if (sec.note) paragraph(sec.note)
        drawBoxes(list)
        if (sec.fields.some((fd) => isExpectedIn(data, fd.id))) {
          y -= 1.4
          paragraph(EXPECTED_NOTE, 7.6, INK, 2.4)
        }
        break
      }

      case 'checklist': {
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
        const list = boards(data)
        if (!list.length) {
          orient(false)
          sectionTitle(sec.title)
          paragraph('No schedule recorded on this certificate.', 8, INK, 2.5)
          break
        }
        const signed = form.sections.flatMap((x) => (x.kind === 'signatures' ? x.roles : [])).find((r) => TESTED.has(r.id))
        const by = (part: string) => str(data[sigKey(signed!.id, part)])
        const whole = signed && { name: by('name'), position: by('position'), date: dateText(by('date')), signature: await loadImage(by('signature')) }
        const fields = before ? BOARD_BEFORE : BOARD_FIELDS.filter((f) => f.id !== 'other')
        const used = form.sections.find((x) => x.id === 'instruments')
        for (const [n, board] of list.entries()) {
          newPage(true)
          const about = layBoxes(fields, (fd) => board.f[fd.id], 24, true)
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
            boxes: {
              h: about.reduce((n, x) => n + x.h, 0),
              draw: (at) => {
                y = at
                drawBoxes(about)
              },
            },
            heading: (text, at) => {
              y = at
              sectionTitle(text, 0)
            },
            newPage: () => newPage(true),
            instruments: used?.kind === 'fields' ? used.fields.map((fd) => [fd.label, str(data[fd.id])]) : undefined,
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
        const lists: [string, typeof list][] = own ? [...new Set(list.map((x) => x.o.board ?? ''))].map((b) => [b && `${b} — observations`, list.filter((x) => (x.o.board ?? '') === b)]) : [['', list]]
        const parts: [string, typeof list][] =
          form.assess && !own && (before || list.length) ? [['Part 1 — Observations classified C1 or C2', list.filter(urgent)], ['Part 2 — Observations classified C3 or FI', list.filter((x) => !urgent(x))]] : lists
        for (const [i, [title, of]] of parts.entries()) {
          const t = of.length ? obsTable(of) : undefined
          // what stands over a table goes with the first of its rows
          const top = (title ? 4.6 : 0) + (t ? topOf(t) : 6)
          if (!i) {
            sectionTitle(sec.title, (sec.note ? paragraphHeight(sec.note) : 0) + top)
            if (sec.note) paragraph(sec.note)
          }
          if (title) {
            ensure(top)
            font(8.4, true)
            doc.text(T(title), M, y + 3)
            y += 4.6
          }
          if (t) drawTable(t)
          else paragraph(title ? 'None.' : before || !form.assess ? 'No observations recorded.' : 'There are no items adversely affecting electrical safety.', 8, INK, 2.5)
        }
        // what each code asks for, and of which
        if (!before && form.assess && list.length) {
          for (const [title, of] of lists) {
            const asks = layBoxes(
              ASKS.map(([id, label]) => ({ id, label: title ? `${label} (${title.split(' — ')[0]})` : label, type: 'text', w: 3 })),
              (fd) => of.filter((x) => x.o.code === fd.id).map((x) => x.says).join(', ') || 'None',
            )
            ensure(asks[0].h)
            drawBoxes(asks)
          }
        }
        paragraph('C1 Danger present: risk of injury, immediate remedial action required · C2 Potentially dangerous: urgent remedial action required · C3 Improvement recommended · FI Further investigation required', 6.6)
        break
      }

      case 'signatures': {
        // once it is issued, a second pair of eyes that nobody gave is left out. Whoever receives it can still sign by hand
        const same = !before && sec.one && sec.roles.every((r) => str(data[sigKey(r.id, 'name')]).trim() && ['name', 'position', 'date', 'signature', 'company'].every((k) => str(data[sigKey(r.id, k)]) === str(data[sigKey(sec.roles[0].id, k)])))
        // the same person for all of it signs once
        const roles = same ? [{ ...sec.one!, id: sec.roles[0].id }] : sec.roles.filter((r) => cert.status !== 'issued' || !OPTIONAL_ROLES.has(r.id) || r.id === 'customer' || ['name', 'signature', 'date'].some((k) => str(data[sigKey(r.id, k)]).trim()))
        const boxH = SIGNED
        const words = (r: SignRole) => {
          font(7.4, false, MUTED)
          return r.declaration ? wrap(T(r.declaration), W() - 2 * M) : []
        }
        const needs = (r: SignRole) => 6.4 + Math.min(words(r).length, 6) * lineH(7.4) + boxH
        sectionTitle(sec.title, (sec.note ? paragraphHeight(sec.note) : 0) + (roles[0] ? needs(roles[0]) : 0))
        if (sec.note) paragraph(sec.note)
        for (const r of roles) {
          const decl = words(r)
          ensure(needs(r))
          font(8.8, true)
          doc.text(T(r.label), M, y + 3.2)
          y += 5.2
          font(7.4, false, MUTED)
          for (const ln of decl) {
            ensure(lineH(7.4) + boxH)
            doc.text(ln, M, y + 7.4 * 0.3528)
            y += lineH(7.4)
          }
          y += 1.2
          await drawSigned(r.id)
        }
        break
      }

      case 'text':
        sectionTitle(sec.title)
        for (const para of sec.body) paragraph(para, 7.6, MUTED, 1.8)
        if (cert.from?.model) paragraph(cert.from.model, 7.6, MUTED, 1.8)
        if (cert.from && !cert.from.quiet) paragraph(`This is a copy, laid out afresh, of the certificate made in ${cert.from.app}. It says what that one says, and the original is kept with it.`, 7.6, MUTED, 1.8)
        y += 1.5
        break
    }
  }

  // ───────── Photos ─────────

  if (photos.length) {
    newPage(false)
    sectionTitle('Photographs')
    // two side by side, and a single one as large as there is room for
    const gap = 6
    const across = photos.length === 1 ? 1 : 2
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
      const maxH = across === 1 ? 110 : upright ? 88 : 68
      const size = (img: (typeof row)[number]['img']) => (img ? Math.min(maxW / img.w, maxH / img.h) : 0)
      const pics = Math.max(...row.map(({ img }) => (img ? img.h * size(img) : 12)))
      ensure(pics + 1.4 + Math.max(...row.map((x) => x.words.length)) * lineH(8) + 5)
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
      y += pics + 1.4 + Math.max(...row.map((x) => x.words.length)) * lineH(8) + 5
    }
  }

  // ───────── Header, footer and draft mark on every page ─────────

  const logo = await loadImage(co.logo)
  // the page that every one of them starts with has nothing on it
  if (part) doc.deletePage(1)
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
    while (rightW < 108 && wrap(T(form.title.toUpperCase()), rightW).length > 2) rightW += 3
    // on its side there is only room for one line of it
    let head = 11
    while (wide && head > 8 && doc.getTextWidth(T(form.title.toUpperCase())) > rightW) font((head -= 0.2), true)
    const leftW = w - x - rightW - M - 4
    // the whole of the company's name, always: smaller where it is long, and over two lines where it is longer still
    const name = T(co.name || 'Company name — add yours in Settings')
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
    const said = () => contact.flatMap((c) => folded(doc, T(c), leftW))
    while (small > 5 && below + (said().length - 1) * lineH(small) > line - 1.4) font((small -= 0.2), false, MUTED)
    // the first page has it all in the box beneath
    if (i > 1 || part) doc.text(said(), x, below)

    font(head, true)
    const title = wrap(T(form.title.toUpperCase()), rightW).slice(0, 2)
    doc.text(title, w - M, 12.6 - up, { align: 'right' })
    font(6.8, false, MUTED)
    doc.text(T(form.standard), w - M, 12.6 - up + title.length * 4.6, { align: 'right' })
    font(8.6, true)
    doc.text(T(`No. ${no}`), w - M, 16.4 - up - (wide ? 0.4 : 0) + title.length * 4.6, { align: 'right' })

    doc.setDrawColor(...ACCENT)
    doc.setLineWidth(0.6)
    doc.line(M, line, w - M, line)

    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(M, h - 9.5, w - M, h - 9.5)
    font(6.6, false, MUTED)
    const page = T(`Page ${part?.at[i - 1] ?? i} of ${part?.of ?? pages}`)
    const mid = T(part?.state ?? state)
    doc.text(page, w - M, h - 6, { align: 'right' })
    doc.text(mid, w / 2, h - 6, { align: 'center' })
    // the left-hand line stops short of the middle one
    doc.text(clip(T(part?.foot ?? `${form.short} · ${no}${address ? ` · ${address}` : ''}`), w / 2 - doc.getTextWidth(mid) / 2 - M - 3), M, h - 6)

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
