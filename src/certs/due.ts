// When the installation should next be inspected, going by what each
// certificate recommends. No screen code: the list, the register and the
// tests use it.

import type { Certificate } from '../model/types'

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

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

/** The next inspection, test or visit the certificate recommends, yyyy-mm-dd. */
export function nextDue(c: Certificate): string | undefined {
  const d = c.data
  if (c.file) return isDate(c.file.due) ? c.file.due : undefined
  if (c.formId === 'eicr') {
    if (isDate(d.nextInspectionDate)) return d.nextInspectionDate
    // one that says "5 years", and not a day: from the day it was inspected
    const months = intervalMonths(String(d.nextInspectionDate ?? ''))
    const from = [d.inspDateTo, d.inspDateFrom, c.issued].find(isDate)
    return months && from ? addMonths(from, months) : undefined
  }
  if (c.formId === 'eic') {
    const months = intervalMonths(String(d.nextInspection ?? ''))
    const from = dueFrom(c)
    return months && from ? addMonths(from, months) : undefined
  }
  return isDate(d.nextVisit) ? d.nextVisit : undefined
}

export type DueState = 'none' | 'ok' | 'soon' | 'overdue'

/** Overdue, due within about two months, or neither. */
export function dueState(due: string | undefined, today: string): DueState {
  if (!due) return 'none'
  if (due < today) return 'overdue'
  return due <= addMonths(today, 2) ? 'soon' : 'ok'
}
