// What everybody is due for a stretch of time: the one sum behind the payroll on the screen and the one that is exported.
// Only approved hours are paid for. What is not approved is named, and so is every day off, since what those are
// paid as is for whoever does the wages to say.

import { daysOff } from './holidays'
import { total, worked } from './hours'
import { covers, LEAVE, within } from './leave'
import { hourOn } from './rates'
import type { All, Award, Choices, Cost, Day, Leave, LeaveKind, Staff, Time } from './types'
import { dayOf, full, range, short, today, weekday } from './when'

export interface Due {
  staff: Staff
  /** Approved, and begun in it: what the pay is worked out from. */
  hours: number
  /** The same by what an hour was worth on the day that each of them began: more than one of these where the rate has changed. */
  parts: { rate: number; hours: number; pay: number }[]
  /** What it is on the last day of it, for somebody with no hours in it. */
  rate: number
  pay: number
  /** Put in and not approved. No part of the pay. */
  waiting: number
  /** The first day with any of that, or with something that was never clocked out of. */
  see?: Day
  /** With wages. */
  bonuses: Award[]
  costs: Cost[]
  /** The same from before it that have not been paid either. */
  older: { bonuses: Award[]; costs: Cost[] }
  /** Claimed up to the end of it, and not approved. */
  asked: Cost[]
  /** Bonuses by bank transfer, in cash or as a voucher: owed, but not with the wages. */
  apart: Award[]
  /** Bonuses with wages and expenses of the period that have been paid already. */
  paid: number
  /** Days off inside it, by what they were. */
  off: { kind: LeaveKind | 'bank' | 'shut'; name: string; days: number }[]
  /** What to look at before paying by it, and the first day of it that is a matter of the timesheet. */
  look: string[]
  odd?: Day
  sum: number
}

export const adds = (some: { pence: number }[]): number => some.reduce((n, x) => n + Number(x.pence), 0)
/** The day a bonus counts as: the last day of what it was for, since it is only given once that is over. */
const dayOfAward = (a: Award): Day => {
  const given = dayOf(a.created_at)
  return a.to_on && a.to_on < given ? a.to_on : given
}

/** A row for everybody who worked for the company in that time, and for anybody else who is still owed something. `earlier`: with what is unpaid from before it. */
export function wagesFor(all: All, choices: Choices, from: Day, to: Day, earlier = true): Due[] {
  if (to < from) return []
  const inside = (d: Day) => d >= from && d <= to
  const shut = daysOff(from, to, choices)
  return Object.values(all.staff)
    .flatMap((staff): Due[] => {
      const p = all.people[staff.id]
      const days = p?.days ?? choices.day.days
      const of = <T extends { staff_id: string }>(some: Record<string, T>) => Object.values(some).filter((x) => x.staff_id === staff.id)

      const times = of(all.times).filter((t) => inside(dayOf(t.starts)))
      const paidFor = times.filter((t) => t.ends && t.state === 'agreed')
      const hours = total(paidFor)
      const waiting = times.filter((t) => t.ends && t.state !== 'agreed')
      const running = times.filter((t) => !t.ends)
      const mins = new Map<number, number>()
      for (const t of [...paidFor].sort((x, y) => (x.starts < y.starts ? -1 : 1))) {
        const rate = hourOn(all, staff.id, dayOf(t.starts), 'hour_pence')
        mins.set(rate, (mins.get(rate) ?? 0) + Math.round(worked(t) * 60))
      }
      // from the whole minutes: hours added up as a decimal come out a hair under, and half a penny goes down that should go up
      const parts = [...mins].map(([rate, n]) => ({ rate, hours: n / 60, pay: Math.round((n * rate) / 60) }))
      const pay = parts.reduce((n, x) => n + x.pay, 0)

      const awards = of(all.awards).map((a) => ({ a, on: dayOfAward(a) })).filter((x) => x.on <= to).sort((x, y) => (x.on < y.on ? -1 : 1))
      const costs = of(all.costs).filter((c) => c.on_day <= to).sort((x, y) => (x.on_day < y.on_day ? -1 : 1))
      const due = awards.filter((x) => !x.a.paid_on)
      const bonuses = due.filter((x) => x.a.paid_by === 'wages')
      const agreed = costs.filter((c) => c.state === 'agreed')
      const older = { bonuses: bonuses.filter((x) => x.on < from).map((x) => x.a), costs: agreed.filter((c) => c.on_day < from) }
      const now = { bonuses: bonuses.filter((x) => x.on >= from).map((x) => x.a), costs: agreed.filter((c) => c.on_day >= from) }

      // days off, for as much of the time as they worked here: what was booked for after somebody left was not had. With no day down for when that was, there is no telling
      const [start, end] = [p?.started_on && p.started_on > from ? p.started_on : from, p?.left_on && p.left_on < to ? p.left_on : to]
      const here = start <= end && (staff.active || !!p?.left_on)
      const works = (d: Day) => here && d >= start && d <= end && days.includes(weekday(d))
      const leave = of(all.leave).filter((l) => l.state === 'agreed' && l.from_on <= end && l.to_on >= start)
      const off: Due['off'] = []
      const count = (kind: Due['off'][number]['kind'], name: string, n: number) => void (n > 0 && off.push({ kind, name, days: n }))
      const leaveOf = (kind: LeaveKind) => leave.filter((l) => l.kind === kind).reduce((n, l) => n + within(l, start, end, { days }, choices), 0)
      const closed = [...shut].filter(([d]) => works(d))
      // only the days with something on them have anything to be looked at
      const busy = new Set(times.map((t) => dayOf(t.starts)))
      const some = [...new Set([...busy, ...leave.flatMap((l) => range(l.from_on, l.to_on))])].filter((d) => inside(d) && works(d)).sort()
      count('holiday', LEAVE.holiday.name, leaveOf('holiday'))
      count('bank', 'Bank holidays', closed.filter(([, x]) => x.bank).length)
      count('shut', 'Company closures', closed.filter(([, x]) => !x.bank).length)
      for (const kind of Object.keys(LEAVE) as LeaveKind[]) if (kind !== 'holiday') count(kind, kind === 'other' ? 'Other leave' : LEAVE[kind].name, leaveOf(kind))

      const r: Due = {
        staff, hours, parts, pay,
        rate: hourOn(all, staff.id, to, 'hour_pence'),
        waiting: total(waiting),
        see: [...waiting, ...running].map((t) => dayOf(t.starts)).sort()[0],
        ...now, older,
        asked: costs.filter((c) => c.state === 'asked'),
        apart: due.filter((x) => x.a.paid_by !== 'wages' && (earlier || x.on >= from)).map((x) => x.a),
        paid: adds(awards.filter((x) => x.a.paid_on && x.a.paid_by === 'wages' && x.on >= from).map((x) => x.a)) + adds(costs.filter((c) => c.state === 'paid' && c.on_day >= from)),
        off,
        ...lookOver(some, busy, running.map((t) => dayOf(t.starts)), twice(paidFor), leave, shut),
        sum: pay + adds(now.bonuses) + adds(now.costs) + (earlier ? adds(older.bonuses) + adds(older.costs) : 0),
      }
      const owed = r.bonuses.length + r.costs.length + r.apart.length + r.asked.length + (earlier ? older.bonuses.length + older.costs.length : 0)
      return hours || r.see || owed || (!staff.boss && ((here && staff.active) || off.length)) ? [r] : []
    })
    .sort((a, b) => a.staff.name.localeCompare(b.staff.name))
}

/** The days with an entry that begins before one from earlier is over. */
function twice(times: Time[]): Day[] {
  const out = new Set<Day>()
  let until = 0
  for (const t of [...times].sort((a, b) => Date.parse(a.starts) - Date.parse(b.starts))) {
    if (Date.parse(t.starts) < until) out.add(dayOf(t.starts))
    until = Math.max(until, Date.parse(t.ends!))
  }
  return [...out]
}
/** Working days and hours that would be paid for twice, and hours that would not be paid for at all. */
function lookOver(days: Day[], worked: Set<Day>, running: Day[], doubled: Day[], leave: Leave[], shut: ReturnType<typeof daysOff>): Pick<Due, 'look' | 'odd'> {
  const odd = [...running]
  const out = running.map((d) => (d === today() ? 'Clocked in now. Not counted until they clock out.' : `${short(d)}: not clocked out, so not counted.`))
  const say = (d: Day, words: string) => {
    out.push(`${short(d)}: ${words}`)
    odd.push(d)
  }
  for (const d of doubled) say(d, 'entries overlap, so some of the time is counted twice.')
  for (const d of days) {
    const closed = shut.get(d)
    if (closed) {
      if (worked.has(d)) say(d, `time recorded on ${closed.bank ? 'a bank holiday' : 'a day the company was closed'}.`)
      continue
    }
    const on = leave.filter((l) => covers(l, d))
    const whole = on.find((l) => covers(l, d) === 'whole')
    if (!whole) continue
    if (on.length > 1) out.push(`${short(d)}: more than one leave entry for the same day.`)
    if (worked.has(d)) say(d, `time recorded on a day of ${whole.kind === 'holiday' ? 'holiday' : whole.kind === 'sick' ? 'sickness' : 'leave'}.`)
  }
  return { look: out, odd: odd.sort()[0] }
}

/** Hours that there is no rate for, so that they are not in the pay. */
export const unpriced = (r: Pick<Due, 'parts'>): number => r.parts.reduce((n, x) => n + (x.rate ? 0 : x.hours), 0)

/** The same as a spreadsheet: one line each, with a column for everything that is said on the page. */
export function wageSheet(rows: Due[], from: Day, earlier = true): { head: string[]; lines: (string | number)[][] } {
  const money = (pence: number) => pence / 100
  const hours = (n: number) => Math.round(n * 100) / 100
  const days = (r: Due, ...kinds: Due['off'][number]['kind'][]) => r.off.filter((x) => kinds.includes(x.kind)).reduce((n, x) => n + x.days, 0)
  const before = earlier ? [`Bonuses from before ${full(from)}`, `Expenses from before ${full(from)}`] : []
  return {
    head: ['Name', 'Approved hours', 'Hourly rate', 'Pay', 'Bonuses', 'Expenses', ...before, 'Total', 'Hours not approved, not in total', 'Expenses not approved, not in total', 'Bonuses paid separately, not in total', 'Already paid, not in total', 'Holiday (days)', 'Bank holidays (days)', 'Company closures (days)', 'Sickness (days)', 'Unpaid leave (days)', 'Other leave (days)', 'To check'],
    lines: rows.map((r) => [
      // a number where there is one, to be worked with, and all of them where it has changed
      r.staff.name, hours(r.hours), r.parts.length > 1 ? r.parts.map((x) => money(x.rate).toFixed(2)).join(', ') : money((r.parts[0] ?? r).rate), money(r.pay), money(adds(r.bonuses)), money(adds(r.costs)),
      ...(earlier ? [money(adds(r.older.bonuses)), money(adds(r.older.costs))] : []),
      money(r.sum), hours(r.waiting), money(adds(r.asked)), money(adds(r.apart)), money(r.paid),
      days(r, 'holiday'), days(r, 'bank'), days(r, 'shut'), days(r, 'sick'), days(r, 'unpaid'), days(r, 'appointment', 'family', 'compassionate', 'other'),
      [...(unpriced(r) ? ['No hourly rate is set.'] : []), ...r.look].join(' '),
    ]),
  }
}
