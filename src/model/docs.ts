// Every document on the builds here, for the lists of them: quotes, invoices, certificates, progress reports and drawings. It is made from what is
// kept with the list of builds, so none has to be opened for it. The Certiphase part says what it has in the same way (certiphase/model/doc.ts),
// and each shows the two as one list. How one of them is made into a PDF, and where it is opened, is in features/docs.ts.

import { lineTitle } from '../certs/kinds'
import { resultWord, statusLabel } from '../certs/standing'
import { certLink, type Doc, invoiceLink, newest } from '../certiphase/model/doc'
import { today as localToday } from './basics'
import { isExample } from './demoid'
import { paperRows, type PaperState, STATE_WORD } from './paperrows'
import type { CertLine, ProjectMeta } from './types'

type Look = NonNullable<Doc['is']>['look']
const PAPER: Record<PaperState, { look?: Look; step?: Doc['step'] }> = {
  draft: { step: 'draft' }, waiting: { look: 'info', step: 'waiting' }, old: { look: 'warn', step: 'waiting' }, accepted: { look: 'good' }, invoiced: {}, declined: { look: 'line' },
  owed: { look: 'warn', step: 'owed' }, late: { look: 'bad', step: 'late' }, paid: { look: 'good' },
}
const pence = (pounds: number): number => Math.round(pounds * 100)
const day = (s: string | undefined): string => s?.slice(0, 10) ?? ''

/** A build of the company's own: not a copy that somebody has shared, nor another company's that is open for a look. */
export const isOwn = (m: ProjectMeta): boolean => !m.sharedBy && !m.from
/** Whether there is anything drawn on it. A line that was made before that was kept goes by there being something on it. */
const isDrawn = (m: ProjectMeta): boolean => !m.only && (!!m.drawn || m.counts.points > 0)

function certIs(c: CertLine): Doc['is'] {
  if (c.old) return { name: statusLabel(c), look: 'line' }
  if (c.status !== 'issued') return { name: 'Not issued', look: 'warn' }
  const came = resultWord(c)
  return came ? { name: came.label.charAt(0) + came.label.slice(1).toLowerCase(), look: came.cls === 'bad' ? 'bad' : 'good' } : { name: statusLabel(c), look: 'info' }
}

function make(index: readonly ProjectMeta[], samples: boolean, now: string): Doc[] {
  const own = index.filter((m) => isOwn(m) && (samples || !isExample(m)))
  const on = (m: ProjectMeta) => ({ from: 'eproject' as const, job_no: m.ref.trim(), build: m.id, says: [m.name, m.siteAddress, m.postcode].filter(Boolean).join(' ') })
  const out: Doc[] = paperRows(own, now).map((r) => {
    const { look, step } = PAPER[r.state]
    const link = r.kind === 'invoice' ? invoiceLink(r.job.id, r.no) : undefined
    return {
      ...on(r.job), key: `p:${r.key}`, id: r.line.id, kind: r.kind, number: r.no, title: r.title, who: r.who, on: day(r.date), pence: pence(r.total), is: { name: STATE_WORD[r.state], look }, mark: r.job.updated,
      ...(r.kind === 'invoice' ? { left: pence(r.left) } : {}), ...(step ? { step } : {}), ...(r.state === 'draft' ? { draft: true as const } : {}), ...(link ? { link } : {}),
    }
  })
  for (const m of own) {
    for (const c of m.certs ?? []) {
      const { what, no } = lineTitle(c)
      out.push({ ...on(m), key: `e:${m.id}:${c.id}`, id: c.id, kind: 'certificate', form: c.formId, number: no, sort: what, title: c.covers?.trim() || m.name || what, who: c.client?.trim() || m.clientName, on: day(c.issued ?? c.updated), is: certIs(c), mark: `${c.updated} ${c.status}`, link: certLink(c.id), ...(c.status === 'issued' ? {} : { draft: true as const }) })
    }
    const all = { ...on(m), number: '', title: m.name || 'Untitled build', who: m.clientName, mark: m.updated }
    if (!m.only && (m.logged || m.progress)) out.push({ ...all, key: `r:${m.id}`, id: m.id, kind: 'report', sort: 'Progress report', on: day(m.logged || m.updated) })
    if (isDrawn(m)) out.push({ ...all, key: `d:${m.id}`, id: m.id, kind: 'drawing', sort: 'Drawings', on: day(m.updated) })
  }
  return out.sort(newest)
}

let had: { index: readonly ProjectMeta[]; samples: boolean; now: string; list: readonly Doc[] }[] = []
/** All of them, the newest first, and the same list for as long as nothing in it changes. `samples`: with what is on the app's own examples, which are only for looking at. */
export function docsHere(index: readonly ProjectMeta[], samples = false, now = localToday()): readonly Doc[] {
  const was = had.find((x) => x.index === index && x.samples === samples && x.now === now)
  if (was) return was.list
  const list = make(index, samples, now)
  had = [...had.filter((x) => x.index === index && x.now === now), { index, samples, now, list }]
  return list
}
/** The builds themselves, each to be kept as a file of its own. */
export const buildsHere = (index: readonly ProjectMeta[]): { id: string; name: string; ref: string; mark: string; on: string }[] => index.filter((m) => isOwn(m) && !m.only && !isExample(m)).map((m) => ({ id: m.id, name: m.name, ref: m.ref, mark: m.updated, on: day(m.created) }))
