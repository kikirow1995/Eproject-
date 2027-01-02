// Any document, from either half of the app, as the file that would be sent: one that was made here is made again from what it says now,
// one that was filed here is as it was filed, and one from EProject is made there.

import { invoicesAt } from '../model/invoice'
import type { Doc } from '../model/documents'
import { docCalled } from './calledHere'
import { blobOf } from './files'
import { payNow } from './doing'
import { withEnd } from './named'
import { theHost, useCp } from './store'

const GONE = 'This document has been deleted.'
const ending = (type: string, path: string) => (type === 'application/pdf' ? 'pdf' : (/\.([a-z0-9]{2,5})$/i.exec(path)?.[1].toLowerCase() ?? 'bin'))

/** Called what it is saved as. */
export async function fileOf(d: Doc): Promise<{ blob: Blob; name: string }> {
  const made = await make(d)
  return { ...made, name: withEnd(docCalled(d), made.name) }
}
async function make(d: Doc): Promise<{ blob: Blob; name: string }> {
  if (d.from === 'eproject') {
    const there = theHost().eproject?.docPdf
    if (!there) throw new Error('This document was made in EProject, and can be opened there.')
    return there(d)
  }
  const { all } = useCp.getState()
  if (d.kind === 'quote') {
    const q = all.quotes[d.id]
    if (!q) throw new Error(GONE)
    return (await import('./quote')).quotePdf(q, all.clients[q.client_id ?? ''], payNow())
  }
  if (d.kind === 'invoice') {
    const pay = payNow()
    const x = d.job && all.jobs[d.job] ? invoicesAt(all, d.job, pay.days).find((i) => (i.charge ?? i.job) === d.id) : undefined
    if (!x) throw new Error(GONE)
    return (await import('./invoice')).invoicePdf(x, pay)
  }
  const f = all.files[(d.kind === 'certificate' ? all.certs[d.id]?.file_id : d.id) ?? '']
  if (!f) throw new Error(GONE)
  const blob = await blobOf(f.path, false)
  const end = ending(f.type, f.path)
  return { blob: blob.type ? blob : new Blob([blob], { type: f.type }), name: `${(f.name.replace(/\.\w{2,5}$/, '') || d.title).trim()}.${end}` }
}
