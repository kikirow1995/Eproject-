// A job written up as a PDF, with the company's name and logo on it: to send to the customer, or to keep.

import type { jsPDF } from 'jspdf'
import { bitsOf } from '../model/archive'
import { COST_KIND, MATERIAL_STATE, PAY_WAY } from '../model/choices'
import { total } from '../model/hours'
import { byNewest, called, clientOf, howMany, placeOf, STATUS } from '../model/jobs'
import { owed, pounds, received } from '../model/money'
import type { Filed, ID } from '../model/types'
import { dayOf, full, span, timeOf, today } from '../model/when'
import { happened } from '../model/whereabouts'
import { LOGO } from '../ui/brand'
import { blobOf } from './files'
import { choicesNow, listOf, useCp } from './store'

/** What can be put in it, or left out. */
export type Part = 'about' | 'done' | 'notes' | 'photos' | 'materials' | 'time' | 'certs' | 'signed'

const M = 16
const W = 210
const H = 297
const INK: [number, number, number] = [21, 21, 19]
const SOFT: [number, number, number] = [96, 97, 88]
const YELLOW: [number, number, number] = [251, 206, 10]

/** The letters a PDF's own typeface has. Anything else is put the nearest way it can be. */
const plain = (s: string): string =>
  s
    .replace(/\s?Ω/g, ' ohms')
    .replace(/−/g, '-')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/[^\x20-\x7e\n\xa0-\xff‘’“”–—•…€]/g, (c) => c.normalize('NFD').replace(/[^\x20-\x7e]/g, ''))

/** Any picture, as something a PDF can hold. */
async function asImage(src: string, side: number, type = 'image/jpeg'): Promise<{ data: string; w: number; h: number }> {
  const img = new Image()
  img.src = src
  await img.decode()
  const [w, h] = [img.naturalWidth || 1200, img.naturalHeight || 900]
  const k = Math.min(type === 'image/png' ? 9 : 1, side / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * k)
  c.height = Math.round(h * k)
  const g = c.getContext('2d')!
  // on paper, not see-through: a PDF draws a grey line round anything that fades out at its edge
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, c.width, c.height)
  const data = c.toDataURL(type, 0.82)
  c.width = c.height = 0
  return { data, w, h }
}
async function photo(f: Filed) {
  const url = URL.createObjectURL(await blobOf(f.path))
  try {
    return await asImage(url, 1100)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** All of it, with the money and what is private, to be kept and not sent. */
export const jobRecord = (id: ID) => jobReport(id, ['about', 'done', 'notes', 'photos', 'materials', 'time', 'certs', 'signed'], true)

export async function jobReport(id: ID, parts: Part[], whole = false): Promise<{ blob: Blob; name: string }> {
  const { all } = useCp.getState()
  const j = all.jobs[id]
  const c = clientOf(j, all.clients)
  const bits = bitsOf(all)
  const p = placeOf(j, c)
  const co = choicesNow().company
  const has = (x: Part) => parts.includes(x)
  const [{ jsPDF: Pdf }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const d: jsPDF = new Pdf({ unit: 'mm', format: 'a4', compress: true })
  d.setProperties({ title: `${j.number} ${j.title}`, author: co.name, creator: co.name })
  let y = 0
  const ink = (rgb = INK) => d.setTextColor(...rgb)
  const room = (h: number) => {
    if (y + h <= H - 20) return
    d.addPage()
    y = 20
  }
  const text = (s: string, { size = 10.5, bold = false, rgb = INK, x = M, w = W - 2 * M, gap = 2 }: { size?: number; bold?: boolean; rgb?: [number, number, number]; x?: number; w?: number; gap?: number } = {}) => {
    d.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
    const lh = size * 0.46
    for (const line of d.splitTextToSize(plain(s), w) as string[]) {
      room(lh)
      ink(rgb)
      d.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
      d.text(line, x, y + lh * 0.8)
      y += lh
    }
    y += gap
  }
  const heading = (s: string) => {
    room(22)
    y += 5
    d.setFillColor(...YELLOW).rect(M, y + 0.4, 1.6, 5.4, 'F')
    text(s, { size: 13, bold: true, x: M + 4.5, gap: 2.5 })
  }

  // ── the top ──
  d.setFillColor(...YELLOW).rect(0, 0, W, 5, 'F')
  try {
    const logo = await asImage(LOGO, 1000, 'image/png')
    const h = 34
    d.addImage(logo.data, 'PNG', W - M - (h * logo.w) / logo.h, 11, (h * logo.w) / logo.h, h, undefined, 'FAST')
  } catch {
    // it is still a report without it
  }
  y = 16
  text(whole ? 'Complete job record' : 'Job report', { size: 11, bold: true, rgb: SOFT, w: 110, gap: 1.5 })
  text(called(j, c), { size: 21, bold: true, w: 112, gap: 3 })
  d.setFont('courier', 'bold').setFontSize(13)
  const tag = d.getTextWidth(plain(j.number)) + 8
  d.setFillColor(...YELLOW).roundedRect(M, y, tag, 8.4, 1.6, 1.6, 'F')
  ink()
  d.text(plain(j.number), M + 4, y + 5.9)
  y = Math.max(y + 14, 52)

  // ── who, where and when ──
  const done = j.finished_at ? full(dayOf(j.finished_at)) : ''
  const facts: [string, string][] = [
    ['Client', [c?.name, c?.contact, ...(whole ? [c?.phone, c?.phone2, c?.email] : [])].filter(Boolean).join('\n')],
    ['Site', [j.site, p.address, p.postcode].filter(Boolean).join('\n')],
    [done ? 'Completed' : 'Status', done || STATUS[j.status].name],
    ['Carried out by', j.staff.map((s) => all.staff[s]?.name).filter(Boolean).join('\n')],
  ].filter((x): x is [string, string] => !!x[1])
  autoTable(d, {
    startY: y,
    margin: { left: M, right: M },
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 10, textColor: INK, cellPadding: { top: 0.6, right: 5, bottom: 0.6, left: 0 }, valign: 'top' },
    head: [facts.map((f) => f[0])],
    headStyles: { textColor: SOFT, fontStyle: 'normal', fontSize: 9 },
    body: [facts.map((f) => plain(f[1]))],
  })
  const after = () => (d as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  y = after() + 3
  d.setDrawColor(200, 201, 192).setLineWidth(0.25).line(M, y, W - M, y)

  if (whole) text([[j.kind, `Created ${full(dayOf(j.created_at))}`].filter(Boolean).join('. '), j.closed_at && `archived ${full(dayOf(j.closed_at))}`, j.status === 'cancelled' && 'cancelled', `this copy made ${full(today())}`].filter(Boolean).join(', '), { size: 9, rgb: SOFT, gap: 0 })
  if (has('about') && (j.about || (whole && j.access))) {
    heading('Description of work')
    if (j.about) text(j.about)
    if (whole && j.access) text(`Access: ${j.access}`)
  }
  const tasks = listOf(all, 'tasks').filter((t) => t.job_id === id && (whole || t.done_at)).sort((a, b) => a.sort - b.sort)
  if (has('done') && tasks.length) {
    heading(whole ? 'Checklist' : 'Work completed')
    for (const t of tasks) {
      room(6)
      if (t.done_at) d.setDrawColor(...INK).setLineWidth(0.7).lines([[1.1, 1.3], [2.1, -2.9]], M + 0.6, y + 2.6)
      text(t.done_at ? t.text : `${t.text} (not completed)`, { x: M + 6, w: W - 2 * M - 6, gap: 1.2 })
    }
  }
  const notes = listOf(all, 'notes').filter((n) => n.job_id === id && (whole || !n.hidden)).sort((a, b) => -byNewest(a, b))
  if (has('notes') && notes.length) {
    heading('Notes')
    for (const n of notes) {
      text(`${all.staff[n.by_id ?? '']?.name ?? co.name}, ${full(dayOf(n.created_at))}${whole ? `, ${timeOf(n.created_at)}${n.outcome ? (n.outcome === 'finished' ? ', job completed' : ', job not completed') : ''}${n.hidden ? ', private' : ''}` : ''}`, { size: 9, rgb: SOFT, gap: 0.4 })
      text(n.text, { gap: 3 })
    }
  }
  const files = listOf(all, 'files').filter((f) => f.job_id === id && (whole || !f.hidden) && f.type.startsWith('image/'))
  if (has('photos')) {
    interface Shot { f: Filed; pic: Awaited<ReturnType<typeof photo>> }
    // so many of each, so that it can still be sent by email. The rest of them are beside it in the job file
    const most = whole ? 24 : 12
    const got = async (kind: Filed['kind']): Promise<Shot[]> => {
      const some = files.filter((f) => f.kind === kind).sort((a, b) => -byNewest(a, b)).slice(0, most)
      return (await Promise.all(some.map((f) => photo(f).then((pic) => ({ f, pic }), () => undefined)))).filter((x) => !!x)
    }
    const w = (W - 2 * M - 6) / 2
    // two side by side, each as tall as it is, up to a point, with what it shows written under it
    const rows = (name: string, all: (Shot | undefined)[][], under: (s: Shot, k: number) => string) => {
      all.forEach((row, i) => {
        const tall = Math.min(92, Math.max(...row.map((s) => (s ? (w * s.pic.h) / s.pic.w : 0))))
        const words = row.some((s, k) => s && under(s, k)) ? 6 : 0
        room(tall + words + 5 + (i ? 0 : 16))
        if (!i) heading(name)
        row.forEach((s, k) => {
          if (!s) return
          const by = Math.min(w / s.pic.w, tall / s.pic.h)
          const x = M + k * (w + 6)
          d.addImage(s.pic.data, 'JPEG', x, y, s.pic.w * by, s.pic.h * by, undefined, 'FAST')
          if (!under(s, k)) return
          ink(SOFT)
          d.setFont('helvetica', 'normal').setFontSize(9)
          d.text((d.splitTextToSize(plain(under(s, k)), w) as string[])[0], x, y + tall + 4.4)
        })
        y += tall + words + 5
      })
    }
    const twos = (some: Shot[]) => Array.from({ length: Math.ceil(some.length / 2) }, (_, i) => some.slice(i * 2, i * 2 + 2))
    const [before, during, after_, other] = await Promise.all((['before', 'during', 'after', 'photo'] as const).map(got))
    // how it was on the left, and how it is now on the right
    if (before.length && after_.length) rows('Before and after', Array.from({ length: Math.max(before.length, after_.length) }, (_, i) => [before[i], after_[i]]), (s, k) => [k ? 'After' : 'Before', s.f.caption].filter(Boolean).join(': '))
    else if (before.length || after_.length) rows(before.length ? 'Before' : 'After', twos(before.length ? before : after_), (s) => s.f.caption)
    if (during.length) rows('During the work', twos(during), (s) => s.f.caption)
    if (other.length) rows('Photos', twos(other), (s) => s.f.caption)
    const out = files.filter((f) => ['before', 'during', 'after', 'photo'].includes(f.kind)).length - before.length - during.length - after_.length - other.length
    if (whole && out > 0) text(`${out} more ${out === 1 ? 'photo is' : 'photos are'} kept with the job, and in the Photos folder of its job file.`, { size: 9, rgb: SOFT })
  }
  const table = (name: string, head: string[], body: (string | number)[][], right: number[] = [], widths: number[] = []) => {
    heading(name)
    autoTable(d, {
      startY: y,
      margin: { left: M, right: M, bottom: 20 },
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 10, textColor: INK, cellPadding: { top: 1.7, right: 3, bottom: 1.7, left: 0 }, lineColor: [219, 221, 211], lineWidth: { bottom: 0.2 } },
      headStyles: { textColor: SOFT, fontStyle: 'normal', fontSize: 9 },
      columnStyles: Object.fromEntries([...right.map((i) => [i, { halign: 'right' as const }]), ...widths.map((w, i) => [i, { cellWidth: w }])]),
      didParseCell: (h) => {
        if (h.section === 'head' && right.includes(h.column.index)) h.cell.styles.halign = 'right'
      },
      head: head.some(Boolean) ? [head] : undefined,
      body: body.map((r) => r.map((x) => plain(String(x)))),
    })
    y = after() + 2
  }
  const parts_ = listOf(all, 'materials').filter((m) => m.job_id === id && (m.state === 'used' || m.state === 'got'))
  if (whole) {
    const m = all.money[id]
    const paid = [...(bits.payments.get(id) ?? [])].sort((a, b) => (a.on_day < b.on_day ? -1 : 1))
    const due = owed(m)
    const lines: [string, string][] = m
      ? ([
          ['Agreed price, before VAT', m.quote_pence !== null && pounds(m.quote_pence)], ['Customer PO number', m.po_number], ['Invoice number', m.invoice_number], ['Invoice date', m.invoiced_on && full(m.invoiced_on)],
          ['Invoice amount, before VAT', m.invoice_pence !== null && pounds(m.invoice_pence)], ['VAT', m.vat_pence !== null && pounds(m.vat_pence)], ['Invoice total', m.vat_pence !== null && pounds(due)],
          ['Paid in full', m.paid_on && full(m.paid_on)], ['Outstanding', !m.paid_on && m.invoiced_on && pounds(Math.max(0, due - received(paid)))], ['Notes', m.notes],
        ] as [string, string | false | null][]).filter((x): x is [string, string] => !!x[1])
      : []
    if (lines.length) table('Price and invoice', ['', ''], lines, [], [70])
    if (paid.length) table('Payments received', ['Date', 'Method', 'Note', 'Amount'], [...paid.map((p) => [full(p.on_day), PAY_WAY[p.how], p.note || (p.pence < 0 ? 'Refund' : ''), pounds(p.pence)]), ['Total', '', '', pounds(received(paid))]], [3])
    const stuff = bits.materials.get(id) ?? []
    if (stuff.length) table('Materials', ['Item', 'Code', 'Status', 'Quantity', 'Cost'], stuff.map((x) => [x.name, x.code, MATERIAL_STATE[x.state], howMany(x), x.pence === null ? '' : pounds(Number(x.pence) * Number(x.qty))]), [3, 4])
    const bills = bits.bills.get(id) ?? []
    if (bills.length) table('Supplier invoices', ['Supplier', 'Number', 'Date', 'Before VAT', 'Total'], bills.map((b) => [b.supplier, b.number, b.dated ? full(b.dated) : '', pounds(Number(b.net_pence)), pounds(Number(b.net_pence) + Number(b.vat_pence))]), [3, 4])
    const costs = bits.costs.get(id) ?? []
    if (costs.length) table('Expenses', ['Date', 'Employee', 'Item', 'Amount'], costs.map((x) => [full(x.on_day), all.staff[x.staff_id]?.name ?? '', [COST_KIND[x.kind], x.note].filter(Boolean).join(': '), pounds(x.pence)]), [3])
    const visits = [...(bits.visits.get(id) ?? [])].sort((a, b) => (a.starts < b.starts ? -1 : 1))
    if (visits.length) table('Visits', ['Date', 'Time', 'Employees', 'Notes'], visits.map((v) => [full(dayOf(v.starts)), v.all_day ? 'All day' : `${timeOf(v.starts)} to ${timeOf(v.ends)}`, v.staff.map((s) => all.staff[s]?.name).filter(Boolean).join(', '), v.notes]))
  }
  if (!whole && has('materials') && parts_.length) table('Materials used', ['Item', 'Code', 'Quantity'], parts_.map((m) => [m.name, m.code, howMany(m)]), [2])
  const times = listOf(all, 'times').filter((t) => t.job_id === id && t.ends).sort((a, b) => (a.starts < b.starts ? -1 : 1))
  if (has('time') && times.length) table('Labour', ['Date', 'Employee', 'Hours'], [...times.map((t) => [full(dayOf(t.starts)), all.staff[t.staff_id]?.name ?? '', span(total([t]))]), ['Total', '', span(total(times))]], [2])
  const certs = listOf(all, 'certs').filter((x) => x.job_id === id)
  if (has('certs') && certs.length) table('Certificates', ['Item', 'Number', 'Issued', 'Next due'], certs.map((x) => [x.superseded ? `${x.kind} (superseded)` : x.kind, x.number, x.issued_on ? full(x.issued_on) : '', x.next_on ? full(x.next_on) : '']))
  const signed = files.filter((f) => f.kind === 'signature').sort(byNewest)[0]
  if (has('signed') && signed) {
    room(46)
    heading('Customer acceptance')
    try {
      const pic = await photo(signed)
      const w = 78
      d.addImage(pic.data, 'JPEG', M, y, w, (w * pic.h) / pic.w, undefined, 'FAST')
      y += (w * pic.h) / pic.w + 1.5
    } catch {
      // the name and the day still say who
    }
    d.setDrawColor(...INK).setLineWidth(0.3).line(M, y, M + 78, y)
    y += 1.5
    text(`${signed.caption || c?.name || 'The customer'}, ${full(dayOf(signed.created_at))}`, { size: 9.5, rgb: SOFT })
  }

  if (whole) {
    const log = happened(all, id, 400).reverse()
    if (log.length) table('Activity', ['Date', 'Employee', 'What happened'], log.map((h) => [`${full(dayOf(h.at))}, ${timeOf(h.at)}`, all.staff[h.who ?? '']?.name ?? '', h.words[0].toUpperCase() + h.words.slice(1)]), [], [48, 44])
  }

  // ── the foot of every page ──
  const n = d.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    d.setPage(i)
    d.setFont('helvetica', 'normal').setFontSize(8.5)
    ink(SOFT)
    d.text(plain([co.name, co.phone, co.email, co.web].filter(Boolean).join('  ·  ')), M, H - 9)
    d.text(`${i} of ${n}`, W - M, H - 9, { align: 'right' })
  }
  return { blob: d.output('blob'), name: `${j.number.replace(/[^\w-]+/g, '-')} job ${whole ? 'record' : 'report'} ${today()}.pdf` }
}
