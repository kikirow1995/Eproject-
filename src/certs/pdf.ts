// Certificate → PDF. Loaded on demand so jsPDF and the fonts stay out of the
// main bundle. Portrait A4 throughout, with landscape pages for the schedules
// of circuit details and test results.

import { jsPDF } from 'jspdf'
import autoTable, { type CellDef, type RowInput, type UserOptions } from 'jspdf-autotable'
import { safeName } from '../model/actions'
import type { Certificate, Project, Settings } from '../model/types'
import { getPicture } from '../platform/pictures'
import { ACCENT, AMBER, BAR, GREEN, INK, LINE, MUTED, RED, appFont, loadImage, penFor, type RGB } from '../print/kit'
import { certPhotos, changesIn, issuer } from './life'
import { certNo, revLabel } from './numbering'
import { allItems, BOARD_FIELDS, boards, boxValue, chkKey, CIRCUIT_COLS, EXPECTED_MARK, EXPECTED_NOTE, FIRST_RESULT, isExpectedIn, itemLabel, numbered, observations, rows, sigKey, str, WIRING_CODES, type FieldDef, type FormDef } from './schema'

const M = 12
const TOP = 33
const FOOT = 13

const outcomeColour = (o: string): RGB | undefined => (o === 'C1' || o === 'C2' || o === '✗' || o === 'Fail' || o === 'No' ? RED : o === 'C3' || o === 'FI' ? AMBER : o === '✓' || o === 'Pass' ? GREEN : undefined)

const dateText = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v)

// ───────── Builder ─────────

export async function buildPdf(cert: Certificate, form: FormDef, p: Project, s: Settings): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const { font: FONT, T: spell } = await appFont(doc)
  const T = (v: unknown) => spell(str(v))
  const data = cert.data
  // whose certificate it is: as issued, or as the copy was handed over, or as Settings stand now
  const co = issuer(cert, p, s)
  const W = () => doc.internal.pageSize.getWidth()
  const H = () => doc.internal.pageSize.getHeight()
  let y = TOP
  let landscape = false

  const font = penFor(doc, FONT)
  const lineH = (size: number) => size * 0.3528 * 1.22
  const wrap = (text: string, width: number): string[] => doc.splitTextToSize(text || ' ', Math.max(4, width)) as string[]
  const newPage = (wantLandscape = landscape) => {
    doc.addPage('a4', wantLandscape ? 'landscape' : 'portrait')
    landscape = wantLandscape
    y = TOP
  }
  const ensure = (h: number) => {
    if (y + h > H() - FOOT) newPage()
  }
  const orient = (wantLandscape: boolean) => {
    if (landscape !== wantLandscape) newPage(wantLandscape)
  }

  const sectionTitle = (title: string, keep = 16) => {
    ensure(7 + keep)
    doc.setFillColor(...BAR)
    doc.rect(M, y, W() - 2 * M, 6.4, 'F')
    doc.setFillColor(...ACCENT)
    doc.rect(M, y, 1.2, 6.4, 'F')
    font(9.5, true)
    doc.text(T(title.toUpperCase()), M + 3.2, y + 4.4)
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

  /** Boxed label-over-value fields packed into rows of `cols` units. */
  const fieldGrid = (fields: FieldDef[], value: (f: FieldDef) => unknown, cols = 12, scale = 1) => {
    const unit = (W() - 2 * M) / cols
    const line: { f: FieldDef; span: number }[][] = [[]]
    let used = 0
    for (const fd of fields) {
      if (fd.quiet && !str(value(fd)).trim()) continue
      const span = Math.min(cols, (fd.w ?? 6) * scale)
      if (used + span > cols) {
        line.push([])
        used = 0
      }
      line[line.length - 1].push({ f: fd, span })
      used += span
    }
    for (const row of line) {
      if (!row.length) continue
      // Let the last box run to the right-hand margin.
      const total = row.reduce((n, c) => n + c.span, 0)
      const cells = row.map((c, i) => ({ ...c, w: (i === row.length - 1 ? c.span + (cols - total) : c.span) * unit }))
      const laid = cells.map((c) => {
        font(6.2, false, MUTED)
        const label = wrap(T(c.f.label), c.w - 3)
        font(8.8)
        const raw = c.f.type === 'date' ? dateText(str(value(c.f))) : str(value(c.f))
        // a mark is not a measurement: "N/A", not "N/A mA"
        const text = (raw && c.f.unit && /\d/.test(raw) ? `${raw} ${c.f.unit}` : raw) + (raw && fields !== BOARD_FIELDS && isExpectedIn(data, c.f.id) ? ` ${EXPECTED_MARK}` : '')
        const val = text ? text.split('\n').flatMap((t) => wrap(T(t), c.w - 3)) : []
        const minLines = c.f.type === 'area' ? 2 : 1
        return { ...c, label, val, h: 1.4 + label.length * lineH(6.2) + Math.max(minLines, val.length) * lineH(8.8) + 1.2 }
      })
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
          font(8.8, c.f.id === 'overall', c.f.id === 'overall' ? (/UNSAT/i.test(c.val.join(' ')) ? RED : GREEN) : colour ?? INK)
          const text = c.val.slice(from, to)
          if (text.length) doc.text(text, x + 1.5, y + 1.4 + c.label.length * lineH(6.2) + 8.8 * 0.3528)
          x += c.w
        }
        y += h
      }
      const h = Math.max(...laid.map((c) => c.h))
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
    if (!/^\S*\d\S*$/.test(text)) return
    font(cell.styles.fontSize)
    const over = doc.getTextWidth(text) / (width - 2 * pad - 0.1)
    // past that it is a long reference, not a reading, and too small to read
    if (over > 1 && over < 1.7) cell.styles.fontSize /= over
  }
  const table = (opts: UserOptions) => {
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M, top: TOP, bottom: FOOT + 1 },
      theme: 'grid',
      // a row is never cut in two by the foot of a page
      rowPageBreak: 'avoid',
      styles: { font: FONT, fontSize: 7.8, cellPadding: 1.1, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
      headStyles: { font: FONT, fontStyle: 'bold', fillColor: BAR, textColor: INK, lineColor: LINE, lineWidth: 0.2 },
      ...opts,
    })
    y = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY ?? y) + 3.5
  }

  const photos = certPhotos(p, cert)
  const obsTable = (list: ReturnType<typeof numbered>, empty: string) => {
    if (!list.length) return paragraph(empty, 8, INK, 2.5)
    /** Which photos at the back are of it. */
    const shown = (n: number) => {
      const at = photos.flatMap((x, i) => (x.item === n ? [i + 1] : []))
      return at.length ? ` (Photo${at.length === 1 ? '' : 's'} ${at.join(', ')})` : ''
    }
    table({
      head: [['No.', 'Code', 'Item', 'Observation', 'Location']],
      body: list.map(({ o, n }) => [String(n), o.code, T(itemLabel(o.item)), T(o.text + shown(n)), T(o.where)]),
      columnStyles: { 0: { cellWidth: 9, halign: 'center' }, 1: { cellWidth: 13, halign: 'center', fontStyle: 'bold' }, 2: { cellWidth: 14, halign: 'center' }, 4: { cellWidth: 42 } },
      didParseCell: (h) => {
        if (h.section === 'body' && h.column.index === 1) {
          const c = outcomeColour(str(h.cell.raw))
          if (c) h.cell.styles.textColor = c
        }
      },
    })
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

  // who it is from, on every form: a box left blank is there to be seen, not left out
  sectionTitle('Company details')
  const from: Record<string, string> = { ...co, address: [co.address.trim(), co.postcode.trim()].filter(Boolean).join('\n') }
  fieldGrid(
    [
      { id: 'name', label: 'Company name', type: 'text', w: 6 },
      { id: 'registration', label: 'Registration number', type: 'text', w: 3 },
      { id: 'scheme', label: 'Registered with', type: 'text', w: 3 },
      { id: 'address', label: 'Address', type: 'text', w: 4 },
      { id: 'phone', label: 'Phone', type: 'text', w: 2 },
      { id: 'email', label: 'Email', type: 'text', w: 6 },
      { id: 'website', label: 'Website', type: 'text', w: 12, quiet: true },
    ],
    (fd) => from[fd.id],
  )

  for (const sec of form.sections) {
    if (sec.kind !== 'boards') orient(false)
    switch (sec.kind) {
      case 'fields':
        // the heading and its note stay with the first row of boxes
        sectionTitle(sec.title, sec.note ? 28 : 16)
        if (sec.note) paragraph(sec.note)
        fieldGrid(sec.fields, (fd) => boxValue(fd, data, cert.status === 'issued'))
        if (sec.fields.some((fd) => isExpectedIn(data, fd.id))) {
          y -= 1.4
          paragraph(EXPECTED_NOTE, 7.6, INK, 2.4)
        }
        break

      case 'checklist': {
        sectionTitle(sec.title)
        if (sec.note) paragraph(sec.note)
        const body: RowInput[] = allItems(sec, data).map((it) =>
          it.head
            ? [
                { content: T(itemLabel(it.no)), styles: { fontStyle: 'bold', fillColor: [244, 245, 248] } } as CellDef,
                { content: T(it.text + (it.ref ? ` (${it.ref})` : '')), colSpan: 2, styles: { fontStyle: 'bold', fillColor: [244, 245, 248] } } as CellDef,
              ]
            : [T(itemLabel(it.no)), T(it.text + (it.ref ? ` (${it.ref})` : '')), T(data[chkKey(sec.id, it.no)])],
        )
        table({
          head: [['Item', 'Description', 'Outcome']],
          body,
          styles: { font: FONT, fontSize: 7.2, cellPadding: 0.72, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle' },
          columnStyles: { 0: { cellWidth: 13 }, 2: { cellWidth: 17, halign: 'center', fontStyle: 'bold' } },
          didParseCell: (h) => {
            if (h.section === 'body' && h.column.index === 2) {
              const raw = Array.isArray(h.row.raw) ? str((h.row.raw as unknown[])[2]) : ''
              const c = outcomeColour(FONT === 'helvetica' ? (raw === 'OK' ? '✓' : raw === 'X' ? '✗' : raw) : raw)
              if (c) h.cell.styles.textColor = c
            }
          },
        })
        font(6.6, false, MUTED)
        ensure(4)
        doc.text(T(`Outcomes: ${sec.outcomes.join('  ·  ')}`), M, y)
        y += 4.5
        break
      }

      case 'table': {
        sectionTitle(sec.title)
        if (sec.note) paragraph(sec.note)
        const list = rows(data, sec.id)
        if (!list.length) {
          paragraph('Nothing recorded.', 8, INK, 2.5)
          break
        }
        const totalW = sec.columns.reduce((n, c) => n + (c.w ?? 4), 0)
        const avail = W() - 2 * M
        table({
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
        })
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
        const totalW = CIRCUIT_COLS.reduce((n, c) => n + (c.w ?? 3), 0)
        const details = FIRST_RESULT
        for (const b of list) {
          newPage(true)
          sectionTitle(`${sec.title} — ${b.f.name || 'Distribution board'}`)
          fieldGrid(BOARD_FIELDS, (fd) => b.f[fd.id], 24, 1)
          const avail = W() - 2 * M
          table({
            head: [
              [
                { content: 'CIRCUIT DETAILS', colSpan: details, styles: { halign: 'center' } },
                { content: 'TEST RESULTS', colSpan: CIRCUIT_COLS.length - details, styles: { halign: 'center' } },
              ],
              CIRCUIT_COLS.map((c) => T(c.short ?? c.label)),
            ],
            body: b.circuits.length ? b.circuits.map((r) => CIRCUIT_COLS.map((c) => T(str(r[c.id]) + (r[c.id] && isExpectedIn(r, c.id) ? EXPECTED_MARK : '')))) : [[{ content: 'No circuits recorded.', colSpan: CIRCUIT_COLS.length }]],
            styles: { font: FONT, fontSize: 6.3, cellPadding: 0.7, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'middle', halign: 'center' },
            headStyles: { font: FONT, fontStyle: 'bold', fontSize: 5.8, fillColor: BAR, textColor: INK, lineColor: LINE, lineWidth: 0.2, halign: 'center', valign: 'bottom' },
            columnStyles: Object.fromEntries(CIRCUIT_COLS.map((c, i) => [i, { cellWidth: (avail * (c.w ?? 3)) / totalW, halign: c.id === 'desc' || c.id === 'remarks' ? 'left' : 'center' }])),
            didParseCell: (h) => {
              if (h.section !== 'body') return
              const col = CIRCUIT_COLS[h.column.index]
              if (col && b.circuits.length) keepWhole(h.cell, (avail * (col.w ?? 3)) / totalW, 0.7)
              if (col?.type === 'tick') {
                const c = outcomeColour(b.circuits[h.row.index]?.[col.id] ?? '')
                if (c) h.cell.styles.textColor = c
              }
            },
          })
          // said in full under the table, where nobody can miss it
          if (b.circuits.some((r) => CIRCUIT_COLS.some((c) => r[c.id] && isExpectedIn(r, c.id)))) {
            ensure(6)
            font(7.6, true)
            doc.text(T(EXPECTED_NOTE), M, y + 0.4)
            y += 4
          }
          font(5.8, false, MUTED)
          const legend = [
            ...wrap(T(CIRCUIT_COLS.filter((c) => c.short && c.short !== c.label).map((c) => `${c.short} = ${c.label}`).join(' · ')), W() - 2 * M),
            ...wrap(T(WIRING_CODES), W() - 2 * M),
          ]
          for (const ln of legend) {
            ensure(2.8)
            doc.text(ln, M, y)
            y += 2.6
          }
          y += 2
        }
        break
      }

      case 'observations': {
        sectionTitle(sec.title)
        if (sec.note) paragraph(sec.note)
        const list = numbered(observations(data))
        const urgent = (x: (typeof list)[number]) => x.o.code === 'C1' || x.o.code === 'C2'
        if (form.assess) {
          font(8.4, true)
          ensure(12)
          doc.text(T('Part 1 — Observations classified C1 or C2'), M, y + 3)
          y += 4.6
          obsTable(list.filter(urgent), 'None.')
          font(8.4, true)
          ensure(12)
          doc.text(T('Part 2 — Observations classified C3 or FI'), M, y + 3)
          y += 4.6
          obsTable(list.filter((x) => !urgent(x)), 'None.')
        } else obsTable(list, 'No observations recorded.')
        paragraph('C1 Danger present: risk of injury, immediate remedial action required · C2 Potentially dangerous: urgent remedial action required · C3 Improvement recommended · FI Further investigation required', 6.6)
        break
      }

      case 'signatures': {
        sectionTitle(sec.title, 40)
        if (sec.note) paragraph(sec.note)
        for (const r of sec.roles) {
          const k = (part: string) => str(data[sigKey(r.id, part)])
          const sig = await loadImage(k('signature'))
          font(7.4, false, MUTED)
          const decl = r.declaration ? wrap(T(r.declaration), W() - 2 * M) : []
          const boxH = 24
          ensure(6 + Math.min(decl.length, 6) * lineH(7.4) + boxH + 3)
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
          ensure(boxH)
          const full = W() - 2 * M
          const left = full * 0.58
          const cellW = left / 2
          const cellH = boxH / 2
          const cells: [string, string][] = [
            ['Name', k('name')],
            ['Position', k('position')],
            [r.id === 'customer' ? 'Organisation' : 'For and on behalf of', k('company') || (r.id === 'customer' ? '' : co.name)],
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
          doc.rect(M + left, y, full - left, boxH)
          font(6.2, false, MUTED)
          doc.text('Signature', M + left + 1.5, y + 3.3)
          if (sig) {
            const maxW = full - left - 8
            const maxH = boxH - 6
            const k2 = Math.min(maxW / sig.w, maxH / sig.h)
            try {
              doc.addImage(sig.data, sig.type, M + left + 4, y + 4.5 + (maxH - sig.h * k2) / 2, sig.w * k2, sig.h * k2)
            } catch {
              /* leave the box empty */
            }
          }
          y += boxH + 4.5
        }
        break
      }

      case 'text':
        sectionTitle(sec.title)
        for (const para of sec.body) paragraph(para, 7.6, MUTED, 1.8)
        y += 1.5
        break
    }
  }

  // ───────── Photos ─────────

  if (photos.length) {
    newPage(false)
    sectionTitle('Photographs')
    const maxW = W() - 2 * M
    for (const [i, x] of photos.entries()) {
      const img = await loadImage(await getPicture(x.id).catch(() => undefined))
      const k = img ? Math.min(maxW / img.w, 98 / img.h) : 0
      font(8)
      const words = wrap(T(`Photo ${i + 1} — observation ${x.item}${x.caption ? `: ${x.caption}` : ''}`), maxW)
      ensure((img ? img.h * k : 14) + words.length * lineH(8) + 3)
      if (img) {
        try {
          doc.addImage(img.data, img.type, M, y, img.w * k, img.h * k)
        } catch {
          /* the words still say what it was of */
        }
        y += img.h * k + 1.4
      } else {
        doc.setDrawColor(...LINE)
        doc.setLineWidth(0.2)
        doc.rect(M, y, maxW, 12)
        font(7.6, false, MUTED)
        doc.text(T('This photo is not kept on the device this was printed from.'), M + 3, y + 7)
        y += 13.4
      }
      font(8)
      doc.text(words, M, y + 8 * 0.3528)
      y += words.length * lineH(8) + 5
    }
  }

  // ───────── Header, footer and draft mark on every page ─────────

  const logo = await loadImage(co.logo)
  const pages = doc.getNumberOfPages()
  const no = certNo(cert)
  // the address on the certificate itself: the project's may have been changed since
  const address = (str(data.siteAddress) || p.siteAddress).split('\n')[0].trim()
  const state = cert.replacedBy
    ? `SUPERSEDED${newer ? ` by ${certNo(newer)}` : ''}`
    : cert.status === 'issued' && cert.issued
      ? `Issued ${dateText(cert.issued)}${cert.rev && cert.firstIssued ? ` · first issued ${dateText(cert.firstIssued)}` : ''}`
      : cert.status === 'draft'
        ? 'DRAFT — not for issue'
        : 'Not yet issued'
  /** Cut a line short, with a mark to say so, where it would run into what is printed beside it. */
  const clip = (text: string, width: number) => {
    if (doc.getTextWidth(text) <= width) return text
    const dots = T('…')
    let t = text
    while (t.length > 1 && doc.getTextWidth(t + dots) > width) t = t.slice(0, -1)
    return t.trimEnd() + dots
  }
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    const w = W()
    const h = H()
    let x = M
    if (logo) {
      const k = Math.min(34 / logo.w, 18.4 / logo.h)
      try {
        doc.addImage(logo.data, logo.type, M, 9 + (18.4 - logo.h * k) / 2, logo.w * k, logo.h * k)
        x = M + logo.w * k + 3.5
      } catch {
        /* no logo */
      }
    }
    // the title takes only as much of the width as its two lines need, and leaves the rest to the company
    font(11, true)
    let rightW = 66
    while (rightW < 108 && wrap(T(form.title.toUpperCase()), rightW).length > 2) rightW += 3
    const leftW = w - x - rightW - M - 4
    // the whole of the company's name, always: smaller where it is long, and over two lines where it is longer still
    const name = T(co.name || 'Company name — add yours in Settings')
    let size = 10.5
    font(size, true)
    while (size > 8.4 && doc.getTextWidth(name) > leftW) font((size -= 0.3), true)
    while (size > 6 && wrap(name, leftW).length > 2) font((size -= 0.3), true)
    const lines = wrap(name, leftW)
    doc.text(lines, x, lines.length > 1 ? 11.6 : 13)
    const below = 16.8 + (lines.length > 1 ? 1.6 : 0)
    const contact = [[co.address.replace(/\n+/g, ', '), co.postcode].filter(Boolean).join(' '), [co.phone, co.email, co.website].filter(Boolean).join(' · '), [co.scheme, co.registration && `Reg. no. ${co.registration}`].filter(Boolean).join(' · ')].filter(Boolean)
    // everything there is to say, set a little smaller where it would run past the line beneath
    let small = 6.8
    font(small, false, MUTED)
    const said = () => contact.flatMap((c) => wrap(T(c), leftW))
    while (small > 5 && below + (said().length - 1) * lineH(small) > 27.8) font((small -= 0.2), false, MUTED)
    // the first page has it all in the box beneath
    if (i > 1) doc.text(said(), x, below)

    font(11, true)
    const title = wrap(T(form.title.toUpperCase()), rightW).slice(0, 2)
    doc.text(title, w - M, 12.6, { align: 'right' })
    font(6.8, false, MUTED)
    doc.text(T(form.standard), w - M, 12.6 + title.length * 4.6, { align: 'right' })
    font(8.6, true)
    doc.text(T(`No. ${no}`), w - M, 16.4 + title.length * 4.6, { align: 'right' })

    doc.setDrawColor(...ACCENT)
    doc.setLineWidth(0.6)
    doc.line(M, 29.2, w - M, 29.2)

    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(M, h - 9.5, w - M, h - 9.5)
    font(6.6, false, MUTED)
    const page = T(`Page ${i} of ${pages}`)
    const mid = T(state)
    doc.text(page, w - M, h - 6, { align: 'right' })
    doc.text(mid, w / 2, h - 6, { align: 'center' })
    // the left-hand line stops short of the middle one
    doc.text(clip(T(`${form.short} · ${no}${address ? ` · ${address}` : ''}`), w / 2 - doc.getTextWidth(mid) / 2 - M - 3), M, h - 6)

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

/** The certificate as a file, with the name it goes by. */
export async function pdfFile(cert: Certificate, form: FormDef, p: Project, s: Settings): Promise<{ blob: Blob; name: string }> {
  const doc = await buildPdf(cert, form, p, s)
  return { blob: doc.output('blob'), name: `${safeName(certNo(cert))}-${safeName(form.short)}.pdf` }
}
