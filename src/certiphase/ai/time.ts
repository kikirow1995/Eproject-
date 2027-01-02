// The calendar, the hours that people have worked, and time off. Each does what the page for it does, by the same steps, and says what is in
// the way of something before it does it: somebody who is on another job then, hours that are down already, a visit in a week off.

import { agreeAll, book, changeVisit, clashes, clockOff, clockOn, decideLeave, movedTo, onNow, removeVisit, sendWeek, unbook, usual, wayOf } from '../data/acts'
import { add, change, choicesNow, del, listOf, set, useCp } from '../data/store'
import { isPutAway } from '../model/archive'
import { isHourly, standingOf } from '../model/charge'
import { inLine, LONGEST, sameDay, timesFor } from '../model/figures'
import { daysOfWork } from '../model/holidays'
import { breakFor, leftOn, lookAt, sentIn, total, weekFor, worked } from '../model/hours'
import { isLive, nextVisit, onlyChanged, STATUS } from '../model/jobs'
import { comesTo, days as daysSaid } from '../model/leave'
import { pounds, VAT_RATES, vatAt } from '../model/money'
import type { All, Day, ID, Job, Leave, LeaveKind, Moment, Money, Time, TimeKind, Visit } from '../model/types'
import { at, dayOf, daysBetween, endsAt, lastOn, meets, short, span, timeOf, timesSaid, today } from '../model/when'
import type { Did, Doing } from './doing'
import { leaveLine, many, on, timeLine, visitLine } from './lines'
import { shows } from './made'
import { job, jobNamed, nameOf, namesOf, people, person, ref, the } from './refs'
import { type Bag, box, day, named, need, no, number, oneOf, text, textsOf, time, yes } from './said'

const me = () => useCp.getState().me
const isMe = (id: ID) => id === me().id
/** At the front of a sentence about somebody. They are "they" to Claude, who is talking to them. */
export const isOr = (all: All, id: ID): string => (isMe(id) ? 'they are' : `${nameOf(all, id)} is`)
const hasOr = (all: All, id: ID): string => (isMe(id) ? 'they have' : `${nameOf(all, id)} has`)
export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
/** What stands in the way of it. Nothing is done until they have been told, and have said yes. */
export function unless(x: Bag, ways: readonly (string | false | undefined)[]): void {
  const some = ways.filter(Boolean)
  if (some.length && !yes(x.anyway)) no(`Something is in the way of it: ${some.join('; ')}. Tell them, and send it again with anyway if they want it all the same.`)
}
export const SAME = 'Nothing about it was different, so nothing was changed.'

const AMOUNT = /£\s*(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:pounds|quid)\b/gi
/** What a job is charged at is for the creator alone. It is not put where everybody who is on the job reads it, unless they have said that it is to be. */
export function keptOut(x: Bag, m: Partial<Money> | undefined, where: string, ...words: (string | null | undefined)[]): void {
  if (!me().boss || !m || yes(x.anyway)) return
  const sums = (isHourly(m as Money) ? [m.rate_pence] : [m.quote_pence, m.invoice_pence]).filter((p): p is number => !!p)
  // before VAT, or with it
  const all = new Set(sums.flatMap((p) => VAT_RATES.map((r) => p + vatAt(p, r))))
  const is = [...words.filter(Boolean).join('\n').matchAll(AMOUNT)].map((a) => Math.round(Number((a[1] ?? a[2]).replace(/,/g, '')) * 100)).find((p) => all.has(p))
  if (is !== undefined) no(`${pounds(is)} is what the job is charged at, which is for the creator alone, and everybody who is on the job reads ${where}. Leave the amount out of there. Send it again with anyway only if they want everybody on it to see it.`)
}

// ── the calendar ──

export interface When {
  starts: Moment
  ends: Moment
}
/** When something is to be, as it was said, with what is usual for whoever is going where it was not. */
export function whenSaid(x: Bag, who: readonly ID[], j?: Job): When[] {
  const first = need(day(x.day, 'day'), 'Say which day it is.')
  const many_ = Math.round(number(x.days, 'days') ?? 1)
  if (many_ < 1 || many_ > 20) no('days is from 1 to 20.')
  const u = usual(who[0])
  const [from, to] = [time(x.start, 'start'), time(x.end, 'end')]
  if (from && from === to) no('It ends at the time that it starts.')
  const one = (d: Day): When => {
    if (yes(x.all_day)) return { starts: at(d, '00:00'), ends: at(d, '23:59') }
    const starts = at(d, from ?? u.start)
    if (to) return { starts, ends: endsAt(starts, to) }
    const rest = at(d, u.end)
    // as long as the job is expected to take, or the rest of the day. What is not a job is an hour, once it has been said when it starts
    const long = (n: number) => new Date(Date.parse(starts) + n * 3600000).toISOString()
    if (!j) return { starts, ends: from ? long(1) : endsAt(starts, u.end) }
    const for_ = from && Number(j.hours) > 0 ? long(Number(j.hours)) : undefined
    return { starts, ends: for_ && (for_ < rest || rest <= starts) ? for_ : rest > starts ? rest : long(2) }
  }
  const all = (many_ > 1 ? daysOfWork(first, many_, u.days, choicesNow()) : [first]).map(one)
  if (all.some((w) => Date.parse(w.ends) <= Date.parse(w.starts))) no(`It would end before it starts: give start as well as end. Their day is usually ${u.start} to ${u.end}.`)
  return all
}
/** Whoever is on something else at the time, or off. Why they are off is for them to say. */
export const taken = (all: All, who: readonly ID[], when: readonly When[], not?: ID): string[] =>
  when.flatMap((w) => clashes([...who], w.starts, w.ends, not).map((c) => `${isOr(all, c.staff)} ${c.off ? (c.off === 'half' ? 'off for half of the day' : 'off') : c.why}, on ${on(dayOf(w.starts))}`))
const gone = (when: readonly When[]) => (when.at(-1)!.ends < new Date().toISOString() ? ' That is in the past.' : '')

function addVisit(x: Bag, d: Doing): Did {
  const all = d.all()
  const boss = me().boss
  const kind = boss ? oneOf(x.kind, ['job', 'quote', 'meeting', 'training', 'other'] as const, 'kind') : undefined
  const title = text(x.title)
  if (!boss && (text(x.job) || textsOf(x.who).length)) no('Only their manager can put in a visit to a job, or anything for somebody else. Offer the words of a message to them.')
  // something that has a name of its own and no job is not a visit to whichever job is on the screen
  const j = boss && (text(x.job) || kind === 'job' || (!kind && !title)) ? job(all, x.job) : undefined
  if (j && isPutAway(j)) no(`${j.number} is ${STATUS[j.status].name.toLowerCase()}, so nobody can be sent to it. Give it another status first, if they want it opened again.`)
  const as = !boss ? ('own' as const) : j ? ('job' as const) : kind && kind !== 'job' ? kind : ('other' as const)
  if (!j && !title && (as === 'own' || as === 'other')) no('Say what it is, with title.')
  const who = !boss ? [me().id] : named(x, 'who') ? people(all, x.who) : j ? j.staff.filter((s) => all.staff[s]?.active) : [me().id]
  if (!who.length) no(j ? `Nobody is on ${j.number} yet: say who is going.` : 'Say who it is for.')
  const when = whenSaid(x, who, j)
  unless(x, [...taken(all, who, when), j?.status === 'finished' && `${j.number} is down as completed, and a visit opens it again`])
  keptOut(x, j && all.money[j.id], 'what it says on a visit', text(x.notes))
  const made = when.map((w) => book({ job_id: j?.id ?? null, kind: as, title: j ? '' : (title ?? ''), all_day: !!yes(x.all_day), staff: who, notes: text(x.notes) ?? '', ...w }))
  d.back(() => unbook(made, j))
  if (j?.status === 'finished' && d.all().jobs[j.id].status !== 'booked') set('jobs', j.id, { status: 'booked' })
  const now = d.all()
  const is = j && now.jobs[j.id]
  return {
    text: `In the calendar:\n${made.map((id) => `- ${visitLine(now, now.visits[id])}`).join('\n')}${is && is.status !== j.status ? `\n${j.number} is now ${STATUS[is.status].name}.` : ''}${gone(when)}`,
    did: `${j ? `Scheduled ${j.number}` : `Put ${title ?? 'an entry'} in the calendar`}, ${short(dayOf(when[0].starts))}${when.length > 1 ? ` and ${many(when.length - 1, 'more day')}` : ''}`,
    made: shows('calendar', { day: dayOf(when[0].starts) }),
  }
}

/** Something in the calendar that is theirs to change. */
function visitOf(all: All, x: Bag): Visit {
  const v = the(all, x.id, 'visits', 'visit')
  if (!me().boss && (v.by_id !== me().id || v.kind !== 'own')) no('Their manager put that in, so only their manager can move it or take it out. Offer the words of a message to them.')
  return v
}
function changeIt(x: Bag, d: Doing): Did {
  const all = d.all()
  const v = visitOf(all, x)
  const boss = me().boss
  const row: Partial<Visit> = {}
  const who = boss && named(x, 'who') ? people(all, x.who) : v.staff
  if (!who.length) no('Somebody has to be on it: to take it out of the calendar, remove it.')
  const on_ = day(x.day, 'day') ?? dayOf(v.starts)
  const [from, to] = [time(x.start, 'start'), time(x.end, 'end')]
  if (from && from === to) no('It ends at the time that it starts.')
  const whole = yes(x.all_day) ?? (v.all_day && !from && !to)
  if (whole) {
    if (!v.all_day) Object.assign(row, { all_day: true, starts: at(on_, '00:00'), ends: at(on_, '23:59') })
    else if (on_ !== dayOf(v.starts)) Object.assign(row, movedTo(v, on_))
  } else if (v.all_day) Object.assign(row, { all_day: false, ...whenSaid({ day: on_, start: from, end: to }, who, v.job_id ? all.jobs[v.job_id] : undefined)[0] })
  else if (from || to || on_ !== dayOf(v.starts)) {
    // moved, it is as long as it was, unless it is said when it ends
    const is = movedTo(v, on_, from)
    Object.assign(row, { starts: is.starts, ends: to ? endsAt(is.starts, to) : is.ends })
  }
  if (boss && named(x, 'who')) row.staff = who
  if (named(x, 'title')) row.title = box(x, 'title')
  if (named(x, 'notes')) row.notes = box(x, 'notes')
  keptOut(x, all.money[v.job_id ?? ''], 'what it says on a visit', row.notes)
  if (boss && text(x.job)) Object.assign(row, { job_id: job(all, x.job).id, kind: 'job', title: '' })
  else if (boss && text(x.kind) && oneOf(x.kind, ['job', 'quote', 'meeting', 'training', 'other'] as const, 'kind') !== 'job') Object.assign(row, { kind: oneOf(x.kind, ['quote', 'meeting', 'training', 'other'] as const, 'kind'), job_id: null })
  const to_ = onlyChanged(row, v, ['starts', 'ends', 'all_day'].filter((k) => k in row) as (keyof Visit)[])
  if (!Object.keys(to_).length) return { text: SAME }
  const is = { ...v, ...to_ }
  if (Date.parse(is.ends) <= Date.parse(is.starts)) no('It would end before it starts.')
  if (daysBetween(dayOf(is.starts), lastOn(is.starts, is.ends)) > 91) no('That is longer than the calendar takes: 92 days at the most.')
  if (to_.starts || to_.ends || to_.staff) unless(x, taken(all, is.staff, [is], v.id))
  d.back(changeVisit(v, to_))
  const now = d.all()
  return { text: `Changed. It was ${on(dayOf(v.starts))} ${v.all_day ? 'all day' : timesSaid(v)}, ${namesOf(all, v.staff)}. It is now:\n- ${visitLine(now, now.visits[v.id])}${gone([is])}`, did: `Changed ${v.job_id ? `the visit to ${jobNamed(all, v.job_id)}` : v.title || 'an entry'}, ${short(dayOf(is.starts))}`, made: shows('calendar', { day: dayOf(is.starts) }) }
}

export function visit(x: Bag, d: Doing): Did {
  const todo = need(oneOf(x.do, ['add', 'change', 'remove'] as const, 'do'), 'Say what to do.')
  if (todo === 'add') return addVisit(x, d)
  if (todo === 'change') return changeIt(x, d)
  const all = d.all()
  const v = visitOf(all, x)
  const line = visitLine(all, v)
  d.back(removeVisit(v))
  const j = d.all().jobs[v.job_id ?? '']
  return { text: `Taken out of the calendar: ${line}.${j ? ` ${j.number} is ${STATUS[j.status].name}${nextVisit(listOf(d.all(), 'visits'), j.id) ? '' : ', with no other visit to come'}.` : ''}`, did: `Took ${v.job_id ? `a visit to ${jobNamed(all, v.job_id)}` : v.title || 'an entry'} out of the calendar`, made: shows('calendar', { day: dayOf(v.starts) }) }
}

// ── hours ──

/** What somebody reads of an invoice that has gone out, once the hours or the costs behind it are others. For the creator only. */
export function charged(before: All, all: All, id: ID | null): string {
  if (!id || !me().boss) return ''
  const is = standingOf(all, id)
  const line = inLine(before, all, id)
  const due = is?.due.net ?? 0
  // one that was only for part of it is added to by the next one, and is right as it is
  const whole = !is || (standingOf(before, id)?.due.net ?? 0) <= 0
  return [
    is && ` By the hour, ${jobNamed(all, id)} now comes to ${pounds(is.sofar.net)} before VAT${is.sent.net ? (due > 0 ? `, ${pounds(due)} of it not invoiced yet` : due < 0 ? `, which is ${pounds(-due)} less than has been invoiced` : ', all of it invoiced') : ''}.`,
    line && whole && ` Its invoice ${line.number} stays as it was, at ${pounds(line.was)}${line.row.vat_pence || Number(all.money[id]?.vat_pence) ? ' with VAT' : ''}${line.paid ? ', with something paid towards it' : ''}. In line with this it would be ${pounds(line.now)}: ask whether it is to be changed as well.`,
  ].filter(Boolean).join('')
}
const NOTHING: TimeKind[] = ['travel', 'yard', 'training', 'other']
/** What the time was for. Nothing, where that was not said. */
function forWhat(all: All, x: Bag): { job_id: ID | null; kind: TimeKind } | undefined {
  if (text(x.job)) {
    const j = job(all, x.job)
    if (j.status === 'cancelled') no(`${j.number} has been cancelled, so no hours go on it.`)
    return { job_id: j.id, kind: 'job' }
  }
  const kind = oneOf(x.kind, NOTHING, 'kind')
  return kind && { job_id: null, kind }
}
/** From when somebody was free that day: two lots of hours on the one day are one after the other. */
function free(times: Time[], who: ID, from: Moment, mins: number): Moment {
  let at_ = from
  for (const t of times.filter((y) => y.staff_id === who).sort((a, b) => (a.starts < b.starts ? -1 : 1))) if (meets(t, { starts: at_, ends: new Date(Date.parse(at_) + mins * 60000).toISOString() })) at_ = t.ends ?? new Date().toISOString()
  return at_
}
/** When somebody was at it, from whatever was said of that. `was`: an entry that is there already, which stays as it is in whatever was not. */
function spent(x: Bag, who: ID, on_: Day, times: Time[], was?: Time): Pick<Time, 'starts' | 'ends' | 'break_mins'> {
  const soon = Date.now() + 60_000
  const u = usual(who)
  const [from, to] = [time(x.start, 'start'), time(x.end, 'end')]
  const h = number(x.hours, 'hours')
  const mins = h === undefined ? undefined : Math.round(h * 60)
  const rest = number(x.break_mins, 'break_mins')
  if (mins !== undefined && (mins <= 0 || mins > LONGEST)) no('hours is up to 18 in one entry.')
  if (rest !== undefined && (rest < 0 || rest > 600)) no('break_mins is in minutes: 30.')
  const moved = !!was && on_ !== dayOf(was.starts)
  const begins = was && !from && !moved ? was.starts : at(on_, from ?? (was ? timeOf(was.starts) : u.start))
  let [starts, ends]: [Moment, Moment | null] = [begins, null]
  let pause = rest ?? (was?.ends ? was.break_mins : undefined)
  const between = () => (Date.parse(ends!) - Date.parse(starts)) / 60000
  if (to && (from || (was && mins === undefined) || mins === undefined)) {
    if (!from && !was) no('Say when they started as well, or how many hours it was.')
    ends = endsAt(starts, to, soon)
    // the hours and both of the times: what is over is the break
    const over = mins === undefined ? undefined : between() - mins
    pause = rest ?? (over !== undefined && over >= 0 && over <= 180 ? over : pause) ?? breakFor(between() / 60, u.break_mins)
  } else if (mins !== undefined) {
    if (was && !was.ends && !to) no('They are still clocked in to that one: stop it first.')
    pause ??= breakFor((mins + u.break_mins) / 60, u.break_mins)
    if (to) {
      ends = at(on_, to)
      starts = new Date(Date.parse(ends) - (mins + pause) * 60000).toISOString()
    } else {
      const is = timesFor({ starts: from || was ? starts : free(times, who, starts, mins + pause), ends: was && !moved && !from ? was.ends : null, break_mins: pause }, mins, soon)
      ;[starts, ends] = [is.starts, is.ends]
    }
  } else if (was) {
    // moved to another day it is as long as it was; begun at another time it ends when it did
    ends = !was.ends ? null : moved && !from ? new Date(Date.parse(starts) + Date.parse(was.ends) - Date.parse(was.starts)).toISOString() : moved ? endsAt(starts, timeOf(was.ends), soon) : was.ends
  } else no('Say when they started and finished, or how many hours it was.')
  if (Date.parse(starts) > soon) no(`${capital(on(dayOf(starts)))} at ${timeOf(starts)} is still to come: only hours that have been worked go in.`)
  if (ends && Date.parse(ends) <= Date.parse(starts)) no(`It would end before it starts: ${timeOf(starts)} to ${timeOf(ends)}.`)
  if (ends && Date.parse(ends) > soon) no(`It would end at ${timeOf(ends)}, which is still to come.`)
  if (ends && between() > LONGEST) no('That is over 18 hours in one entry.')
  if (ends && between() <= (pause ?? 0)) no('The break is as long as the time worked.')
  return { starts, ends, break_mins: pause ?? 0 }
}
const both = (all: All, t: Time) => `${ref(all, 'times', t.id)} ${timeOf(t.starts)} to ${t.ends ? timeOf(t.ends) : 'now'} on ${t.job_id ? jobNamed(all, t.job_id) : 'no job'}`
/** What a day comes to for somebody once it is down. */
const dayNow = (all: All, who: ID, d: Day): string => {
  const some = listOf(all, 'times').filter((t) => t.staff_id === who && dayOf(t.starts) === d)
  return some.length > 1 ? ` That makes ${span(total(some))} in all for ${isMe(who) ? 'them' : nameOf(all, who)} on ${on(d)}.` : ''
}
const mayChange = (t: Time) => void (!me().boss && t.state === 'agreed' && no('That one has been approved, so only their manager can change it. Offer the words of a message to them.'))

function addHours(x: Bag, d: Doing): Did {
  const all = d.all()
  const who = text(x.who) ? person(all, x.who, true).id : me().id
  const what = forWhat(all, x) ?? { job_id: job(all, undefined).id, kind: 'job' as const }
  const on_ = day(x.day, 'day') ?? today()
  const times = listOf(all, 'times')
  const is = spent(x, who, on_, times)
  const had = what.job_id ? sameDay(times, who, what.job_id, dayOf(is.starts)) : []
  const over = times.find((t) => t.staff_id === who && !had.includes(t) && meets(t, is))
  unless(x, [
    had.length > 0 && `${hasOr(all, who)} ${span(total(had))} on ${jobNamed(all, what.job_id)} that day already (${had.map((t) => both(all, t)).join(', ')}). If that is what was meant, change that one in place of this: another beside it counts both`,
    over && `it is over another entry of the same day: ${both(all, over)}`,
  ])
  const id = add('times', { staff_id: who, ...what, ...is, note: text(x.note) ?? '', ...(me().boss ? { state: 'agreed' as const } : {}) })
  d.back(() => del('times', id))
  const now = d.all()
  const off = clashes([who], is.starts, is.ends!).some((c) => c.off === 'whole')
  return { text: `Added: ${timeLine(now, now.times[id], true)}.${dayNow(now, who, dayOf(is.starts))}${off ? ` ${capital(isOr(all, who))} down as off that day.` : ''}${charged(all, now, what.job_id)}`, did: `Put down ${span(worked(now.times[id]))}${isMe(who) ? '' : ` for ${nameOf(all, who)}`}, ${short(dayOf(is.starts))}`, made: shows('times', { id: me().boss ? who : undefined, day: dayOf(is.starts) }) }
}
function changeHours(x: Bag, d: Doing): Did {
  const all = d.all()
  const t = the(all, x.id, 'times', 'time entry')
  mayChange(t)
  const on_ = day(x.day, 'day') ?? dayOf(t.starts)
  const is = spent(x, t.staff_id, on_, listOf(all, 'times').filter((y) => y.id !== t.id), t)
  const row: Partial<Time> = { ...is, ...forWhat(all, x), ...(named(x, 'note') ? { note: box(x, 'note') } : {}) }
  const to = onlyChanged(row, t, ['starts', 'ends', 'break_mins'])
  if (!Object.keys(to).length) return { text: SAME }
  const over = 'starts' in to && listOf(all, 'times').find((y) => y.id !== t.id && y.staff_id === t.staff_id && meets(y, is))
  unless(x, [over && `it would be over another entry: ${both(all, over)}`])
  d.back(change('times', t.id, to))
  // put right after a question, it goes back to be looked at
  if (t.state === 'queried' && !me().boss) set('times', t.id, { state: 'sent' })
  const now = d.all()
  const who = t.staff_id
  return { text: `Changed from ${timeOf(t.starts)} to ${t.ends ? timeOf(t.ends) : 'now'}, ${span(worked(t))}. It is now: ${timeLine(now, now.times[t.id], true)}.${dayNow(now, who, dayOf(is.starts))}${[...new Set([t.job_id, now.times[t.id].job_id])].map((j) => charged(all, now, j)).join('')}`, did: `Changed ${isMe(who) ? 'a time entry' : `${nameOf(all, who)}’s hours`} to ${span(worked(now.times[t.id]))}, ${short(dayOf(is.starts))}`, made: shows('times', { id: me().boss ? who : undefined, day: dayOf(is.starts) }) }
}

/** They were clocked in and seem to have gone home without clocking out. When that was is for them to say. */
const forgotten = (all: All, t: Time, how: string) => no(`They have been clocked in ${t.job_id ? `to ${jobNamed(all, t.job_id)} ` : ''}since ${timeOf(t.starts)} on ${on(dayOf(t.starts))}. Ask when they finished, and ${how}.`)
/** When they stopped, and the break they had. */
export function stopped(all: All, t: Time, x: Bag): { ends: Moment; break_mins: number } {
  const soon = Date.now() + 60_000
  const end = time(x.end, 'end')
  if (!end && leftOn(t.starts)) forgotten(all, t, 'give it as end')
  const ends = end ? endsAt(t.starts, end, soon) : new Date().toISOString()
  const mins = (Date.parse(ends) - Date.parse(t.starts)) / 60000
  if (end && mins <= 0) no(`${end} is before they clocked in, at ${timeOf(t.starts)} on ${on(dayOf(t.starts))}.`)
  if (Date.parse(ends) > soon) no(`${end} is still to come.`)
  const break_mins = number(x.break_mins, 'break_mins') ?? breakFor(mins / 60, usual().break_mins)
  if (break_mins > 0 && mins <= break_mins) no('The break is as long as the time worked.')
  return { ends, break_mins }
}

function startNow(x: Bag, d: Doing): Did {
  const all = d.all()
  const t = onNow(listOf(all, 'times'), me().id)
  if (t && leftOn(t.starts)) forgotten(all, t, 'stop that first, with end')
  const what = forWhat(all, x) ?? { job_id: job(all, undefined).id, kind: 'job' as const }
  const j = all.jobs[what.job_id ?? '']
  if (j && !isLive(j)) no(`${j.number} is ${STATUS[j.status].name.toLowerCase()}, so nobody can clock in to it until it is opened again.`)
  if (t && t.job_id === what.job_id && t.kind === what.kind) return { text: `They are clocked in to that already, since ${timeOf(t.starts)}.` }
  d.back(clockOn(what.job_id, what.kind))
  return { text: `Clocked in${j ? ` to ${jobNamed(all, j.id)}` : ''} at ${timeOf(new Date())}.${t ? ` They were clocked in to ${t.job_id ? jobNamed(all, t.job_id) : 'something else'}, which ended then.` : ''}`, did: `Clocked in${j ? ` to ${j.number}` : ''}`, made: j ? shows('job', { id: j.id }) : shows('home') }
}
function stopNow(x: Bag, d: Doing): Did {
  const all = d.all()
  const t = onNow(listOf(all, 'times'), me().id) ?? no('They are not clocked in to anything.')
  const is = stopped(all, t, x)
  d.back(clockOff({ ...is, note: text(x.note) ?? '' }))
  const now = d.all()
  const j = now.jobs[t.job_id ?? '']
  if (!now.times[t.id]) return { text: 'They had only just clocked in, so that was taken away again and nothing is down for it.', did: 'Clocked out' }
  return { text: `Clocked out: ${timeLine(now, now.times[t.id])}.${dayNow(now, me().id, dayOf(t.starts))}${j && isLive(j) ? ` ${j.number} is still ${STATUS[j.status].name}: cp_job says how it stands, if they have said.` : ''}`, did: `Clocked out, ${span(worked(now.times[t.id]))}`, made: shows('times', { id: me().boss ? me().id : undefined, day: dayOf(t.starts) }) }
}
function submit(x: Bag, d: Doing): Did {
  const all = d.all()
  const on_ = day(x.week, 'week') ?? day(x.day, 'day') ?? today()
  const times = listOf(all, 'times')
  const w = weekFor(times, me().id, on_)
  const some = w.times.filter((t) => t.ends && (t.state === 'open' || t.state === 'queried'))
  if (!some.length) no(`There is nothing to submit in the week of ${on(w.days[0].day)}: ${w.times.length ? 'all of it has been sent in' : 'no hours are down for it'}.`)
  d.back(sendWeek(on_))
  const odd = lookAt(w, all.people[me().id])
  return { text: `Submitted for approval: the week of ${on(w.days[0].day)}, ${many(some.length, 'entry', 'entries')}, ${span(total(some))}.${w.days[6].day >= today() ? ' The week is not over yet: the rest of it is sent in later.' : ''}${odd.length ? ` Their manager will see: ${odd.join('; ')}.` : ''}`, did: `Submitted ${span(total(some))} for approval`, made: shows('times', { day: w.days[0].day }) }
}
function approve(x: Bag, d: Doing): Did {
  const all = d.all()
  const ids = [...textsOf(x.ids), ...textsOf(x.id)]
  const times = listOf(all, 'times')
  let some: Time[]
  let odd: string[] = []
  if (ids.length) some = ids.map((id) => the(all, id, 'times', 'time entry'))
  else {
    const who = person(all, need(text(x.who), 'Say whose hours, or give the references of the entries.'), true)
    const week = day(x.week, 'week') ?? day(x.day, 'day')
    const sent = [...new Set(times.filter((t) => t.staff_id === who.id && t.state === 'sent').map((t) => weekFor(times, who.id, dayOf(t.starts)).days[0].day))].sort()
    if (!sent.length) no(`${who.name} has sent in nothing that is waiting to be approved.`)
    if (!week && sent.length > 1) no(`${who.name} has more than one week waiting: ${sent.map(on).join(', ')}. Say which, with week.`)
    const w = weekFor(times, who.id, week ?? sent[0])
    some = sentIn(w)
    odd = lookAt(w, all.people[who.id])
    if (!some.length) no(`Nothing of ${who.name}’s is waiting for the week of ${on(w.days[0].day)}. What is waiting is for the week of ${sent.map(on).join(', ')}.`)
  }
  some = some.filter((t) => t.ends && t.state !== 'agreed')
  if (!some.length) no('That has been approved already, or is still going on.')
  d.back(agreeAll(some))
  const whose = [...new Set(some.map((t) => t.staff_id))]
  return { text: `Approved: ${many(some.length, 'entry', 'entries')}, ${span(total(some))}, ${namesOf(all, whose)}, from ${on(some.map((t) => dayOf(t.starts)).sort()[0])}.${odd.length ? ` Worth a look: ${odd.join('; ')}.` : ''}`, did: `Approved ${span(total(some))} for ${namesOf(all, whose)}`, made: shows('times', { id: whose[0], day: dayOf(some[0].starts) }) }
}

export function hours(x: Bag, d: Doing): Did {
  const boss = me().boss
  const todo = need(oneOf(x.do, boss ? (['add', 'change', 'remove', 'start', 'stop', 'approve', 'query'] as const) : (['add', 'change', 'remove', 'start', 'stop', 'submit'] as const), 'do'), 'Say what to do.')
  if (!boss && text(x.who) && person(d.all(), x.who).id !== me().id) no('They can only put in their own hours.')
  switch (todo) {
    case 'add': return addHours(x, d)
    case 'change': return changeHours(x, d)
    case 'start': return startNow(x, d)
    case 'stop': return stopNow(x, d)
    case 'submit': return submit(x, d)
    case 'approve': return approve(x, d)
  }
  const all = d.all()
  const t = the(all, x.id, 'times', 'time entry')
  if (todo === 'query') {
    const query = need(text(x.note), 'Say what to ask, in note.')
    if (!t.ends) no('That one is still going on.')
    set('times', t.id, { state: 'queried', query })
    d.back(() => set('times', t.id, { state: t.state, query: t.query }))
    return { text: `${nameOf(all, t.staff_id)} has been asked about ${timeLine(all, t)}: "${query}"`, did: `Asked ${nameOf(all, t.staff_id)} about ${short(dayOf(t.starts))}`, made: shows('times', { id: t.staff_id, day: dayOf(t.starts) }) }
  }
  mayChange(t)
  del('times', t.id)
  d.back(() => void add('times', t))
  const now = d.all()
  return { text: `Taken out: ${timeLine(all, t, true)}.${dayNow(now, t.staff_id, dayOf(t.starts))}${charged(all, now, t.job_id)}`, did: `Took out ${isMe(t.staff_id) ? '' : `${nameOf(all, t.staff_id)}’s `}${span(worked(t))}, ${short(dayOf(t.starts))}`, made: shows('times', { id: boss ? t.staff_id : undefined, day: dayOf(t.starts) }) }
}

// ── time off ──

const KINDS: LeaveKind[] = ['holiday', 'sick', 'unpaid', 'family', 'compassionate', 'appointment', 'other']
const daysIn = (all: All, l: Parameters<typeof comesTo>[0], who: ID) => comesTo(l, all.people[who] ?? { days: choicesNow().day.days }, choicesNow())
/** What there is to weigh up before somebody is given the time. */
function weigh(all: All, l: Leave): string[] {
  const { visits, off, over } = wayOf(l)
  return [
    visits.length ? `${hasOr(all, l.staff_id)} ${many(visits.length, 'visit')} then: ${visits.slice(0, 5).map((v) => `${ref(all, 'visits', v.id)} ${on(dayOf(v.starts))} ${v.job_id ? jobNamed(all, v.job_id) : v.title}`).join(', ')}` : '',
    off.length ? `${namesOf(all, off)} ${off.length === 1 ? 'is' : 'are'} off then as well` : '',
    over > 0 ? `it is ${daysSaid(over)} more holiday than ${isMe(l.staff_id) ? 'they have' : `${nameOf(all, l.staff_id)} has`} left` : '',
  ].filter(Boolean)
}
export function leave(x: Bag, d: Doing): Did {
  const boss = me().boss
  const all = d.all()
  const todo = need(oneOf(x.do, boss ? (['add', 'approve', 'decline', 'cancel'] as const) : (['ask', 'cancel'] as const), 'do'), 'Say what to do.')
  if (todo === 'add' || todo === 'ask') {
    const who = boss ? person(all, x.who).id : me().id
    const kind = oneOf(x.kind, KINDS, 'kind') ?? 'holiday'
    const from = need(day(x.from, 'from'), 'Say the first day off.')
    const to = day(x.to, 'to') ?? from
    if (to < from) no('to is before from.')
    if (daysBetween(from, to) > 366) no('Leave can be up to a year long. Put the rest in as a second one.')
    const half = oneOf(x.half, ['first', 'last', 'both', 'morning', 'afternoon'] as const, 'half')
    const one = from === to
    const ill = kind === 'sick'
    // which half of the day it is has no place of its own, so that is written down with it
    const which = one && (half === 'morning' || half === 'afternoon') ? `Off in the ${half}` : ''
    const row = { kind, from_on: from, to_on: to, from_half: !!half && (one || half === 'first' || half === 'both'), to_half: !!half && !one && !ill && (half === 'last' || half === 'both'), note: [which, text(x.note)].filter(Boolean).join('. ') }
    const clash = listOf(all, 'leave').find((l) => l.staff_id === who && (l.state === 'agreed' || l.state === 'asked') && l.from_on <= to && l.to_on >= from && (!ill || l.kind === 'sick'))
    if (clash) no(`There is leave down for ${isMe(who) ? 'them' : nameOf(all, who)} then already: ${leaveLine(all, clash, daysIn(all, clash, who))}.`)
    const n = daysIn(all, { ...row, state: 'asked', days: null }, who)
    if (!n && kind === 'holiday') no(`None of that is a day that ${isMe(who) ? 'they work' : `${nameOf(all, who)} works`}.`)
    const way = weigh(all, { ...row, id: '', staff_id: who } as Leave)
    if (boss && !ill) unless(x, way)
    const id = add('leave', { staff_id: who, ...row, file_id: null, state: boss || ill ? 'agreed' : 'asked', ...(boss ? { days: n } : {}) })
    d.back(() => (boss ? del('leave', id) : set('leave', id, { state: 'cancelled' })))
    const now = d.all()
    return {
      text: `${boss ? 'Put down' : ill ? 'Reported' : 'Asked for'}: ${leaveLine(now, now.leave[id], n)}.${way.length && (!boss || ill) ? ` ${capital(way.join('; '))}.` : ''}${boss || ill ? '' : ' Their manager has been told.'}`,
      did: `${boss ? `Put down time off for ${isMe(who) ? 'yourself' : nameOf(all, who)}` : ill ? 'Reported sickness' : `Requested ${daysSaid(n)} off`}, from ${short(from)}`, made: shows('leave'),
    }
  }
  const l = the(all, x.id, 'leave', 'leave')
  const line = (a: All) => leaveLine(a, a.leave[l.id], daysIn(a, a.leave[l.id], l.staff_id))
  if (todo === 'cancel') {
    if (l.state === 'cancelled' || l.state === 'declined') no('That has been cancelled or declined already.')
    if (!boss && l.state === 'agreed' && l.kind !== 'sick' && l.from_on <= today()) no('That has begun, so only their manager can cancel it. Offer the words of a message to them.')
    set('leave', l.id, { state: 'cancelled' })
    d.back(() => set('leave', l.id, boss ? { state: l.state, days: l.days, reply: l.reply } : { state: l.kind === 'sick' ? 'agreed' : 'asked' }))
    return { text: `Cancelled: ${line(d.all())}.`, did: `Cancelled time off${isMe(l.staff_id) ? '' : ` for ${nameOf(all, l.staff_id)}`}, ${short(l.from_on)}`, made: shows('leave') }
  }
  if (l.state !== 'asked') no(`That is not waiting for an answer: ${line(all)}.`)
  const yes_ = todo === 'approve'
  if (yes_) unless(x, weigh(all, l))
  d.back(decideLeave(l, yes_, text(x.reply) ?? text(x.note) ?? ''))
  return { text: `${yes_ ? 'Approved' : 'Declined'}, and ${nameOf(all, l.staff_id)} has been told: ${line(d.all())}.`, did: `${yes_ ? 'Approved' : 'Declined'} time off for ${nameOf(all, l.staff_id)}, ${short(l.from_on)}`, made: shows('leave') }
}
