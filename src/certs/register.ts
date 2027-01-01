// The register: every certificate with where it stands, when the next
// inspection falls due, and anything about it that wants looking at. No screen
// code: the list for one job, the library for all of them and the CSV use it.

import { inOneLine } from '../model/address'
import { today as localToday } from '../model/ops'
import type { Certificate, CertLine, ID, Project, ProjectMeta } from '../model/types'
import { checkCertificate, checkCounts } from './check'
import { coverSummary, movedOn } from './covers'
import { dueState, runsFrom, type DueState } from './due'
import { followedBy, stillDue } from './follow'
import { dayInFull, judged, tellBy } from './front'
import { FORM, formOf } from './forms'
import { lineFile } from './kinds'
import { newCounts, newOnLists } from './merge'
import { REMEDIAL_DONE } from './names'
import { certNo, duplicateNumbers, isDuplicate } from './numbering'
import { allItems, chkKey, partsOn, str, type FormDef } from './schema'
import { resultWord, statusChip, statusLabel } from './standing'

export { followedBy, statusChip, statusLabel, stillDue }

/** Changed in the project since the certificate was filled from it, or since it was issued. */
export function isStale(p: Project, c: Certificate): boolean {
  if (c.replacedBy) return false
  const form = c.pulled?.got && formOf(c)
  return movedOn(p, c) || (!!form && newOnLists(form, c, p).length + newCounts(form, c, p).length > 0)
}

/** The confirmations of remedial work that go with a report, whichever revision of it they were started from. */
export function remedialsFor(p: Project, report: Certificate): Certificate[] {
  const ids = new Set<string>()
  for (let c: Certificate | undefined = report; c && !ids.has(c.id); c = p.certificates.find((x) => x.id === c?.replaces)) ids.add(c.id)
  return p.certificates.filter((c) => c.formId === 'remedial' && !c.replacedBy && !!c.about && ids.has(c.about))
}

/** An unsatisfactory report that nothing here says has been put right. */
export const unsettled = (p: Project, c: Certificate): boolean =>
  c.formId === 'eicr' && c.status === 'issued' && !c.replacedBy && judged(c)?.cls === 'bad' && !followedBy(p, c) && !remedialsFor(p, c).some((x) => x.status === 'issued' && x.data.remedialResult === REMEDIAL_DONE)

/** The forms for work that may have to be notified. */
export const mayNotify = (formId: string): boolean => formId === 'eic' || formId.startsWith('meiwc')
/** Somebody has still to be told of it: building control, or the network operator. */
export const toNotify = (c: Certificate): boolean => !!tellBy(c) || (mayNotify(c.formId) && c.status === 'issued' && !c.replacedBy && !!c.notice?.needed && !c.notice.sent)

const daysFrom = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)

/**
 * Why a certificate wants looking at. A draft being incomplete is not a
 * reason: that is what a draft is. One marked complete that would not pass
 * the check before issue is.
 */
export function attention(p: Project, c: Certificate, today = localToday(), dup = duplicateNumbers(p.certificates)): string[] {
  const out: string[] = []
  if (c.replacedBy) return out
  // in a client's copy only the dates matter: the rest is for whoever wrote it
  if (!p.shared) {
    if (isDuplicate(c, dup)) out.push(`Number ${c.number} is used twice`)
    if (c.status !== 'issued' && isStale(p, c)) out.push('The build has changed since this was filled in')
    const form = c.status === 'complete' && FORM[c.formId] ? formOf(c) : undefined
    if (form) {
      const n = checkCounts(checkCertificate(form, c, p, today)).errors
      if (n) out.push(`Marked complete, but ${n} thing${n === 1 ? ' has' : 's have'} to be put right before it can be issued`)
    }
    const by = tellBy(c)
    if (by) out.push(`The network operator has not been sent it yet, and the last day for it ${by < today ? 'was' : 'is'} ${dayInFull(by)}`)
    else if (toNotify(c)) {
      const n = c.issued ? daysFrom(c.issued, today) : 0
      out.push(`Notifiable, and not notified yet${n > 0 ? `: issued ${n} day${n === 1 ? '' : 's'} ago` : ''}`)
    }
    if (unsettled(p, c)) out.push('Unsatisfactory, and no remedial work is confirmed yet')
  }
  if (c.status === 'issued') {
    const s = dueState(stillDue(p, c), today, c.firstIssued ?? c.issued)
    if (s === 'overdue') out.push('Next inspection overdue')
    else if (s === 'soon') out.push('Next inspection due soon')
  }
  return out
}

/** Whether every item on the form's inspection schedules has been given an outcome. */
const allInspected = (form: FormDef, c: Certificate) => partsOn(form, c.data).every((s) => s.kind !== 'checklist' || allItems(s, c.data).every((i) => i.head || str(c.data[chkKey(s.id, i.no)])))

/**
 * The outcome in a word: the verdict of a report, or a pass or fail. The
 * person's own choice comes first; the codes speak where none was made. A
 * report still being filled in is not called satisfactory: what is left to
 * inspect may change that.
 */
export function outcomeOf(form: FormDef, c: Certificate): { label: string; cls: string } | undefined {
  const v = judged(c)
  const a = c.file ? undefined : form.assess?.(c.data)
  if (!a || v?.cls === 'bad') return v
  if (a.level !== 'warn' && c.status === 'draft' && !allInspected(form, c)) return undefined
  return v ?? (a.level === 'none' ? undefined : { label: a.label, cls: a.level })
}

export interface RegisterRow {
  p: Project
  c: Certificate
  no: string
  form: FormDef
  covers: string
  outcome?: { label: string; cls: string }
  due?: string
  state: DueState
}

export function registerRow(p: Project, c: Certificate, today = localToday()): RegisterRow | undefined {
  const form = formOf(c)
  if (!form) return undefined
  // a certificate that has been replaced, or followed by a later inspection, no longer sets the date
  const due = stillDue(p, c)
  return { p, c, no: certNo(c) || 'No number', form, covers: coverSummary(p, c), outcome: outcomeOf(form, c), due, state: c.status === 'issued' ? dueState(due, today, c.firstIssued ?? c.issued) : 'none' }
}

/** A certificate as the library lists it: by the line kept of it in the list of jobs, so that no job has to be read. */
export interface Listed {
  m: ProjectMeta
  c: CertLine
  no: string
  form: FormDef
  outcome?: { label: string; cls: string }
  state: DueState
}

export function listed(m: ProjectMeta, lines: readonly CertLine[] = m.certs ?? [], today = localToday()): Listed[] {
  return lines.flatMap((c) => {
    const form = formOf({ formId: c.formId, file: lineFile(c), data: { variant: c.variant } })
    if (!form) return []
    const outcome = resultWord(c)
    return [{ m, c, no: c.no || 'No number', form, state: c.status === 'issued' ? dueState(c.due, today, runsFrom(c)) : 'none', ...(outcome ? { outcome } : {}) }]
  })
}

/** Those going by a number that another certificate has too. An amendment and the one it replaces share theirs on purpose, and what other people issued has nothing to do with the numbers given out here. */
export function numberedTwice(rows: readonly Listed[]): Set<ID> {
  const at = new Map<string, Map<ID, Listed[]>>()
  for (const r of rows) {
    const key = r.c.no.replace(/ Rev [A-Z\d]+$/, '').trim().toUpperCase()
    if (!key || r.c.file || r.c.from || r.m.sharedBy) continue
    const jobs = at.get(key) ?? new Map<ID, Listed[]>()
    jobs.set(r.m.id, [...(jobs.get(r.m.id) ?? []), r])
    at.set(key, jobs)
  }
  const out = new Set<ID>()
  for (const jobs of at.values()) {
    const all = [...jobs.values()]
    if (all.reduce((n, l) => n + Math.max(1, l.filter((r) => !/ Rev [A-Z\d]+$/.test(r.c.no)).length), 0) > 1) for (const r of all.flat()) out.add(r.c.id)
  }
  return out
}

const DUE_WORD: Record<DueState, string> = { none: '', ok: '', soon: 'Due soon', overdue: 'Overdue' }

export function registerCsv(list: readonly RegisterRow[]): string {
  // a value a spreadsheet would run as a formula is kept as text
  const esc = (v: unknown) => {
    const t = String(v ?? '').replace(/\r?\n/g, ', ')
    return `"${(/^[=+\-@\t]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`
  }
  const head = ['Number', 'Type', 'Standard', 'Status', 'Issued', 'First issued', 'Outcome', 'Covers', 'Next due', 'Due', 'Build', 'Job reference', 'Client', 'Site address', 'Issued by', 'Last edited', 'Notifiable', 'Notified', 'Notification reference']
  const rows = list.map(({ p, c, no, form, covers, outcome, due, state }) => [
    no,
    form.title,
    form.standard,
    statusLabel(c),
    c.issued ?? '',
    c.firstIssued ?? c.issued ?? '',
    outcome?.label ?? '',
    covers,
    due ?? '',
    DUE_WORD[state],
    p.name,
    p.ref,
    str(c.data.clientName) || p.client.name,
    inOneLine(str(c.data.siteAddress)) || inOneLine(p.siteAddress, p.sitePostcode),
    c.file?.by ?? '',
    c.updated.slice(0, 10),
    c.notice ? (c.notice.needed ? 'Yes' : 'No') : '',
    c.notice?.sent ?? '',
    c.notice?.ref ?? '',
  ])
  // the mark at the front tells a spreadsheet the file is UTF-8
  return `\uFEFF${[head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')}`
}

/** A calendar entry for each certificate with something next due. The entry keeps its name through every amendment, so adding it again moves it. */
export function dueEvents(list: readonly RegisterRow[]): { uid: string; date: string; title: string; note?: string }[] {
  return list.flatMap(({ p, c, form, due }) => {
    if (!due || c.status !== 'issued') return []
    const address = inOneLine(str(c.data.siteAddress)) || inOneLine(p.siteAddress, p.sitePostcode)
    const client = str(c.data.clientName) || p.client.name
    const phone = str(c.data.clientPhone) || p.client.phone
    let first = c
    for (const seen = new Set<string>(); first.replaces && !seen.has(first.id); ) {
      seen.add(first.id)
      first = p.certificates.find((x) => x.id === first.replaces) ?? first
    }
    const what = c.formId === 'eic' || c.formId === 'eicr' ? 'Electrical inspection due' : `${form.short} due`
    return [{ uid: `due-${first.id}@eproject`, date: due, title: `${what}: ${address.split(', ')[0] || p.name}`, note: [`Going by ${certNo(c) || form.short}${c.issued ? `, issued ${c.issued.split('-').reverse().join('/')}` : ''}.`, address, [client, phone].filter(Boolean).join(', ')].filter(Boolean).join('\n') }]
  })
}
