// A job written up as a PDF, with the company's name and logo on it: to send to the customer, or to keep.

import type { jsPDF } from 'jspdf'
import { total } from '../model/hours'
import { byNewest, called, howMany, placeOf, STATUS } from '../model/jobs'
import type { Filed, ID } from '../model/types'
import { dayOf, full, span, today } from '../model/when'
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

export async function jobReport(id: ID, parts: Part[]): Promise<{ blob: Blob; name: string }> {
  const { all } = useCp.getState()
  const j = all.jobs[id]
  const c = all.clients[j.client_id ?? '']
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
  text('Job report', { size: 11, bold: true, rgb: SOFT, w: 110, gap: 1.5 })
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
    ['Client', [c?.name, c?.contact].filter(Boolean).join('\n')],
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

  if (has('about') && j.about) {
    heading('Description of work')
    text(j.about)
  }
  const tasks = listOf(all, 'tasks').filter((t) => t.job_id === id && t.done_at).sort((a, b) => a.sort - b.sort)
  if (has('done') && tasks.length) {
    heading('Work completed')
    for (const t of tasks) {
      room(6)
      d.setDrawColor(...INK).setLineWidth(0.7).lines([[1.1, 1.3], [2.1, -2.9]], M + 0.6, y + 2.6)
      text(t.text, { x: M + 6, w: W - 2 * M - 6, gap: 1.2 })
    }
  }
  const notes = listOf(all, 'notes').filter((n) => n.job_id === id && !n.hidden).sort((a, b) => -byNewest(a, b))
  if (has('notes') && notes.length) {
    heading('Notes')
    for (const n of notes) {
      text(`${all.staff[n.by_id ?? '']?.name ?? co.name}, ${full(dayOf(n.created_at))}`, { size: 9, rgb: SOFT, gap: 0.4 })
      text(n.text, { gap: 3 })
    }
  }
  const files = listOf(all, 'files').filter((f) => f.job_id === id && !f.hidden && f.type.startsWith('image/'))
  if (has('photos')) {
    interface Shot { f: Filed; pic: Awaited<ReturnType<typeof photo>> }
    const got = async (kind: Filed['kind']): Promise<Shot[]> => {
      const some = files.filter((f) => f.kind === kind).sort((a, b) => -byNewest(a, b)).slice(0, 12)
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
  }
  const table = (name: string, head: string[], body: (string | number)[][], right: number[] = []) => {
    heading(name)
    autoTable(d, {
      startY: y,
      margin: { left: M, right: M, bottom: 20 },
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 10, textColor: INK, cellPadding: { top: 1.7, right: 3, bottom: 1.7, left: 0 }, lineColor: [219, 221, 211], lineWidth: { bottom: 0.2 } },
      headStyles: { textColor: SOFT, fontStyle: 'normal', fontSize: 9 },
      columnStyles: Object.fromEntries(right.map((i) => [i, { halign: 'right' as const }])),
      didParseCell: (h) => {
        if (h.section === 'head' && right.includes(h.column.index)) h.cell.styles.halign = 'right'
      },
      head: [head],
      body: body.map((r) => r.map((x) => plain(String(x)))),
    })
    y = after() + 2
  }
  const parts_ = listOf(all, 'materials').filter((m) => m.job_id === id && (m.state === 'used' || m.state === 'got'))
  if (has('materials') && parts_.length) table('Materials used', ['Item', 'Code', 'Quantity'], parts_.map((m) => [m.name, m.code, howMany(m)]), [2])
  const times = listOf(all, 'times').filter((t) => t.job_id === id && t.ends).sort((a, b) => (a.starts < b.starts ? -1 : 1))
  if (has('time') && times.length) table('Labour', ['Date', 'Employee', 'Hours'], [...times.map((t) => [full(dayOf(t.starts)), all.staff[t.staff_id]?.name ?? '', span(total([t]))]), ['Total', '', span(total(times))]], [2])
  const certs = listOf(all, 'certs').filter((x) => x.job_id === id)
  if (has('certs') && certs.length) table('Certificates', ['Item', 'Number', 'Issued', 'Next due'], certs.map((x) => [x.kind, x.number, x.issued_on ? full(x.issued_on) : '', x.next_on ? full(x.next_on) : '']))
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

  // ── the foot of every page ──
  const n = d.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    d.setPage(i)
    d.setFont('helvetica', 'normal').setFontSize(8.5)
    ink(SOFT)
    d.text(plain([co.name, co.phone, co.email, co.web].filter(Boolean).join('  ·  ')), M, H - 9)
    d.text(`${i} of ${n}`, W - M, H - 9, { align: 'right' })
  }
  return { blob: d.output('blob'), name: `${j.number.replace(/[^\w-]+/g, '-')} job report ${today()}.pdf` }
}
