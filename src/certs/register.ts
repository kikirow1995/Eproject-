// The register: every certificate with where it stands, when the next
// inspection falls due, and anything about it that wants looking at. No screen
// code: the list for one job, the library for all of them and the CSV use it.

import { today as localToday } from '../model/ops'
import type { Certificate, Project } from '../model/types'
import { checkCertificate, checkCounts } from './check'
import { coverSummary, readingsMark, takesCircuits } from './covers'
import { dueState, nextDue, type DueState } from './due'
import { FORM } from './forms'
import { certNo, duplicateNumbers, isDuplicate } from './numbering'
import { chkKey, str, type FormDef } from './schema'

/** Changed in the project since the certificate was filled from it, or since it was issued. */
export const isStale = (p: Project, c: Certificate): boolean => !c.replacedBy && !!c.pulled && takesCircuits(c.formId) && c.pulled.mark !== readingsMark(p, c.covers)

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
    if (c.status !== 'issued' && isStale(p, c)) out.push('The project has newer circuits or readings')
    if (c.status === 'complete' && FORM[c.formId]) {
      const n = checkCounts(checkCertificate(FORM[c.formId], c, p, today)).errors
      if (n) out.push(`Marked complete, but ${n} thing${n === 1 ? ' has' : 's have'} to be put right before it can be issued`)
    }
  }
  if (c.status === 'issued') {
    const s = dueState(nextDue(c), today)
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
  const a = form.assess?.(c.data)
  const o = str(c.data.overall)
  // recorded codes settle it: C1, C2 or FI on the report is never shown as satisfactory
  if (a?.level === 'bad') return { label: a.label, cls: 'bad' }
  if (a && a.level !== 'warn' && c.status === 'draft' && !/unsat/i.test(o) && !allInspected(form, c)) return undefined
  if (o) return { label: o, cls: /unsat|fail/i.test(o) ? 'bad' : a?.level === 'warn' ? 'warn' : 'ok' }
  if (a && a.level !== 'none') return { label: a.label, cls: a.level === 'ok' ? 'ok' : 'warn' }
  return undefined
}

export const statusChip = (c: Pick<Certificate, 'status' | 'replacedBy'>) => (c.replacedBy ? '' : c.status === 'issued' ? 'ok' : c.status === 'complete' ? 'blue' : '')
export const statusLabel = (c: Pick<Certificate, 'status' | 'replacedBy'>) => (c.replacedBy ? 'Superseded' : c.status === 'issued' ? 'Issued' : c.status === 'complete' ? 'Complete' : 'Draft')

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
  const form = FORM[c.formId]
  if (!form) return undefined
  // a certificate that has been replaced no longer sets the date
  const due = c.replacedBy ? undefined : nextDue(c)
  return { p, c, no: certNo(c), form, covers: coverSummary(p, c), outcome: outcomeOf(form, c), due, state: c.status === 'issued' ? dueState(due, today) : 'none' }
}

const DUE_WORD: Record<DueState, string> = { none: '', ok: '', soon: 'Due soon', overdue: 'Overdue' }

export function registerCsv(list: readonly RegisterRow[]): string {
  // a value a spreadsheet would run as a formula is kept as text
  const esc = (v: unknown) => {
    const t = String(v ?? '').replace(/\r?\n/g, ', ')
    return `"${(/^[=+\-@\t]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`
  }
  const head = ['Number', 'Type', 'Standard', 'Status', 'Issued', 'First issued', 'Outcome', 'Covers', 'Next due', 'Due', 'Job', 'Job reference', 'Client', 'Site address', 'Last edited']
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
    c.updated.slice(0, 10),
  ])
  // the mark at the front tells a spreadsheet the file is UTF-8
  return `\uFEFF${[head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')}`
}
