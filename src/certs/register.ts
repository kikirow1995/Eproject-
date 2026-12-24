// The register: every certificate with where it stands, when the next
// inspection falls due, and anything about it that wants looking at. No screen
// code: the list for one job, the library for all of them and the CSV use it.

import { today as localToday } from '../model/ops'
import type { Certificate, Project } from '../model/types'
import { checkCertificate, checkCounts } from './check'
import { coveredBy, coverSummary, movedOn } from './covers'
import { dueState, nextDue, type DueState } from './due'
import { FORM, formOf, REMEDIAL_DONE } from './forms'
import { OTHER } from './names'
import { certNo, duplicateNumbers, isDuplicate } from './numbering'
import { chkKey, str, type FormDef } from './schema'

/** Changed in the project since the certificate was filled from it, or since it was issued. */
export const isStale = (p: Project, c: Certificate): boolean => !c.replacedBy && movedOn(p, c)

/** Forms that keep the same date going: a report takes over from the certificate the work was done under, a service visit from the one before. */
const FAMILY: Record<string, string> = { eic: 'circuits', eicr: 'circuits', 'fire-install': 'fire', 'fire-commission': 'fire', 'fire-service': 'fire', 'el-completion': 'emergency', 'el-periodic': 'emergency' }
const plain = (v: unknown) => str(v).toLowerCase().replace(/[^a-z0-9]/g, '')
const family = (c: Certificate) => FAMILY[c.formId] ?? (c.formId === OTHER ? `other:${plain(c.file?.kind)}` : c.formId)

/**
 * The later certificate that did what this one said was next due. It has to be
 * of a kind that does so, for the same address, and for a report cover every
 * circuit this one covers. A monthly test does not stand in for the annual one,
 * nor a call-out for a service.
 */
export function followedBy(p: Project, c: Certificate): Certificate | undefined {
  if (c.status !== 'issued' || c.replacedBy) return undefined
  const mine = coveredBy(p, c)
  return p.certificates
    .filter((n) => {
      if (n.id === c.id || n.status !== 'issued' || n.replacedBy || family(n) !== family(c) || (n.issued ?? '') <= (c.issued ?? '')) return false
      const [a, b] = [plain(c.data.siteAddress), plain(n.data.siteAddress)]
      if (a && b && a !== b) return false
      if (family(c) === 'circuits') {
        if (n.whole) return true
        const theirs = new Set(coveredBy(p, n))
        return mine.length ? mine.every((id) => theirs.has(id)) : n.formId === 'eicr'
      }
      if (/annual/i.test(str(c.data.testType)) && !/annual/i.test(str(n.data.testType))) return false
      return !/call-out/i.test(str(n.data.visitType)) || !!nextDue(n)
    })
    .sort((a, b) => (b.issued ?? '').localeCompare(a.issued ?? ''))[0]
}

/** When a certificate says the next inspection is due, unless a later one has done it. */
export const stillDue = (p: Project, c: Certificate): string | undefined => (c.replacedBy || followedBy(p, c) ? undefined : nextDue(c))

/** The confirmations of remedial work that go with a report, whichever revision of it they were started from. */
export function remedialsFor(p: Project, report: Certificate): Certificate[] {
  const ids = new Set<string>()
  for (let c: Certificate | undefined = report; c && !ids.has(c.id); c = p.certificates.find((x) => x.id === c?.replaces)) ids.add(c.id)
  return p.certificates.filter((c) => c.formId === 'remedial' && !c.replacedBy && !!c.about && ids.has(c.about))
}

/** An unsatisfactory report that nothing here says has been put right. */
export const unsettled = (p: Project, c: Certificate): boolean =>
  c.formId === 'eicr' && c.status === 'issued' && !c.replacedBy && outcomeOf(FORM.eicr, c)?.cls === 'bad' && !followedBy(p, c) && !remedialsFor(p, c).some((x) => x.status === 'issued' && x.data.remedialResult === REMEDIAL_DONE)

/** The forms for work that may have to be notified. */
export const mayNotify = (formId: string): boolean => formId === 'eic' || formId === 'meiwc'
export const toNotify = (c: Certificate): boolean => mayNotify(c.formId) && c.status === 'issued' && !c.replacedBy && !!c.notice?.needed && !c.notice.sent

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
    if (c.status !== 'issued' && isStale(p, c)) out.push('The project has changed since this was filled in')
    if (c.status === 'complete' && FORM[c.formId]) {
      const n = checkCounts(checkCertificate(FORM[c.formId], c, p, today)).errors
      if (n) out.push(`Marked complete, but ${n} thing${n === 1 ? ' has' : 's have'} to be put right before it can be issued`)
    }
    if (toNotify(c)) {
      const n = c.issued ? daysFrom(c.issued, today) : 0
      out.push(`Notifiable, and not notified yet${n > 0 ? `: issued ${n} day${n === 1 ? '' : 's'} ago` : ''}`)
    }
    if (unsettled(p, c)) out.push('Unsatisfactory, and no remedial work is confirmed yet')
  }
  if (c.status === 'issued') {
    const s = dueState(stillDue(p, c), today)
    if (s === 'overdue') out.push('Next inspection overdue')
    else if (s === 'soon') out.push('Next inspection due soon')
  }
  return out
}

/** Whether every item on the form's inspection schedules has been given an outcome. */
const allInspected = (form: FormDef, c: Certificate) => form.sections.every((s) => s.kind !== 'checklist' || s.items.every((i) => i.head || str(c.data[chkKey(s.id, i.no)])))

/**
 * The outcome in a word: the verdict of a report, or a pass or fail. The
 * person's own choice comes first; the codes speak where none was made. A
 * report still being filled in is not called satisfactory: what is left to
 * inspect may change that.
 */
export function outcomeOf(form: FormDef, c: Certificate): { label: string; cls: string } | undefined {
  if (c.file) return c.file.result && (c.file.result === 'bad' ? { label: 'UNSATISFACTORY', cls: 'bad' } : { label: 'SATISFACTORY', cls: 'ok' })
  if (form.id === 'remedial') {
    const v = str(c.data.remedialResult)
    return v ? (v === REMEDIAL_DONE ? { label: 'Put right', cls: 'ok' } : { label: 'Part done', cls: 'warn' }) : undefined
  }
  const a = form.assess?.(c.data)
  const o = str(c.data.overall)
  // recorded codes settle it: C1, C2 or FI on the report is never shown as satisfactory
  if (a?.level === 'bad') return { label: a.label, cls: 'bad' }
  if (a && a.level !== 'warn' && c.status === 'draft' && !/unsat/i.test(o) && !allInspected(form, c)) return undefined
  if (o) return { label: o, cls: /unsat|fail/i.test(o) ? 'bad' : a?.level === 'warn' ? 'warn' : 'ok' }
  if (a && a.level !== 'none') return { label: a.label, cls: a.level === 'ok' ? 'ok' : 'warn' }
  return undefined
}

export const statusChip = (c: Pick<Certificate, 'status' | 'replacedBy' | 'file'>) => (c.replacedBy ? '' : c.file ? 'blue' : c.status === 'issued' ? 'ok' : c.status === 'complete' ? 'blue' : '')
export const statusLabel = (c: Pick<Certificate, 'status' | 'replacedBy' | 'file'>) => (c.replacedBy ? 'Superseded' : c.file ? 'Imported' : c.status === 'issued' ? 'Issued' : c.status === 'complete' ? 'Complete' : 'Draft')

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
  return { p, c, no: certNo(c) || 'No number', form, covers: coverSummary(p, c), outcome: outcomeOf(form, c), due, state: c.status === 'issued' ? dueState(due, today) : 'none' }
}

const DUE_WORD: Record<DueState, string> = { none: '', ok: '', soon: 'Due soon', overdue: 'Overdue' }

export function registerCsv(list: readonly RegisterRow[]): string {
  // a value a spreadsheet would run as a formula is kept as text
  const esc = (v: unknown) => {
    const t = String(v ?? '').replace(/\r?\n/g, ', ')
    return `"${(/^[=+\-@\t]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`
  }
  const head = ['Number', 'Type', 'Standard', 'Status', 'Issued', 'First issued', 'Outcome', 'Covers', 'Next due', 'Due', 'Job', 'Job reference', 'Client', 'Site address', 'Issued by', 'Last edited', 'Notifiable', 'Notified', 'Notification reference']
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
    str(c.data.siteAddress) || [p.siteAddress, p.sitePostcode].filter(Boolean).join(', '),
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
  return list.flatMap(({ p, c, no, form, due }) => {
    if (!due || c.status !== 'issued') return []
    const address = (str(c.data.siteAddress) || [p.siteAddress, p.sitePostcode].filter(Boolean).join('\n')).replace(/\s*\n\s*/g, ', ')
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
