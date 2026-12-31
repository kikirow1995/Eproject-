// The days on a job: the ones it is booked in for, the ones notes are to be done by, and when equipment is due its next
// service or test. Worth having in the engineer's own calendar as well.

import type { CalendarEvent } from '../platform/calendar'
import { inOneLine } from './address'
import { typeName } from './assets'
import { allNotes } from './notes'
import { addDays } from './quote'
import type { Booked, Project, ProjectMeta } from './types'

const at = (iso: string) => new Date(`${iso}T12:00:00`)
const isWeekend = (iso: string) => [0, 6].includes(at(iso).getDay())

/** The days a job is booked in for. A weekend in the middle is missed out, unless the first day is in one. */
export function daysOf(b: Booked): string[] {
  const out = [b.day]
  const all = isWeekend(b.day)
  for (let d = addDays(b.day, 1); out.length < (b.days ?? 1); d = addDays(d, 1)) if (all || !isWeekend(d)) out.push(d)
  return out
}

/** How many days from one to another. */
export const daysTo = (from: string, to: string): number => Math.round((at(to).getTime() - at(from).getTime()) / 86400000)

/** A day as it is said: today, tomorrow, Thu 26 Mar, with the year only where it is far enough off to be in doubt. */
export function dayWord(iso: string, today: string): string {
  const n = daysTo(today, iso)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  if (isNaN(n)) return iso
  return at(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(Math.abs(n) > 180 ? { year: 'numeric' } : {}) })
}

/** The same at the start of a line. */
export const dayTitle = (iso: string, today: string): string => dayWord(iso, today).replace(/^./, (c) => c.toUpperCase())

/** What writes them, with the year and without. They are slow to make, and every line of a long list has a day on it. */
let [withYear, noYear]: (Intl.DateTimeFormat | undefined)[] = []
/** A day in as few letters as say which it is: 24 Dec, with the year where it was another one. */
export const dayShort = (iso: string, today: string): string => {
  const day = at(iso.slice(0, 10))
  if (isNaN(day.getTime())) return iso
  return iso.slice(0, 4) === today.slice(0, 4) ? (noYear ??= new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })).format(day) : (withYear ??= new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })).format(day)
}

/** The day a job is booked in for, as it is said: with how many days, where it is more than one. */
export const bookedWord = (b: Booked, today: string): string => `${dayWord(b.day, today)}${b.days && b.days > 1 ? `, for ${b.days} days` : ''}`

/** The days a job is booked in for, each a day of its own so that a weekend in the middle is left clear. */
export function bookedDates(m: Pick<ProjectMeta, 'id' | 'name' | 'clientName' | 'siteAddress' | 'postcode' | 'booked' | 'client'>): CalendarEvent[] {
  if (!m.booked) return []
  const days = daysOf(m.booked)
  const note = [m.clientName, m.client?.phone, inOneLine(m.siteAddress, m.postcode)].filter(Boolean).join('\n')
  return days.map((date, i) => ({ uid: `booked-${m.id}-${i}@eproject`, date, title: `${m.name || 'Job'}${days.length > 1 ? `, day ${i + 1} of ${days.length}` : ''}`, ...(note ? { note } : {}) }))
}

/** Notes still to deal with that have a date. */
export const noteDates = (p: Project): CalendarEvent[] =>
  allNotes(p).flatMap((v) =>
    v.open && v.due
      ? [{ uid: `note-${v.id}@eproject`, date: v.due, title: `${v.text.split('\n')[0].slice(0, 80) || 'Note'} — ${p.name}`, note: [v.text, v.who && `Waiting on ${v.who}`, v.where, p.siteAddress].filter(Boolean).join('\n') }]
      : [],
  )

/** Assets with a next service or test date. */
export const assetDates = (p: Project): CalendarEvent[] =>
  p.assets.flatMap((a) =>
    a.nextDue
      ? [{ uid: `asset-${a.id}@eproject`, date: a.nextDue, title: `${a.name} due — ${p.name}`, note: [`${typeName(a)}${a.tag ? `, ${a.tag}` : ''}: service or test due.`, [a.make, a.model].filter(Boolean).join(' '), a.serial && `Serial number ${a.serial}`, p.siteAddress].filter(Boolean).join('\n') }]
      : [],
  )
