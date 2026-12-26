// Money, always kept in whole pence.

import type { Day, Money, Payment } from './types'

/** £1,240 or £12.50: pence only when there are some. */
export const pounds = (pence: number | null | undefined): string => {
  const p = Math.round(Number(pence) || 0)
  const n = Math.abs(p) / 100
  return `${p < 0 ? '−' : ''}£${p % 100 ? n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n.toLocaleString('en-GB', { maximumFractionDigits: 0 })}`
}
/** £12,400 as £12.4k, for a small space. */
export const poundsShort = (pence: number): string => {
  const n = pence / 100
  return Math.abs(n) < 10000 ? `£${Math.round(n).toLocaleString('en-GB')}` : `£${(n / 1000).toFixed(n < 100000 ? 1 : 0).replace(/\.0$/, '')}k`
}
/** What somebody has typed, as pence. Undefined: it is not an amount. */
export function penceOf(typed: string): number | null | undefined {
  const s = typed.replace(/[£,\s]/g, '')
  if (!s) return null
  return /^-?\d+(\.\d{0,2})?$|^-?\.\d{1,2}$/.test(s) ? Math.round(Number(s) * 100) : undefined
}
/** All that a job's invoice comes to, with the VAT. */
export const owed = (m: Pick<Money, 'invoice_pence' | 'vat_pence'> | undefined): number => Number(m?.invoice_pence ?? 0) + Number(m?.vat_pence ?? 0)
export const received = (payments: Pick<Payment, 'pence'>[]): number => payments.reduce((n, p) => n + Number(p.pence), 0)
/** The day on which what had come in first came to all that was owed, if it does now. The database works it out the same way: private.cp_paid_on. */
export function paidInFull(payments: Pick<Payment, 'id' | 'pence' | 'on_day' | 'created_at'>[], due: number): Day | null {
  if (due <= 0 || received(payments) < due) return null
  let sum = 0
  const order = (p: Pick<Payment, 'id' | 'on_day' | 'created_at'>) => `${p.on_day} ${p.created_at} ${p.id}`
  for (const p of [...payments].sort((a, b) => (order(a) < order(b) ? -1 : 1))) if ((sum += Number(p.pence)) >= due) return p.on_day
  return null
}
/** What is still to come for a job: nothing before it is invoiced, and nothing once it is marked as paid. */
export const balance = (m: Money | undefined, payments: Pick<Payment, 'pence'>[]): number => (!m?.invoiced_on || m.paid_on ? 0 : Math.max(0, owed(m) - received(payments)))
export const typed = (pence: number | null | undefined): string => (pence === null || pence === undefined ? '' : pence % 100 ? (pence / 100).toFixed(2) : String(pence / 100))
