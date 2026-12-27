// The quote, and the invoice that follows it: what is being done, what it comes to and how to pay.
// What the materials cost and the mark-up on them are the electrician's own business and are never on it.

import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { safeName } from '../model/actions'
import { addressLines, inOneLine, isOnlyWhere, isSamePlace } from '../model/address'
import { MAT_GROUPS } from '../model/materials'
import { sumsFor, type Bill } from '../model/papers'
import { nameKey } from '../model/party'
import { fmtDate, localToday } from '../model/progress'
import { addDays, goesOn, included, money, paidTo, priceUp, tradeOf, type Sums } from '../model/quote'
import { onlyProposed } from '../model/proposed'
import type { Project, Quote, Settings } from '../model/types'
import { ACCENT, BAR, clip, folded, INK, LINE, MUTED, appFont, letterhead, penFor } from './kit'

const M = 16

/** What it is for: in its own words, or else the job. */
const workOf = (p: Project, q: Quote): string => q.title?.trim() || p.name

/** Some words at the top of the page: the first in bold, then an address, then what else there is. */
interface Said {
  bold: string
  at: string
  more: string
}
/**
 * Who it is for and, beside that, what the work is and where. Nothing is on it twice: a job is mostly called after its
 * address, or after the client, and mostly it is where they live. Where it is somewhere else, that is said.
 */
export function headOf(p: Project, q: Quote): { who: Said; work: Said } {
  const name = p.client.name.trim()
  const there = isSamePlace({ address: p.siteAddress, postcode: p.sitePostcode }, p.client)
  const theirs = addressLines(p.client.address, p.client.postcode || (there ? p.sitePostcode : ''), name).join(', ')
  const at = inOneLine(p.siteAddress, p.sitePostcode)
  const what = workOf(p, q).trim()
  const known = isOnlyWhere(what, at) || isOnlyWhere(what, theirs) || nameKey(what) === nameKey(name)
  return {
    who: { bold: name || 'The client', at: theirs, more: p.client.email.trim() },
    work: { bold: known ? '' : what, at: there ? '' : at, more: p.ref.trim() && `Job ${p.ref.trim()}` },
  }
}

/** The lines the client sees, as set out, with what has been asked for already taken off an invoice. They always add up to the net. */
export function clientLines(p: Project, q: Quote, s: Settings, sum: Sums & Partial<Pick<Bill, 'less'>> = priceUp(p, q, tradeOf(s).prices)): { text: string; qty?: string; amount?: number }[] {
  const own = q.lines.filter((l) => l.text.trim() || l.price).map((l) => ({ text: l.text.trim() || 'Other work', qty: l.qty === 1 && !l.unit ? '' : `${l.qty}${l.unit ? ` ${l.unit}` : ''}`, amount: Math.round(l.qty * l.price * 100) / 100 }))
  const out: { text: string; qty?: string; amount?: number }[] = []
  if (q.detail === 'lines') {
    const rows = sum.rows.filter((r) => !r.off && r.materials + r.labour > 0)
    for (const g of MAT_GROUPS) for (const r of rows.filter((x) => x.group === g.id)) out.push({ text: r.label, qty: `${r.qty}${g.unit ? ` ${g.unit}` : ''}`, amount: Math.round((r.materials + r.labour) * 100) / 100 })
    // the odd penny from sharing the labour out goes on the last line; hours with nothing to put them on get one of their own
    const short = Math.round((sum.materials + sum.labour - out.reduce((a, r) => a + (r.amount ?? 0), 0)) * 100) / 100
    if (out.length && Math.abs(short) < 1) out[out.length - 1].amount = Math.round((out[out.length - 1].amount! + short) * 100) / 100
    else if (short) out.push({ text: 'Labour', amount: short })
  } else if (q.detail === 'sections') {
    if (sum.materials) out.push({ text: 'Materials', amount: sum.materials })
    // with nothing put against the materials, calling it labour would say that they are extra
    if (sum.labour) out.push({ text: !sum.materials && sum.unpriced ? 'The work described' : 'Labour', amount: sum.labour })
  } else {
    const all = sum.materials + sum.labour
    if (all) out.push({ text: 'Labour and materials for the work described', amount: Math.round(all * 100) / 100 })
  }
  out.push(...own)
  if (sum.discount) out.push({ text: 'Discount', amount: -sum.discount })
  for (const x of sum.less ?? []) out.push({ text: `Less the ${x.part === 'deposit' ? 'deposit' : 'part'} on invoice ${x.no}, ${fmtDate(x.date)}`, amount: -x.net })
  return out
}

/** What is drawn at the end of it: only what is proposed, on the storeys that it is on. */
function drawingWith(p: Project, q: Quote) {
  if (!q.proposes?.length || q.plain || q.noDrawing) return undefined
  const got = onlyProposed(p, q.proposes)
  const levels = [...new Set([...got.job.points, ...got.says].map((x) => x.levelId))]
  return levels.length ? { ...got, levels } : undefined
}

export async function buildQuotePdf(p: Project, as: Quote, s: Settings, kind: 'quote' | 'invoice'): Promise<jsPDF> {
  const q = goesOn(as, kind, localToday())
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const { font: FONT, T } = await appFont(doc)
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const t = tradeOf(s)
  const sum = sumsFor(p, q, kind, t.prices)
  const { payTo, vatNo } = paidTo(p, q, t)
  const inv = kind === 'invoice' ? q.invoice : undefined
  let y = M
  const font = penFor(doc, FONT)
  const ensure = (h: number) => {
    if (y + h > H - 18) {
      doc.addPage()
      y = M
    }
  }
  /** Text that runs on to as many lines, and pages, as it needs. */
  const para = (text: string, size = 9, bold = false, colour = INK, w = W - 2 * M) => {
    font(size, bold, colour)
    const step = size * 0.48
    for (const ln of doc.splitTextToSize(T(text), w) as string[]) {
      ensure(step)
      font(size, bold, colour)
      doc.text(ln, M, y + step * 0.75)
      y += step
    }
  }
  const heading = (words: string) => {
    ensure(14)
    doc.setFillColor(...ACCENT)
    doc.rect(M, y, 1.2, 4.6, 'F')
    font(9.6, true)
    doc.text(T(words), M + 3.4, y + 3.6)
    y += 7
  }

  // who it is from
  y = await letterhead(doc, { font, T }, s.company, {
    M,
    y,
    title: inv ? 'Invoice' : 'Quote',
    facts: inv ? [inv.number, fmtDate(inv.date), `Pay by ${fmtDate(addDays(inv.date, inv.dueDays))}`] : [q.number, fmtDate(q.date), `Valid until ${fmtDate(addDays(q.date, q.validDays))}`],
    extra: [s.company.registration.trim() && [s.company.scheme.trim(), s.company.registration.trim()].filter(Boolean).join(' '), vatNo && q.vat !== undefined && `VAT number ${vatNo}`].filter(Boolean).join('  ·  '),
  })

  // who it is for, and what and where the work is
  const half = (W - 2 * M - 8) / 2
  const block = (x: number, head: string, { bold, at, more }: Said) => {
    if (!bold && !at && !more) return y
    font(7.6, true, MUTED)
    doc.text(head.toUpperCase(), x, y + 2)
    let yy = y + 6.6
    for (const [ln, big] of [[bold, true], [at], [more]] as [string, boolean?][]) {
      font(9.4, big)
      for (const part of ln ? folded(doc, T(ln), half) : []) {
        doc.text(part, x, yy)
        yy += 4.4
      }
    }
    return yy
  }
  const top = headOf(p, q)
  y = Math.max(block(M, 'For', top.who), block(M + half + 8, 'The work', top.work)) + 3

  if (q.intro?.trim()) {
    para(q.intro.trim(), 9.4)
    y += 3
  }

  // what it takes in, before what it comes to: a price on its own says nothing of what it is for
  const words = included(p, q, sum).trim()
  if (words) {
    heading(inv ? 'What was done' : 'What is included')
    for (const line of words.split('\n').map((x) => x.trim()).filter(Boolean)) {
      const [, what, rest] = /^([^:]{2,24}):\s+(.+)$/.exec(line) ?? []
      if (!what) {
        para(line, 9)
        continue
      }
      font(9)
      const said = doc.splitTextToSize(T(rest), W - 2 * M - 42) as string[]
      ensure(Math.min(said.length, 4) * 4.32)
      font(9, false, MUTED)
      doc.text(T(what), M, y + 3.24)
      for (const ln of said) {
        ensure(4.32)
        font(9)
        doc.text(ln, M + 42, y + 3.24)
        y += 4.32
      }
      y += 0.9
    }
    y += 3
  }

  // where it all goes, on a drawing of each storey that any of it is on
  const drawn = !inv && drawingWith(p, q)
  if (drawn) {
    para('Where everything goes is on the drawing at the end.', 8.4, false, MUTED)
    y += 3
  }

  const lines = clientLines(p, q, s, sum)
  const counts = lines.some((l) => l.qty)
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M, top: M, bottom: 20 },
    theme: 'plain',
    styles: { font: FONT, fontSize: 9.2, cellPadding: { top: 1.7, bottom: 1.7, left: 2, right: 2 }, textColor: INK, overflow: 'linebreak', valign: 'top' },
    headStyles: { font: FONT, fontStyle: 'bold', fillColor: BAR, textColor: INK },
    columnStyles: counts ? { 1: { cellWidth: 24, halign: 'right' }, 2: { cellWidth: 32, halign: 'right' } } : { 1: { cellWidth: 32, halign: 'right' } },
    head: [(counts ? ['Description', 'Number', 'Amount'] : ['Description', 'Amount']).map(T)],
    // something put in with no price of its own is part of the rest
    body: lines.map((l) => (counts ? [l.text, l.qty ?? '', l.amount ? money(l.amount) : 'Included'] : [l.text, l.amount ? money(l.amount) : 'Included']).map(T)),
    didParseCell: (d) => {
      if (d.section === 'head' && d.column.index > 0) d.cell.styles.halign = 'right'
    },
    didDrawCell: (d) => {
      if (d.section !== 'body') return
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.15)
      doc.line(d.cell.x, d.cell.y + d.cell.height, d.cell.x + d.cell.width, d.cell.y + d.cell.height)
    },
  })
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4

  const totals: [string, string, boolean?][] = []
  if (q.vat !== undefined) {
    totals.push(['Total before VAT', money(sum.net)])
    totals.push([q.reverse ? `VAT at ${q.vat}% — for you to account for` : `VAT at ${q.vat}%`, money(sum.vat)])
  }
  totals.push([inv && !inv.paid ? 'Total to pay' : 'Total', money(sum.total), true])
  if (inv?.paid) {
    totals.push(['Paid already', money(-inv.paid)])
    // paid more than it came to: the difference is theirs to have back
    totals.push([inv.paid > sum.total + 0.004 ? 'Owed back to you' : 'Left to pay', money(Math.abs(sum.total - inv.paid)), true])
  }
  ensure(totals.length * 6 + 4)
  for (const [name, amount, bold] of totals) {
    font(bold ? 11.5 : 9.4, bold, bold ? INK : MUTED)
    doc.text(T(name), W - M - 40, y + 4, { align: 'right' })
    font(bold ? 11.5 : 9.4, bold)
    doc.text(T(amount), W - M - 2, y + 4, { align: 'right' })
    y += bold ? 7 : 5.4
  }
  if (q.vat !== undefined && q.reverse) {
    y += 1
    para('Domestic reverse charge applies: the customer accounts for the VAT shown to HMRC, and it is not included in the total to pay.', 8.4, false, MUTED)
  }
  y += 4

  const part = (head: string, text: string | undefined) => {
    if (!text?.trim()) return
    heading(head)
    para(text.trim(), 9)
    y += 4
  }
  if (inv) part('How to pay', payTo)
  else part('Not included', q.excludes)
  part('Terms', q.terms)
  if (!inv) {
    ensure(24)
    font(9.6, true)
    doc.text(T('To accept this quote'), M, y + 4)
    font(9, false, MUTED)
    doc.text(T('Signed'), M, y + 14)
    doc.text(T('Date'), M + 100, y + 14)
    doc.setDrawColor(...LINE)
    doc.line(M + 14, y + 14.5, M + 92, y + 14.5)
    doc.line(M + 110, y + 14.5, W - M, y + 14.5)
  }

  const pages = doc.getNumberOfPages()
  if (drawn) await (await import('./planPdf')).buildPlanPdf(drawn.job, s, { paper: 'a4', cables: false, sizes: false, numbers: false, levels: drawn.levels }, { doc, no: q.number, date: q.date, says: drawn.says })
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    font(7.4, false, MUTED)
    const said = inv ? inv.number : q.number
    doc.text([s.company.name && clip(doc, T(s.company.name), W - 2 * M - 26 - doc.getTextWidth(T(said)), T('…')), T(said)].filter(Boolean).join(T('  ·  ')), M, H - 9)
    doc.text(`Page ${i} of ${pages}`, W - M, H - 9, { align: 'right' })
  }
  doc.setProperties({ title: `${inv ? `Invoice ${inv.number}` : `Quote ${q.number}`} — ${workOf(p, q)}`, creator: 'EProject' })
  return doc
}

export const quoteFile = (p: Project, q: Quote, kind: 'quote' | 'invoice'): string => `${kind === 'invoice' ? 'Invoice' : 'Quote'}-${safeName(`${kind === 'invoice' && q.invoice ? q.invoice.number : q.number} ${workOf(p, q)}`)}.pdf`
