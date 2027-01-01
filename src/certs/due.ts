// When the installation should next be inspected, going by what each
// certificate recommends. No screen code: the list, the register and the
// tests use it.

import type { Certificate, CertLine } from '../model/types'
import { LAID } from './names'

export const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

/** "10 years", "6 months", "5 yrs", "18 mths" → months. Nothing where no interval can be read. */
export function intervalMonths(text: string): number | undefined {
  const m = /(\d+(?:\.\d+)?)\s*(years?|yrs?|y\b|months?|mths?|m\b)/i.exec(text)
  if (!m) return undefined
  const n = Number(m[1])
  if (!(n > 0)) return undefined
  return Math.round(/^y/i.test(m[2]) ? n * 12 : n)
}

/** A date so many months on. The 31st of a month with fewer days becomes its last day. */
export function addMonths(iso: string, months: number): string {
  const y = Number(iso.slice(0, 4))
  const mo = Number(iso.slice(5, 7)) - 1 + months
  const d = Number(iso.slice(8, 10))
  const yy = y + Math.floor(mo / 12)
  const mm = ((mo % 12) + 12) % 12
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate()
  return `${String(yy).padStart(4, '0')}-${String(mm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}

/** The date an interval runs from: the day the certificate first went out, or failing that the day it was signed. */
export function dueFrom(c: Certificate): string | undefined {
  if (isDate(c.firstIssued)) return c.firstIssued
  if (isDate(c.issued)) return c.issued
  const signed = Object.entries(c.data)
    .filter(([k, v]) => k.startsWith('sig:') && k.endsWith(':date') && isDate(v))
    .map(([, v]) => v as string)
    .sort()
  return signed[signed.length - 1]
}

/** Which layout it is printed on: one that was issued stays on the one it went out on, and one from before there was a second says nothing of it. */
export const laidOn = (c: Partial<Pick<Certificate, 'laid' | 'from' | 'status'>>): number => c.laid ?? (c.from ? 2 : c.status === 'issued' ? 1 : LAID)
/** The last day that somebody signed for the work or the inspection. Whoever only received it may have signed long after. */
const signedLast = (d: Certificate['data']): string | undefined => Object.entries(d).flatMap(([k, v]) => (/^sig:(?!customer:).*:date$/.test(k) && isDate(v) ? [v] : [])).sort().at(-1)

/** What the certificate says of everything on it at once, yyyy-mm-dd: the date that whatever has none of its own goes by. */
export function nextOfAll(c: Certificate): string | undefined {
  const d = c.data
  if (c.file) return isDate(c.file.due) ? c.file.due : undefined
  if (c.formId === 'eicr' || c.formId === 'visual') {
    if (isDate(d.nextInspectionDate)) return d.nextInspectionDate
    // one that says "5 years", and not a day: from the day it was inspected
    const months = intervalMonths(String(d.nextInspectionDate ?? ''))
    const from = [d.inspDateTo, d.inspDateFrom, c.issued].find(isDate)
    return months && from ? addMonths(from, months) : undefined
  }
  if (c.formId === 'eic') {
    const months = intervalMonths(String(d.nextInspection ?? ''))
    const [out, seen] = [dueFrom(c), d['sig:inspection:date']]
    // it says "not more than" so long: from the day it was inspected, as on a report, where it only went out later. One that went out before that was so says what it said then
    const now = laidOn(c) >= 3
    const from = now && out && isDate(seen) && seen < out ? seen : out
    return months && from ? addMonths(from, months) : undefined
  }
  if (isDate(d.nextVisit)) return d.nextVisit
  // or how long until then: from the day of the visit, where there was one
  const months = intervalMonths(String(d.nextInterval ?? ''))
  // or, as above, from the day it was signed for
  const [out, seen] = [dueFrom(c), laidOn(c) >= 3 ? signedLast(d) : undefined]
  const from = isDate(d.visitDate) ? d.visitDate : seen && out && seen < out ? seen : out
  return months && from ? addMonths(from, months) : undefined
}

/** The next inspection, test or visit the certificate recommends, yyyy-mm-dd. An item on a PAT certificate can have a date of its own, and somebody has to go again for the first of them, whatever is said of the rest. */
export function nextDue(c: Certificate): string | undefined {
  const all = nextOfAll(c)
  return c.formId === 'pat' && !c.file ? [all, ...ownDays(c.data)].filter(isDate).sort()[0] : all
}
/** The dates that items have of their own: none of one that failed, as it is not used until it has passed, nor one that is before its test. */
function ownDays(d: Certificate['data']): unknown[] {
  const list = d['tbl:items']
  return Array.isArray(list) ? list.flatMap((r: Record<string, unknown>) => (r.result !== 'Fail' && isDate(r.next) && r.next > String(r.date || d.visitDate || '') ? [r.next] : [])) : []
}

/** Everybody that it has been sent to, and when, the last of them first. A list of certificates says so, and there is one on the first page of the app. */
export const hadBy = (c: Pick<Certificate, 'sent'>): { at: string; to?: string }[] => (c.sent ? [c.sent, ...(c.sent.before ?? [])] : [])

/**
 * The day that the time to the next one runs from, of one in a list: the day it first went out, as amending it does nothing anew.
 * An amendment that says no such day may have been listed before that was kept, so of that one it is not known. A monthly test goes
 * by the day it has all the same: it would be due again from the day it was done.
 */
export const runsFrom = (c: Pick<CertLine, 'formId' | 'no' | 'issued' | 'first'>): string | undefined => c.first ?? (/ Rev [A-Z\d]+$/.test(c.no) && c.formId !== 'el-monthly' ? undefined : c.issued)

export type DueState = 'none' | 'ok' | 'soon' | 'overdue'

const daysFrom = (a: string, b: string) => (Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86400000
/**
 * Overdue, due before long, or neither. Before long is within about two months, or the last quarter of the time there is from one
 * to the next where that is less: a test that is done every month is not due from the day that it was done. `since`: the day of the last one.
 */
export function dueState(due: string | undefined, today: string, since?: string): DueState {
  if (!due) return 'none'
  if (due < today) return 'overdue'
  const near = since && since.slice(0, 10) < due ? Math.max(7, daysFrom(since, due) / 4) : Infinity
  return due <= addMonths(today, 2) && daysFrom(today, due) <= near ? 'soon' : 'ok'
}
