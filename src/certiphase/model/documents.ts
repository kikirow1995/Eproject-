// Every document in this half of the app, for the lists of them: quotes, invoices, certificates, reports, drawings and whatever else has been put on
// a job. What one of them is, and how the two halves are put together, is in doc.ts.

import { bitsOf, isPaper } from './archive'
import { FILE_KIND, shortKind } from './choices'
import { certLink, type Doc, invoiceLink, newest } from './doc'
import { invoicesAt, lateSaid } from './invoice'
import { called, clientOf, inOneLine, placeOf } from './jobs'
import { quoteSaid, quotesOf, quoteSum, quoteTitle } from './quote'
import type { All, Cert, Day, Filed, ID } from './types'
import { dayOf, daysBetween } from './when'

export * from './doc'

/** What is called after somebody's camera or scanner says nothing. */
const ownName = (f: Filed): string => f.caption.trim() || f.name.replace(/\.\w{2,5}$/, '').trim() || FILE_KIND[f.kind]

/** All that is here, the newest first. `days`: how long an invoice has to be paid in, where it does not say. */
export function docsOf(all: All, days: number, on: Day): Doc[] {
  const out: Doc[] = []
  const bits = bitsOf(all)
  const where = (id: ID | null | undefined) => {
    const j = id ? all.jobs[id] : undefined
    const c = j && clientOf(j, all.clients)
    return { j, c, job_no: j?.number ?? '', who: c?.name ?? '', place: j ? inOneLine(placeOf(j, c)) : '', ...(j ? { job: j.id } : {}), ...(j?.eproject ? { build: j.eproject } : {}) }
  }
  for (const q of quotesOf(all)) {
    const { j } = where(q.job_id)
    const c = all.clients[q.client_id ?? '']
    out.push({
      key: `q:${q.id}`, id: q.id, kind: 'quote', from: 'certiphase', number: q.number, job_no: j?.number || q.job_no, title: quoteTitle(q), who: c?.name ?? '', on: q.made_on, pence: quoteSum(q).total, is: quoteSaid(q, on), ...(q.state === 'draft' ? { step: 'draft' as const } : q.state === 'sent' ? { step: 'waiting' as const } : {}),
      says: [q.about, q.address || c?.address, q.postcode || c?.postcode].filter(Boolean).join(' '), mark: q.updated_at, ...(q.state === 'draft' ? { draft: true as const } : {}), ...(j ? { job: j.id } : {}), ...(j?.eproject ? { build: j.eproject } : {}),
    })
  }
  for (const j of Object.values(all.jobs)) {
    const m = all.money[j.id]
    if (!m?.invoiced_on && !bits.charges.has(j.id)) continue
    const { c, job_no, who, place, ...at } = where(j.id)
    for (const x of invoicesAt(all, j.id, days)) {
      const late = daysBetween(x.due, on)
      const link = invoiceLink(j.eproject, x.number)
      // the numbers of several there that were written down here together
      const several = m?.papers.length ? x.number.split(',').map((n) => n.trim()).filter(Boolean) : []
      out.push({
        key: `i:${x.charge ?? j.id}`, id: x.charge ?? j.id, kind: 'invoice', from: 'certiphase', number: x.number || j.number, job_no, title: called(j, c), who, on: x.on, pence: x.total, left: x.left, ...(x.settled ? {} : { step: late > 0 ? 'late' as const : 'owed' as const }),
        is: x.settled ? { name: 'Paid', look: 'good' } : x.paid > 0 ? { name: 'Part paid', look: late > 0 ? 'bad' : 'warn' } : { name: lateSaid(late), look: late > 0 ? 'bad' : 'info' },
        says: [place, m?.po_number].filter(Boolean).join(' '), mark: `${(x.charge ? all.charges[x.charge]?.updated_at : undefined) ?? m?.updated_at ?? ''} ${x.paid}`, ...at, ...(link ? { link } : {}), ...(several.length > 1 ? { links: several.flatMap((n) => invoiceLink(j.eproject, n) ?? []) } : {}), ...(m?.papers.length ? { copied: true as const } : {}),
      })
    }
  }
  for (const x of Object.values(all.certs)) {
    if (!x.file_id) continue
    const { job_no, who, place, ...at } = where(x.job_id)
    const own = all.clients[x.client_id ?? '']
    const link = certLink(x.eproject)
    out.push({
      key: `c:${x.id}`, id: x.id, kind: 'certificate', from: 'certiphase', number: x.number, job_no, sort: shortKind(x.kind) || 'Certificate', title: x.kind || 'Certificate', who: who || own?.name || '', on: x.issued_on ?? dayOf(x.created_at), is: certSaid(x),
      says: [place || (own && inOneLine(own)), at.j?.title].filter(Boolean).join(' '), mark: `${x.updated_at} ${x.file_id}`, ...(at.job ? { job: at.job } : {}), ...(at.build ? { build: at.build } : {}), ...(link ? { link, copied: true as const } : {}),
    })
  }
  for (const f of Object.values(all.files)) {
    if (!f.job_id || !isPaper(f)) continue
    const { j, c, job_no, who, place, ...at } = where(f.job_id)
    if (!j) continue
    const report = f.kind === 'report'
    out.push({
      key: `f:${f.id}`, id: f.id, kind: report ? 'report' : f.kind === 'drawing' ? 'drawing' : 'other', from: 'certiphase', number: '', job_no, sort: report ? 'Job report' : FILE_KIND[f.kind], title: report ? called(j, c) : ownName(f), who, on: dayOf(f.created_at),
      says: [j.title, place, f.name].filter(Boolean).join(' '), mark: f.updated_at, file: f.name.replace(/\.\w{2,5}$/, ''), ...at,
    })
  }
  return out.sort(newest)
}
const certSaid = (x: Cert): Doc['is'] => (x.superseded ? { name: 'Superseded', look: 'line' } : x.outcome === 'unsatisfactory' ? { name: 'Unsatisfactory', look: 'bad' } : x.outcome === 'satisfactory' ? { name: 'Satisfactory', look: 'good' } : undefined)
