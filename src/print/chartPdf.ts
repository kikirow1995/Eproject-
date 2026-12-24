// The chart that goes inside the door of a board: every way, what it feeds and what protects it,
// with the notices BS 7671 asks to have fixed at the board.

import { jsPDF } from 'jspdf'
import autoTable, { type RowInput } from 'jspdf-autotable'
import { nextDue } from '../certs/due'
import { rcdOf } from '../elec/calc'
import { roomForItem } from '../geom/geom'
import { fmtDate } from '../model/progress'
import type { Board, Certificate, Circuit, Project, Settings } from '../model/types'
import { ACCENT, BAR, clip, INK, LINE, MUTED, appFont, loadImage, penFor, type RGB } from './kit'
import type { ChartOpts } from './sheets'

/** The rooms a circuit has something in, the fullest first. */
export function roomsServed(p: Project, c: Circuit): string[] {
  const n = new Map<string, number>()
  for (const pt of p.points) {
    if (pt.circuitId !== c.id) continue
    const l = p.buildings.find((b) => b.id === pt.buildingId)?.levels.find((x) => x.id === pt.levelId)
    const r = roomForItem(l, pt)
    if (r) n.set(r.name, (n.get(r.name) ?? 0) + 1)
  }
  return [...n].sort((a, b) => b[1] - a[1]).map(([k]) => k)
}

/** What a way is listed as: its number, with the phase where the board has three. */
const wayName = (b: Board, c: Circuit) => (b.phases === 3 && c.phase !== '3P' ? `${c.way} ${c.phase}` : String(c.way))

const MAIN: Record<Board['mainType'], string> = { switch: 'main switch', rcd: 'RCD main switch', mcb: 'MCB main', mccb: 'MCCB main', fuse: 'fused main' }

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

/** The day a certificate says the installation was looked at, or failing that the day it went out. */
const lookedAt = (c: Certificate): string | undefined => [c.data.inspDateTo, c.data.inspDateFrom, c.firstIssued, c.issued].find(isDate)

/**
 * The dates off the latest certificate for the whole installation: when it was
 * last inspected, and when it is next due. One for an extra circuit says
 * nothing about when the rest was looked at.
 */
export function lastInspection(p: Project): { last?: string; next?: string } {
  const whole = (c: Certificate) => !!c.whole || (!!c.covers && p.circuits.length > 0 && p.circuits.every((x) => c.covers!.includes(x.id)))
  const all = p.certificates.filter((c) => (c.formId === 'eicr' || c.formId === 'eic') && c.status === 'issued' && !c.replacedBy && lookedAt(c)).sort((a, b) => lookedAt(b)!.localeCompare(lookedAt(a)!))
  // a report brought in is taken to be for all of it, unless somebody has said otherwise; so is anything that does not say, where there is nothing better
  const c = all.find((x) => whole(x) || (x.formId === 'eicr' && !x.covers)) ?? all.find((x) => !x.covers)
  return c ? { last: lookedAt(c), next: nextDue(c) } : {}
}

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
  const { last, next } = lastInspection(p)

  boards.forEach((b, n) => {
    if (n) doc.addPage(o.paper, 'portrait')
    const mine = p.circuits.filter((c) => c.boardId === b.id).sort((x, y) => x.way - y.way || x.phase.localeCompare(y.phase))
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
    const from = feeder ? p.boards.find((x) => x.id === feeder.boardId)?.name : undefined
    const about = [b.mainRating ? `${b.mainRating} A ${MAIN[b.mainType]}${b.mainType === 'rcd' && b.mainIdn ? `, ${b.mainIdn} mA` : ''}` : '', from ? `fed from ${from}, circuit ${feeder!.way}` : 'fed from the supply', b.spd ? 'surge protection fitted' : ''].filter(Boolean).join(' · ')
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
      const spare = !c || (/^(spare|blank)\b/i.test(c.name.trim()) && !p.points.some((x) => x.circuitId === c.id))
      const rooms = c && o.rooms && !spare ? roomsServed(p, c).filter((r) => !c.name.toLowerCase().includes(r.toLowerCase())) : []
      const where = rooms.length > 5 ? `${rooms.slice(0, 5).join(', ')} and ${rooms.length - 5} more` : rooms.join(', ')
      const grey = { textColor: MUTED }
      const rcd = c && rcdOf(c, b, p)
      body.push([
        { content: way, styles: { fontStyle: 'bold', halign: 'center' } },
        { content: T(c ? c.name + (where ? `\n${where}` : '') : 'Spare'), styles: spare ? grey : {} },
        c && !(spare && !c.ocpd.rating) ? { content: T(`${c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO' ? c.ocpd.curve : ''}${c.ocpd.rating} A`), styles: { halign: 'center', fontStyle: 'bold' } } : '',
        c ? T(c.ocpd.type) : '',
        // nobody has said what it is set to: it is an RCD, and no more than that
        rcd ? { content: T(rcd.idn ? `${rcd.idn} mA` : 'RCD'), styles: { halign: 'center' } } : { content: c ? T('–') : '', styles: { halign: 'center', ...grey } },
        c && !spare ? { content: T(`${c.csa} mm²`), styles: { halign: 'center' } } : '',
      ])
    }
    const used = new Set<number>()
    for (const c of mine) {
      for (let w = 1; w < c.way && w <= b.ways; w++)
        if (!used.has(w) && !mine.some((x) => x.way === w)) {
          used.add(w)
          row(String(w))
        }
      used.add(c.way)
      row(wayName(b, c), c)
    }
    for (let w = 1; w <= b.ways; w++) if (!used.has(w)) row(String(w))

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
  const place = [p.name, p.sitePostcode].filter(Boolean).join(', ')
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
