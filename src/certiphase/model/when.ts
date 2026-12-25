// Days and times. Days are kept as 2027-03-14 and never as a moment, so that a day off does not turn into
// the day before when the clocks change. Everybody here works in one country, so the time on the device is the time.

import type { Day, Moment } from './types'

const two = (n: number) => String(n).padStart(2, '0')

export const dayOf = (d: Date | Moment): Day => {
  const x = typeof d === 'string' ? new Date(d) : d
  return `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}`
}
export const today = (): Day => dayOf(new Date())
/** The day as a date, at noon, where adding and taking away days is safe whatever the clocks do. */
export const dateOf = (day: Day): Date => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
/** A day and a time on it, 08:30, as a moment. */
export const at = (day: Day, time: string): Moment => {
  const [y, m, d] = day.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return new Date(y, m - 1, d, h, min || 0).toISOString()
}
export const timeOf = (m: Moment | Date): string => {
  const d = typeof m === 'string' ? new Date(m) : m
  return `${two(d.getHours())}:${two(d.getMinutes())}`
}
export const addDays = (day: Day, n: number): Day => {
  const d = dateOf(day)
  d.setDate(d.getDate() + n)
  return dayOf(d)
}
export const addMonths = (day: Day, n: number): Day => {
  const d = dateOf(day)
  const want = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  d.setDate(Math.min(want, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  return dayOf(d)
}
/** How many days from one to the other: nought when they are the same. */
export const daysBetween = (a: Day, b: Day): number => Math.round((dateOf(b).getTime() - dateOf(a).getTime()) / 86400000)
/** 1 is Monday, 7 is Sunday. */
export const weekday = (day: Day): number => dateOf(day).getDay() || 7
export const monday = (day: Day): Day => addDays(day, 1 - weekday(day))
export const firstOf = (day: Day): Day => `${day.slice(0, 8)}01`
export const lastOf = (day: Day): Day => addDays(addMonths(firstOf(day), 1), -1)
export const range = (from: Day, to: Day): Day[] => {
  const out: Day[] = []
  for (let d = from; d <= to && out.length < 800; d = addDays(d, 1)) out.push(d)
  return out
}
export const weekOf = (day: Day): Day[] => range(monday(day), addDays(monday(day), 6))
/** The weeks that a month is drawn with, Monday first, with the ends of the months either side. */
export const monthOf = (day: Day): Day[][] => {
  const start = monday(firstOf(day))
  const weeks = Math.ceil((daysBetween(start, lastOf(day)) + 1) / 7)
  return Array.from({ length: weeks }, (_, i) => range(addDays(start, i * 7), addDays(start, i * 7 + 6)))
}

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const say = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-GB', o)
  return (day: Day) => f.format(dateOf(day)).replace(/,/g, '')
}
/** Tue 5 Jan */
export const short = say({ weekday: 'short', day: 'numeric', month: 'short' })
/** Tuesday 5 January */
export const long = say({ weekday: 'long', day: 'numeric', month: 'long' })
/** 5 Jan */
export const brief = say({ day: 'numeric', month: 'short' })
/** 5 Jan 2027 */
export const full = say({ day: 'numeric', month: 'short', year: 'numeric' })
/** January 2027 */
export const month = say({ month: 'long', year: 'numeric' })
export const monthShort = say({ month: 'short' })

/** Today, Tomorrow, Yesterday, or the day. With the year once it is a long way off. */
export function near(day: Day, now = today()): string {
  const n = daysBetween(now, day)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  if (n > 1 && n < 7) return DAYS[weekday(day) - 1]
  return Math.abs(n) > 300 ? full(day) : short(day)
}
/** The same in the middle of a sentence: since yesterday, but since Thursday. */
export const saying = (day: Day, now = today()): string => near(day, now).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase())
/** 5 to 9 Jan, 28 Dec to 3 Jan, or the one day. */
export function between(from: Day, to: Day): string {
  if (from === to) return short(from)
  return from.slice(0, 7) === to.slice(0, 7) ? `${dateOf(from).getDate()} to ${brief(to)}` : `${brief(from)} to ${brief(to)}`
}
/** How long ago, for something that happened. */
export function ago(m: Moment, now = Date.now()): string {
  const mins = Math.round((now - Date.parse(m)) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const day = dayOf(m)
  const n = daysBetween(day, dayOf(new Date(now)))
  if (n === 0) return `${Math.round(mins / 60)} h ago`
  if (n === 1) return `yesterday ${timeOf(m)}`
  return n < 7 ? `${DAYS[weekday(day) - 1]} ${timeOf(m)}` : near(day, dayOf(new Date(now)))
}

/** 7 h 30, 45 min, 8 h. */
export function span(hours: number): string {
  const mins = Math.max(0, Math.round(hours * 60))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return h ? (m ? `${h} h ${two(m)}` : `${h} h`) : `${m} min`
}
/** 07:30:05, for a clock that is running. */
export const running = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
}
export const minutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + (m || 0)
}
export const clock = (mins: number): string => `${two(Math.floor(mins / 60) % 24)}:${two(Math.round(mins) % 60)}`
/** The word for the time of day. */
