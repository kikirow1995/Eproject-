// Days and times. Days are kept as 2027-03-14 and never as a moment, so that a day off does not turn into
// the day before when the clocks change. Everybody here works in one country, so the time on the device is the time.

import type { Day, Moment } from './types'

const two = (n: number) => String(n).padStart(2, '0')

const dayIn = (x: Date): Day => `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}`
/** Worked out once for each: a month asks it of every visit there has ever been, for every one of its days. It has to hold more than there can be, or each time round throws out what the next one wants, and it is slower than without. */
const known = new Map<Moment, Day>()
const MOST = 200_000
export const dayOf = (d: Date | Moment): Day => {
  if (typeof d !== 'string') return dayIn(d)
  let day = known.get(d)
  if (day === undefined) {
    if (known.size >= MOST) known.clear()
    known.set(d, (day = dayIn(new Date(d))))
  }
  return day
}
export const today = (): Day => dayOf(new Date())
/** A day with all of its year there. While one is typed a browser hands on 0002, 0020 and 0202 on the way to 2027, and some let it go on to 20277. */
export const isDay = (v: string): boolean => /^(19|20|21)\d\d-\d\d-\d\d$/.test(v)
/** A day as it was left in a box. With only 27 for the year, it is the year nearest to now that ends so: up to twenty years off, or else one that has gone. Whatever else is no year comes back empty. */
export function dayTyped(v: string, now = today()): Day | '' {
  if (isDay(v)) return v
  const [, end, rest] = /^00(\d\d)(-\d\d-\d\d)$/.exec(v) ?? []
  const year = end && [2100, 2000, 1900].map((c) => c + Number(end)).find((y) => y <= Number(now.slice(0, 4)) + 20)
  return year ? `${year}${rest}` : ''
}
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
/** 5 Jan, and with the year where it is not this one. */
export const dated = (day: Day, now = today()): string => (day.slice(0, 4) === now.slice(0, 4) ? brief(day) : full(day))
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

/** The most hours that anything can go on for past midnight. A finish that would make it longer is a slip of the finger, 04:30 for 16:30, and is not taken for one. */
const THROUGH = 18
/** Goes past midnight and is over by the morning: a call-out or a shutdown, and not something that is on for two days. */
export const overnight = (starts: Moment, ends: Moment): boolean => dayOf(ends) === addDays(dayOf(starts), 1) && Date.parse(ends) - Date.parse(starts) <= THROUGH * 3600000
/**
 * When something ends, from when it started and a time on the clock. A time that is no later than the start is on the next day. `by`: it is
 * over already, so it cannot have ended later than this. One that does not fit comes back before the start, for the page to say so.
 */
export function endsAt(starts: Moment, time: string, by = Infinity): Moment {
  const same = at(dayOf(starts), time)
  if (Date.parse(same) > Date.parse(starts)) return same
  const next = at(addDays(dayOf(starts), 1), time)
  return overnight(starts, next) && Date.parse(next) <= by ? next : same
}
/** Said under a finish that is on the next day, so that nobody puts one in without knowing. */
export const nextDay = (starts: Moment, ends: Moment): string => (overnight(starts, ends) ? `Finishes the next day, ${long(dayOf(ends))}` : '')
/** The last day that something is on. What goes past midnight belongs to the day that it started, as its hours do. */
export const lastOn = (starts: Moment, ends: Moment): Day => (overnight(starts, ends) ? dayOf(starts) : dayOf(ends))
/** Whether any of it is on a day. What ends on the stroke of midnight has nothing on the day that begins then. */
export function isOn(v: { starts: Moment; ends: Moment }, day: Day): boolean {
  const [from, to] = [dayOf(v.starts), dayOf(v.ends)]
  return from <= day && (to > day || (to === day && (from === day || timeOf(v.ends) !== '00:00')))
}
/** The times of something as they are on one of its days. On the day after it started, one that goes past midnight is only finishing. */
export const timesOn = (v: { starts: Moment; ends: Moment }, day?: Day): [string, string] => (day && day > dayOf(v.starts) && overnight(v.starts, v.ends) ? ['Until', timeOf(v.ends)] : [timeOf(v.starts), timeOf(v.ends)])
/** The same in words: 08:00 to 16:30, or Until 02:00. */
export const timesSaid = (v: { starts: Moment; ends: Moment }, day?: Day): string => timesOn(v, day).join(timesOn(v, day)[0] === 'Until' ? ' ' : ' to ')
type Stretch = { starts: Moment; ends: Moment | null }
/** Whether two of them share any time. One that starts as the other ends does not: they are not compared as words, because an account spells the same moment another way. */
export function meets(a: Stretch, b: Stretch, now = Date.now()): boolean {
  const end = (x: Stretch) => (x.ends ? Date.parse(x.ends) : now)
  return Date.parse(a.starts) < end(b) && Date.parse(b.starts) < end(a)
}
