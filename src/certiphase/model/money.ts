// Money, always kept in whole pence.

import type { Day, Money, Payment } from './types'

// made once: a list of a few hundred sums is slow if each of them has to have its own
const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })
const exact = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** With the pence there however many there are, as on an invoice. */
export const penceSaid = (pence: number): string => `${pence < 0 ? '−' : ''}£${exact.format(Math.abs(pence) / 100)}`
/** £1,240 or £12.50: pence only when there are some. */
export const pounds = (pence: number | null | undefined): string => {
  const p = Math.round(Number(pence) || 0)
  return `${p < 0 ? '−' : ''}£${(p % 100 ? exact : whole).format(Math.abs(p) / 100)}`
}
/** £12,400 as £12.4k, for a small space. */
export const poundsShort = (pence: number): string => {
  const n = pence / 100
  return Math.abs(n) < 10000 ? `£${whole.format(Math.round(n))}` : `£${(n / 1000).toFixed(n < 100000 ? 1 : 0).replace(/\.0$/, '')}k`
}
/** What somebody has typed, as pence. A comma with three figures after it is for thousands. With one or two it is before the pence: the number pad of a phone in another language has a comma, and no full stop. Undefined: it is not an amount. */
export function penceOf(typed: string): number | null | undefined {
  const t = typed.replace(/[£\s]/g, '')
  if (!t) return null
  const s = /^-?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(t) ? t.replace(/,/g, '') : /^-?\d*,\d{0,2}$/.test(t) ? t.replace(',', '.') : t
  return /^-?\d+(\.\d{0,2})?$|^-?\.\d{1,2}$/.test(s) ? Math.round(Number(s) * 100) : undefined
}
/** What is taken of something typed or pasted where an amount goes. What cannot be part of one is left out, so that what stands there is always what will be saved. Undefined: no amount can come of it, and it stays as it was. */
export function amountIn(typed: string, /** There can be less than nothing, as on a credit note. */ below = false): string | undefined {
  const t = typed.replace(below ? /[^\d.,£\s-]/g : /[^\d.,£\s]/g, '')
  return penceOf(t) === undefined && /\d/.test(t) ? undefined : t
}
/** So many miles or hours at so much each. To the penny as it is on paper: 2.3 times 45 is 103.5, which goes up, and comes out of a computer as 103.49999999999999. */
export const atRate = (n: number, pence: number): number => Math.round(Number((n * pence).toFixed(6)))
/** All that a job's invoice comes to, with the VAT. */
export const owed = (m: Pick<Money, 'invoice_pence' | 'vat_pence'> | undefined): number => Number(m?.invoice_pence ?? 0) + Number(m?.vat_pence ?? 0)
/** More VAT than all of what it is part of, which is a slip of the finger. On a credit note both are less than nothing. */
export const vatOver = (vat: number | null, total: number | null): boolean => vat !== null && total !== null && Math.abs(vat) > Math.abs(total)
/** The rates of VAT there are for this work: the usual one, some work on homes, and none, as where the customer accounts for it. */
export const VAT_RATES = [20, 5, 0] as const
export const vatAt = (pence: number, rate: number): number => Math.round((pence * rate) / 100)
/** Which of them the VAT on an invoice is at. Nothing where none has been put down yet, or it is an amount of its own. */
export const rateOf = (m: Pick<Money, 'invoice_pence' | 'vat_pence'> | undefined): number | undefined =>
  m?.invoice_pence && m.vat_pence !== null && m.vat_pence !== undefined ? VAT_RATES.find((r) => vatAt(Number(m.invoice_pence), r) === Number(m.vat_pence)) : undefined
export const received = (payments: Pick<Payment, 'pence'>[]): number => payments.reduce((n, p) => n + Number(p.pence), 0)
/** The day on which what had come in first came to all that was owed, if it does now. The database works it out the same way: private.cp_paid_on. */
export function paidInFull(payments: Pick<Payment, 'id' | 'pence' | 'on_day' | 'created_at'>[], due: number): Day | null {
  if (due <= 0 || received(payments) < due) return null
  let sum = 0
  const order = (p: Pick<Payment, 'id' | 'on_day' | 'created_at'>) => `${p.on_day} ${p.created_at} ${p.id}`
  for (const p of [...payments].sort((a, b) => (order(a) < order(b) ? -1 : 1))) if ((sum += Number(p.pence)) >= due) return p.on_day
  return null
}
/** What is left of an invoice once this much has come in on top of the rest. Less than nothing: more will have been paid than it comes to. */
export const leftAfter = (m: Money | undefined, others: Pick<Payment, 'pence'>[], pence: number): number => owed(m) - received(others) - pence
/** What is still to come for a job: nothing before it is invoiced, and nothing once it is marked as paid. */
export const balance = (m: Money | undefined, payments: Pick<Payment, 'pence'>[]): number => (!m?.invoiced_on || m.paid_on ? 0 : Math.max(0, owed(m) - received(payments)))
export const typed = (pence: number | null | undefined): string => (pence === null || pence === undefined ? '' : pence % 100 ? (pence / 100).toFixed(2) : String(pence / 100))
