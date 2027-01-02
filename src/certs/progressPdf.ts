// The progress report: one or two pages to send to the client or the office,
// showing how much of the job is done, building by building, and the daily log.

import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { safeName } from '../model/actions'
import { inOneLine, isOnlyWhere } from '../model/address'
import { showPdfSoon } from '../ui/pdf'
import { fmtDate, forecast, groups, history, localToday } from '../model/progress'
import { jobNo } from '../model/jobno'
import { buildingCode } from '../model/site'
import type { Project, Settings } from '../model/types'
import { ACCENT, BAR, folded, GREEN, INK, LINE, MUTED, RED, appFont, letterhead, penFor, type RGB } from '../print/kit'

const M = 14

export async function buildProgressPdf(p: Project, s: Settings): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const { font: FONT, T } = await appFont(doc)
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const pr = p.progress
  const f = forecast(pr, localToday())
  let y = M

  const font = penFor(doc, FONT)
  const ensure = (h: number) => {
    if (y + h > H - 16) {
      doc.addPage()
      y = M
    }
  }
  const bar = (x: number, yy: number, w: number, h: number, pct: number, colour: RGB = GREEN) => {
    doc.setFillColor(...BAR)
    doc.roundedRect(x, yy, w, h, h / 2, h / 2, 'F')
    const v = Math.max(0, Math.min(100, pct))
    if (v > 0.5) {
      doc.setFillColor(...colour)
      doc.roundedRect(x, yy, Math.max(h, (w * v) / 100), h, h / 2, h / 2, 'F')
    }
  }
  const title = (text: string) => {
    ensure(14)
    doc.setFillColor(...BAR)
    doc.rect(M, y, W - 2 * M, 6.4, 'F')
    doc.setFillColor(...ACCENT)
    doc.rect(M, y, 1.2, 6.4, 'F')
    font(9.5, true)
    doc.text(T(text.toUpperCase()), M + 3.2, y + 4.4)
    y += 9
  }

  // heading
  y = await letterhead(doc, { font, T }, s.company, { M, y, title: 'Progress report', facts: [`As of ${fmtDate(localToday())}`] })
  // a job called after its address has the whole of that for its name, and not the two one under the other
  const where = inOneLine(p.siteAddress, p.sitePostcode)
  const same = !!where && isOnlyWhere(p.name, where)
  font(11, true)
  // a long one runs on to further lines: move down by as many as were drawn
  for (const part of folded(doc, T(same ? where : p.name), W - 2 * M)) {
    doc.text(part, M, y + 4)
    y += 5
  }
  y += 1
  font(8.6, false, MUTED)
  for (const ln of [same ? '' : where, [jobNo(p.ref), p.client.name && `Client: ${p.client.name}`].filter(Boolean).join('   ·   ')].filter(Boolean))
    for (const part of folded(doc, T(ln), W - 2 * M)) {
      doc.text(part, M, y + 3.4)
      y += 4.4
    }
  y += 3
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.2)
  doc.line(M, y, W - M, y)
  y += 6

  // the whole job, where it is kept track of: a job can have its daily log and nothing else
  const staged = !!pr?.stages.length
  if (staged) {
    font(30, true)
    const big = `${Math.round(f.done)}%`
    doc.text(big, M, y + 10)
    const bw = doc.getTextWidth(big)
    font(11, true)
    doc.text(T('done'), M + bw + 3, y + 5)
    font(9, false, MUTED)
    doc.text(T(f.done >= 99.5 ? 'The work is finished.' : `${Math.round(f.left)}% left to do`), M + bw + 3, y + 10)
    if (f.slip !== undefined && f.done < 99.5) {
      font(9.5, true, f.slip > 0 ? RED : GREEN)
      doc.text(T(f.slip > 0 ? `${f.slip} day${f.slip === 1 ? '' : 's'} late at this rate` : f.slip < 0 ? `${-f.slip} day${f.slip === -1 ? '' : 's'} ahead at this rate` : 'On time at this rate'), W - M, y + 8, { align: 'right' })
    }
    y += 14
    bar(M, y, W - 2 * M, 5, f.done)
    y += 10
  }

  const facts: [string, string][] = [
    ['Started', fmtDate(pr?.start)],
    ...(staged || pr?.due ? [['Due to finish', fmtDate(pr?.due)] as [string, string]] : []),
    ['Days worked', String(f.daysWorked)],
    ['Hours logged', String(Math.round(f.hours))],
    ...(staged
      ? ([
          ['Rate so far', f.rate > 0 ? `${f.rate.toFixed(1)}% a day` : '—'],
          ['Working days left', f.daysLeft === undefined ? '—' : String(f.daysLeft)],
          ['Finish at this rate', f.done >= 99.5 ? 'Done' : fmtDate(f.finish)],
        ] as [string, string][])
      : []),
  ]
  const cw = (W - 2 * M) / 4
  facts.forEach(([k, v], i) => {
    const x = M + (i % 4) * cw
    const yy = y + Math.floor(i / 4) * 10
    font(6.8, false, MUTED)
    doc.text(T(k.toUpperCase()), x, yy + 2.6)
    font(9.6, true)
    doc.text(T(v), x, yy + 7)
  })
  y += Math.ceil(facts.length / 4) * 10 + 4

  // building by building, stage by stage
  const gs = groups(p)
  for (const g of gs) {
    title(`${g.building && p.kind === 'site' ? `${buildingCode(p, g.building)}  ` : ''}${g.label} — ${Math.round(g.percent)}%`)
    for (const st of g.stages) {
      font(8.6)
      const name = doc.splitTextToSize(T(st.name), W - 2 * M - 70) as string[]
      ensure(7 + (name.length - 1) * 3.7)
      font(8.6)
      doc.text(name, M, y + 3.2)
      bar(W - M - 64, y + 0.8, 50, 3, st.done, st.done >= 100 ? GREEN : ACCENT)
      font(8.6, true)
      doc.text(`${Math.round(st.done)}%`, W - M, y + 3.2, { align: 'right' })
      y += 6 + (name.length - 1) * 3.7
    }
    y += 3
  }

  // the daily log
  const hist = pr ? history(pr).reverse() : []
  if (hist.length) {
    title('Daily log')
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M, top: M, bottom: 16 },
      theme: 'grid',
      // a day is never cut in two by the foot of a page
      rowPageBreak: 'avoid',
      styles: { font: FONT, fontSize: 7.8, cellPadding: 1.3, textColor: INK, lineColor: LINE, lineWidth: 0.2, overflow: 'linebreak', valign: 'top' },
      headStyles: { font: FONT, fontStyle: 'bold', fillColor: BAR, textColor: INK, lineColor: LINE, lineWidth: 0.2 },
      columnStyles: { 0: { cellWidth: 25 }, 1: { cellWidth: 24 }, 2: { cellWidth: 12, halign: 'right' }, 3: { cellWidth: 12, halign: 'right' }, ...(staged ? { 4: { cellWidth: 15, halign: 'right' } } : {}) },
      head: [['Date', 'Engineer', 'Hours', 'People', ...(staged ? ['Build at'] : []), 'What was done', 'Hold-ups']].map((r) => r.map(T)),
      body: hist.map((d) => [fmtDate(d.date).replace(/ \d{4}$/, ''), d.engineer, String(d.hours), String(d.people), ...(staged ? [`${Math.round(d.overall)}%`] : []), d.notes, d.holdUps].map(T)),
    })
  }

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    font(7, false, MUTED)
    if (staged) doc.text(T('Progress is the engineer’s assessment of each stage, weighted by the size of the stage.'), M, H - 8)
    doc.text(`Page ${i} of ${pages}`, W - M, H - 8, { align: 'right' })
  }
  doc.setProperties({ title: `Progress report — ${p.name}`, creator: 'EProject' })
  return doc
}

export async function exportProgressPdf(p: Project, s: Settings): Promise<void> {
  const show = showPdfSoon()
  const doc = await buildProgressPdf(p, s)
  show({ blob: doc.output('blob'), name: `${safeName(p.name)}-progress-${localToday()}.pdf`, title: `Progress report — ${p.name}` })
}
