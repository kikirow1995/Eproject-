// A name for something new, what day it is, and how money is written: there is hardly a page that does without one of them. They have
// a file to themselves, so that a page which only wants to know the day does not bring in all that a job is changed or priced with.

import type { ID, Settings, Trade } from './types'

export const uid = (): ID => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export const nowIso = () => new Date().toISOString()
/** When somebody last did something to a build. What has only been heard since, which every device puts on for itself, is no work of anybody's. */
export const workOf = (p: { updated: string; heard?: { at: string; was: string } }): string => (p.heard?.at === p.updated ? p.heard.was : p.updated)
/** Today's date where the engineer is (not in UTC, which is yesterday or tomorrow for part of the day), yyyy-mm-dd. */
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  if (isNaN(d.getTime())) return iso
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/**
 * What writes a day out in one way. It is slow to make, and every line of a long list has a day on it: it is made once, when it is first
 * wanted. What is no day at all, which a certificate from another program may have on it, would stop it, and the page with it: it says so instead.
 */
export const dayWriter = (how: Intl.DateTimeFormatOptions): ((day: Date) => string) => {
  let writer: Intl.DateTimeFormat | undefined
  return (day) => (isNaN(day.getTime()) ? String(day) : (writer ??= new Intl.DateTimeFormat('en-GB', how)).format(day))
}
/** The same for the pence. */
let pence: Intl.NumberFormat | undefined
export const money = (n: number): string => `${n < 0 ? '−' : ''}£${(pence ??= new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })).format(Math.abs(n))}`
/** To the nearest pound, where it is only to give an idea. */
export const pounds = (n: number): string => money(Math.round(n)).slice(0, -3)

export const defaultTrade = (): Trade => ({ prices: {}, rate: 45, markup: 15, validDays: 30, dueDays: 14, detail: 'sections', terms: '', payTo: '', quoteSeq: 1, invoiceSeq: 1 })
/** The electrician's own way of pricing, with anything never set filled in. */
export const tradeOf = (s: Settings): Trade => ({ ...defaultTrade(), ...s.trade })
