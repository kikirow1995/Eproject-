// A job written up as a PDF, with the company's name and logo on it: to send to the customer, or to keep.

import { bitsOf } from '../model/archive'
import { costOf, invoicesOf, standingOf } from '../model/charge'
import { COST_KIND, MATERIAL_STATE, PAY_WAY } from '../model/choices'
import { total } from '../model/hours'
import { byNewest, called, clientOf, howMany, placeOf, STATUS } from '../model/jobs'
import { owed, pounds, received } from '../model/money'
import { worksOf } from '../model/scenes'
import type { Filed, ID } from '../model/types'
import { dayOf, full, lastOn, span, timeOf, today } from '../model/when'
import { happened } from '../model/whereabouts'
import { calledHere } from './calledHere'
import { INK, M, paper, photo, plain, scenePhoto, SOFT, W } from './paper'
import { choicesNow, listOf, useCp } from './store'

/** What can be put in it, or left out. */
export type Part = 'about' | 'scenes' | 'done' | 'notes' | 'photos' | 'materials' | 'time' | 'certs' | 'signed'

/** All of it, with the money and what is private, to be kept and not sent. */
export const jobRecord = (id: ID) => jobReport(id, ['about', 'scenes', 'done', 'notes', 'photos', 'materials', 'time', 'certs', 'signed'], true)

export async function jobReport(id: ID, parts: Part[], whole = false): Promise<{ blob: Blob; name: string }> {
  const { all } = useCp.getState()
  const j = all.jobs[id]
  const c = clientOf(j, all.clients)
  const bits = bitsOf(all)
  const p = placeOf(j, c)
  const co = choicesNow().company
  const has = (x: Part) => parts.includes(x)
  const on = await paper(`${j.number} ${j.title}`)
  const { d, ink, room, text, heading, table } = on
  await on.top(whole ? 'Complete job record' : 'Job report', called(j, c), j.number)

  // ── who, where and when ──
  const done = j.finished_at ? full(dayOf(j.finished_at)) : ''
  const facts: [string, string][] = [
    ['Client', [c?.name, c?.contact, ...(whole ? [c?.phone, c?.phone2, c?.email] : [])].filter(Boolean).join('\n')],
    ['Site', [j.site, p.address, p.postcode].filter(Boolean).join('\n')],
    [done ? 'Completed' : 'Status', done || STATUS[j.status].name],
    ['Carried out by', j.staff.map((s) => all.staff[s]?.name).filter(Boolean).join('\n')],
  ].filter((x): x is [string, string] => !!x[1])
  on.facts(facts)

  if (whole) text([[j.kind, `Created ${full(dayOf(j.created_at))}`].filter(Boolean).join('. '), j.closed_at && `archived ${full(dayOf(j.closed_at))}`, j.status === 'cancelled' && 'cancelled', `this copy made ${full(today())}`].filter(Boolean).join(', '), { size: 9, rgb: SOFT, gap: 0 })
  if (has('about') && (j.about || (whole && j.access))) {
    heading('Description of work')
    if (j.about) text(j.about)
    if (whole && j.access) text(`Access: ${j.access}`)
  }
  const works = has('scenes') ? worksOf(listOf(all, 'scenes'), id) : []
  for (const w of works) {
    const name = works.length > 1 || w.called !== j.title ? w.called : 'Scene by scene'
    // the picture on the left, and beside it what was to be done there. So many of them, as with the photos, and the words of them all
    const pics = await Promise.all(w.scenes.map((s, i) => (s.pic && i < 24 ? scenePhoto({ path: s.pic, w: s.w, h: s.h, marks: s.marks }, s.view).catch(() => undefined) : undefined)))
    w.scenes.forEach((s, i) => {
      const pic = pics[i]
      const wide = 74
      const k = pic && Math.min(wide / pic.w, 62 / pic.h)
      const tall = pic && k ? pic.h * k : 0
      room(Math.max(24, tall + 4) + (i ? 0 : 14))
      if (!i) heading(name)
      const [top, page] = [on.y, d.getNumberOfPages()]
      if (pic && k) d.addImage(pic.data, 'JPEG', M, top, pic.w * k, tall, undefined, 'FAST')
      const at = pic ? { x: M + wide + 6, w: W - 2 * M - wide - 6 } : { x: M, w: W - 2 * M }
      on.y = top + 1
      text([`Scene ${i + 1}`, s.name].filter(Boolean).join('. '), { ...at, bold: true, gap: 1 })
      if (s.words) text(s.words, { ...at, gap: 1 })
      if (s.done_at || w.closed) text(s.done_at ? `Completed ${full(dayOf(s.done_at))}` : 'Completed', { ...at, size: 9, rgb: SOFT, gap: 1 })
      // more words than picture can have gone on to another page, and then the picture is above them on the one before
      if (d.getNumberOfPages() === page) on.y = Math.max(on.y, top + tall)
      on.y += 5
    })
  }
  const tasks = listOf(all, 'tasks').filter((t) => t.job_id === id && (whole || t.done_at)).sort((a, b) => a.sort - b.sort)
  if (has('done') && tasks.length) {
    heading(whole ? 'Checklist' : 'Work completed')
    for (const t of tasks) {
      room(6)
      if (t.done_at) d.setDrawColor(...INK).setLineWidth(0.7).lines([[1.1, 1.3], [2.1, -2.9]], M + 0.6, on.y + 2.6)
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
          d.addImage(s.pic.data, 'JPEG', x, on.y, s.pic.w * by, s.pic.h * by, undefined, 'FAST')
          if (!under(s, k)) return
          ink(SOFT)
          d.setFont('helvetica', 'normal').setFontSize(9)
          d.text((d.splitTextToSize(plain(under(s, k)), w) as string[])[0], x, on.y + tall + 4.4)
        })
        on.y += tall + words + 5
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
  const parts_ = listOf(all, 'materials').filter((m) => m.job_id === id && (m.state === 'used' || m.state === 'got'))
  if (whole) {
    const m = all.money[id]
    const paid = [...(bits.payments.get(id) ?? [])].sort((a, b) => (a.on_day < b.on_day ? -1 : 1))
    const due = owed(m)
    const is = standingOf(all, id)
    const sent = invoicesOf(bits.charges.get(id) ?? [], paid)
    const lines: [string, string][] = m
      ? ([
          ...(is ? [['Charged', `Hourly rate plus materials`], ['Hourly rate, before VAT', pounds(is.terms.rate)], ['Mark-up on materials', `${is.terms.markup}%`], ['Labour', `${span(is.mins / 60)}, ${pounds(is.sofar.labour)}`], ['Materials, with mark-up', pounds(is.sofar.materials)], ['Not yet invoiced', is.due.total > 0 && pounds(is.due.total)]] : [['Agreed price, before VAT', m.quote_pence !== null && pounds(m.quote_pence)]]),
           ['Customer PO number', m.po_number], ['Invoice number', m.invoice_number], ['Invoice date', m.invoiced_on && full(m.invoiced_on)],
          ['Invoice amount, before VAT', m.invoice_pence !== null && pounds(m.invoice_pence)], ['VAT', m.vat_pence !== null && pounds(m.vat_pence)], ['Invoice total', m.vat_pence !== null && pounds(due)],
          ['Paid in full', m.paid_on && full(m.paid_on)], ['Outstanding', !m.paid_on && m.invoiced_on && pounds(Math.max(0, due - received(paid)))], ['Notes', m.notes],
        ] as [string, string | false | null][]).filter((x): x is [string, string] => !!x[1])
      : []
    if (lines.length) table('Price and invoice', ['', ''], lines, [], [70])
    if (sent.length) table('Invoices', ['Number', 'Date', 'Labour', 'Materials', 'Other', 'VAT', 'Total'], sent.map(({ charge: c, total }) => [c.number, full(c.on_day), pounds(c.labour_pence), pounds(c.material_pence), c.other_pence ? [pounds(c.other_pence), c.other_for].filter(Boolean).join(', ') : '', pounds(c.vat_pence), pounds(total)]), [2, 3, 5, 6])
    if (paid.length) table('Payments received', ['Date', 'Method', 'Note', 'Amount'], [...paid.map((p) => [full(p.on_day), PAY_WAY[p.how], p.note || (p.pence < 0 ? 'Refund' : ''), pounds(p.pence)]), ['Total', '', '', pounds(received(paid))]], [3])
    const stuff = bits.materials.get(id) ?? []
    if (stuff.length) table('Materials', ['Item', 'Code', 'Status', 'Quantity', 'Cost'], stuff.map((x) => [x.name, x.code, MATERIAL_STATE[x.state], howMany(x), x.pence === null ? '' : pounds(costOf(x))]), [3, 4])
    const bills = bits.bills.get(id) ?? []
    if (bills.length) table('Supplier invoices', ['Supplier', 'Number', 'Date', 'Before VAT', 'Total'], bills.map((b) => [b.record_only ? `${b.supplier} (record only)`.trim() : b.supplier, b.number, b.dated ? full(b.dated) : '', pounds(Number(b.net_pence)), pounds(Number(b.net_pence) + Number(b.vat_pence))]), [3, 4])
    const costs = bits.costs.get(id) ?? []
    if (costs.length) table('Expenses', ['Date', 'Employee', 'Item', 'Amount'], costs.map((x) => [full(x.on_day), all.staff[x.staff_id]?.name ?? '', `${[COST_KIND[x.kind], x.note].filter(Boolean).join(': ')}${x.kind === 'materials' && x.record_only ? ' (record only)' : ''}`, pounds(x.pence)]), [3])
    const visits = [...(bits.visits.get(id) ?? [])].sort((a, b) => (a.starts < b.starts ? -1 : 1))
    if (visits.length) table('Visits', ['Date', 'Time', 'Employees', 'Notes'], visits.map((v) => [[...new Set([dayOf(v.starts), lastOn(v.starts, v.ends)])].map(full).join(' to '), v.all_day ? 'All day' : `${timeOf(v.starts)} to ${timeOf(v.ends)}`, v.staff.map((s) => all.staff[s]?.name).filter(Boolean).join(', '), v.notes]))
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
        await on.signed(signed, `${signed.caption || c?.name || 'The customer'}, ${full(dayOf(signed.created_at))}`)
  }

  if (whole) {
    const log = happened(all, id, 400).reverse()
    if (log.length) table('Activity', ['Date', 'Employee', 'What happened'], log.map((h) => [`${full(dayOf(h.at))}, ${timeOf(h.at)}`, all.staff[h.who ?? '']?.name ?? '', h.words[0].toUpperCase() + h.words.slice(1)]), [], [48, 44])
  }

  return { blob: on.finish(), name: whole ? `${j.number.replace(/[^\w-]+/g, '-')} job record ${today()}.pdf` : `${calledHere({ ids: [`new:${id}`], sort: 'report', job_no: j.number, on: '' }, false)}.pdf` }
}
