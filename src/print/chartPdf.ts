// The chart that goes inside the door of a board: every way, what it feeds and what protects it,
// with the notices BS 7671 asks to have fixed at the board.

import { jsPDF } from 'jspdf'
import autoTable, { type RowInput } from 'jspdf-autotable'
import { lastInspection } from '../certs/follow'
import { OCPD_TYPE, ratedAs } from '../elec/bs7671'
import { rcdOf } from '../elec/calc'
import { inOneLine } from '../model/address'
import { fmtDate } from '../model/progress'
import { boardSaid } from '../model/supply'
import type { Circuit, Project, Settings } from '../model/types'
import { isBlank, mainWords, roomsServed, wayRef, waysOf } from '../model/ways'
import { ACCENT, BAR, clip, INK, LINE, MUTED, appFont, loadImage, penFor, type RGB } from './kit'
import type { ChartOpts } from './sheets'

export async function buildChartPdf(p: Project, s: Settings, o: ChartOpts): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: o.paper, orientation: 'portrait', compress: true })
  const { font: FONT, T } = await appFont(doc)
  const font = penFor(doc, FONT)
  const logo = await loadImage(s.company.logo)
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const k = o.paper === 'a5' ? 0.82 : 1
  const M = o.paper === 'a5' ? 8 : 12
  const boards = p.boards.filter((b) => b.kind !== 'meter' && (!o.boards || o.boards.includes(b.id)))

  boards.forEach((b, n) => {
    if (n) doc.addPage(o.paper, 'portrait')
    const mine = p.circuits.filter((c) => c.boardId === b.id)
    const { last, next } = lastInspection(p, b.id)
    let right = W - M
    if (logo) {
      const f = Math.min((34 * k) / logo.w, (15 * k) / logo.h)
      doc.addImage(logo.data, logo.type, W - M - logo.w * f, M, logo.w * f, logo.h * f, 'logo', 'FAST')
      right -= logo.w * f + 4
    }
    font(17 * k, true)
    const name = doc.splitTextToSize(T(b.name), right - M) as string[]
    doc.text(name.slice(0, 2), M, M + 5.6 * k)
    let y = M + 5.6 * k + (Math.min(2, name.length) - 1) * 6.6 * k
    font(8.6 * k, false, MUTED)
    const feeder = b.fedBy === 'origin' ? undefined : p.circuits.find((c) => c.id === b.fedBy)
    const up = feeder && p.boards.find((x) => x.id === feeder.boardId)
    // what nobody has looked at yet is left off: it is only what a new board starts with
    const said = boardSaid(b)
    const about = [said ? mainWords(b) : '', up ? `fed from ${up.name}, circuit ${wayRef(up, feeder)}` : 'fed from the supply', said && b.spd ? 'surge protection fitted' : ''].filter(Boolean).join(' · ')
    for (const ln of doc.splitTextToSize(T(about), right - M) as string[]) {
      y += 4.6 * k
      doc.text(ln, M, y)
    }
    y = Math.max(y + 3.6 * k, logo ? M + 17 * k : 0)
    doc.setDrawColor(...ACCENT)
    doc.setLineWidth(0.8)
    doc.line(M, y, W - M, y)

    const body: RowInput[] = []
    const row = (way: string, c?: Circuit) => {
      const spare = !c || isBlank(p, c)
      const rooms = c && o.rooms && !spare ? roomsServed(p, c).filter((r) => !c.name.toLowerCase().includes(r.toLowerCase())) : []
      const where = rooms.length > 5 ? `${rooms.slice(0, 5).join(', ')} and ${rooms.length - 5} more` : rooms.join(', ')
      const grey = { textColor: MUTED }
      const rcd = c && rcdOf(c, b, p)
      body.push([
        { content: way, styles: { fontStyle: 'bold', halign: 'center' } },
        { content: T(c ? c.name + (where ? `\n${where}` : '') : 'Spare'), styles: spare ? grey : {} },
        c && !(spare && !c.ocpd.rating) ? { content: T(ratedAs(c.ocpd)), styles: { halign: 'center', fontStyle: 'bold' } } : '',
        c ? T(/^BS/.test(c.ocpd.type) ? OCPD_TYPE[c.ocpd.type].bs : c.ocpd.type) : '',
        // nobody has said what it is set to: it is an RCD, and no more than that
        rcd ? { content: T(rcd.idn ? `${rcd.idn} mA` : 'RCD'), styles: { halign: 'center' } } : { content: c ? T('–') : '', styles: { halign: 'center', ...grey } },
        c && !spare ? { content: T(`${c.csa} mm²`), styles: { halign: 'center' } } : '',
      ])
    }
    for (const w of waysOf(p, b)) row(wayRef(b, w), w.c)

    const notes: { title: string; text: string }[] = []
    const rcd = b.mainType === 'rcd' || mine.some((c) => c.rcd)
    if (o.notices && rcd)
      notes.push({
        title: 'Test the RCDs every six months',
        text: 'This installation, or part of it, is protected by a device which automatically switches off the supply if an earth fault develops. Test six-monthly by pressing the button marked ‘T’ or ‘Test’. The device should switch off the supply and should then be switched on to restore the supply. If the device does not switch off the supply when the button is pressed, seek expert advice.',
      })
    if (o.notices)
      notes.push({
        title: 'Important — inspection and testing',
        text: `This installation should be periodically inspected and tested and a report on its condition obtained, as prescribed in BS 7671. Date of last inspection: ${last ? fmtDate(last) : '____________'}   Recommended date of next inspection: ${next ? fmtDate(next) : '____________'}`,
      })

    const told = new Map<string, { rows: string[]; first: number }>()
    autoTable(doc, {
      startY: y + 2.5 * k,
      margin: { left: M, right: M, bottom: M + 8 * k, top: M },
      head: [['Way', 'What it feeds', 'Rating', 'Device', 'RCD', 'Cable'].map((t) => T(t))],
      body,
      theme: 'grid',
      rowPageBreak: 'avoid',
      styles: { font: FONT, fontSize: 9 * k, cellPadding: { top: 1.35 * k, bottom: 1.35 * k, left: 1.8, right: 1.8 }, lineColor: LINE, lineWidth: 0.15, textColor: INK, valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: BAR, textColor: INK, fontStyle: 'bold', fontSize: 8 * k },
      // the circuit stands out, and the rooms it serves are quieter under it
      willDrawCell: (d) => {
        if (d.section !== 'body' || d.column.index !== 1 || d.cell.text.length < 2) return
        const rows = d.cell.text
        const named = String((d.cell.raw as { content?: string }).content ?? '').split('\n')[0]
        const first = (doc.splitTextToSize(named, d.cell.width - 3.6) as string[]).length
        d.cell.text = []
        told.set(`${d.pageNumber}:${d.row.index}`, { rows, first })
      },
      didDrawCell: (d) => {
        const t = d.section === 'body' && d.column.index === 1 ? told.get(`${d.pageNumber}:${d.row.index}`) : undefined
        if (!t) return
        const step = 9 * k * 0.3528 * 1.15
        let ly = d.cell.y + 1.35 * k + step * 0.8
        t.rows.forEach((ln, i) => {
          font((i < t.first ? 9 : 8) * k, false, i < t.first ? INK : MUTED)
          doc.text(ln, d.cell.x + 1.8, ly)
          ly += step
        })
      },
      columnStyles: { 0: { cellWidth: 14 * k }, 2: { cellWidth: 18 * k }, 3: { cellWidth: 21 * k }, 4: { cellWidth: 17 * k }, 5: { cellWidth: 21 * k } },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4 * k
    for (const note of notes) {
      font(8.2 * k)
      const lines = doc.splitTextToSize(T(note.text), W - 2 * M - 8) as string[]
      const h = 7.4 * k + lines.length * 3.7 * k + 2
      if (y + h > H - M - 6 * k) {
        doc.addPage(o.paper, 'portrait')
        y = M
      }
      const edge: RGB = [214, 170, 40]
      doc.setFillColor(255, 246, 214)
      doc.setDrawColor(...edge)
      doc.setLineWidth(0.4)
      doc.rect(M, y, W - 2 * M, h, 'FD')
      font(9.2 * k, true)
      doc.text(T(note.title), M + 4, y + 5 * k)
      font(8.2 * k)
      doc.text(lines, M + 4, y + 9.4 * k, { lineHeightFactor: 1.28 })
      y += h + 3 * k
    }
  })

  const pages = doc.getNumberOfPages()
  const who = [s.company.name, s.company.phone].filter(Boolean).join(' · ')
  // most are called after their address, and some of those have the postcode in the name
  const place = inOneLine(p.name, p.sitePostcode)
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    font(7.4 * k, false, MUTED)
    // the job and the company share the line: neither runs into the other
    const theirs = clip(doc, T(who), (W - 2 * M) * 0.5, T('…'))
    if (who) doc.text(theirs, W - M, H - M + 1, { align: 'right' })
    doc.text(clip(doc, T(place), W - 2 * M - (who ? doc.getTextWidth(theirs) + 5 : 0), T('…')), M, H - M + 1)
  }
  doc.setProperties({ title: `Circuit chart — ${p.name}`, creator: 'EProject' })
  return doc
}
