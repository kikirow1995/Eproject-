// The things people do that take more than one change: clocking on, wrapping a job up, sending a week in.

import { minutes, addDays, at, clock, dayOf, today, weekOf } from '../model/when'
import type { Alert, Day, ID, Job, Leave, Outcome, Time, TimeKind, Visit } from '../model/types'
import { balance, workingDays } from '../model/leave'
import { add, choicesNow, del, listOf, set, useCp } from './store'

const all = () => useCp.getState().all
const me = () => useCp.getState().me.id

/** What somebody is clocked on to now, if anything. */
export const onNow = (times: Time[], who: ID): Time | undefined => times.find((t) => t.staff_id === who && !t.ends)
export const useOn = (who?: ID): Time | undefined => useCp((s) => onNow(listOf(s.all, 'times'), who ?? s.me.id))

/** Clock on. Whatever they were on before stops at the same moment. */
export function clockOn(job: ID | null, kind: TimeKind = job ? 'job' : 'yard'): void {
  const now = new Date().toISOString()
  const was = onNow(listOf(all(), 'times'), me())
  if (was && was.job_id === job && was.kind === kind) return
  if (was) stopTime(was, now)
  add('times', { staff_id: me(), job_id: job, kind, starts: now, ends: null })
}
function stopTime(t: Time, now: string, more: Partial<Time> = {}): void {
  // pressed on and straight off again: it was not meant
  if (!more.outcome && Date.parse(now) - Date.parse(t.starts) < 60000) return del('times', t.id)
  set('times', t.id, { ends: now, ...more })
}
/** Clock off. With an outcome, that says how the job stands as well. */
export function clockOff(more: { outcome?: Outcome | null; note?: string; break_mins?: number; ends?: string } = {}): void {
  const was = onNow(listOf(all(), 'times'), me())
  if (was) stopTime(was, more.ends ?? new Date().toISOString(), { outcome: more.outcome ?? null, note: more.note ?? '', break_mins: more.break_mins ?? 0 })
}
/** Say how a job stands, with or without having clocked on to it. */
export function wrapUp(job: Job, outcome: Outcome, note: string, more: { ends?: string; break_mins?: number; ticked?: string[] } = {}): void {
  const t = onNow(listOf(all(), 'times'), me())
  const words = note.trim()
  const text = [words, more.ticked?.length ? `Completed: ${more.ticked.join(' · ')}` : ''].filter(Boolean).join('\n')
  if (text) add('notes', { job_id: job.id, text, outcome })
  if (t?.job_id === job.id) stopTime(t, more.ends ?? new Date().toISOString(), { outcome, note: words, break_mins: more.break_mins ?? 0 })
  else if (job.status !== outcome) set('jobs', job.id, { status: outcome })
}

/** Send in everything from a week that has not been. */
export function sendWeek(day: Day): number {
  const days = new Set(weekOf(day))
  const mine = listOf(all(), 'times').filter((t) => t.staff_id === me() && t.ends && days.has(dayOf(t.starts)) && (t.state === 'open' || t.state === 'queried'))
  for (const t of mine) set('times', t.id, { state: 'sent' })
  return mine.length
}
export function agreeAll(times: Time[]): void {
  for (const t of times) if (t.ends && t.state !== 'agreed') set('times', t.id, { state: 'agreed' })
}

/** The hours somebody usually works on a day. */
export function usual(who?: ID): { start: string; end: string; break_mins: number; days: number[] } {
  const p = all().people[who ?? me()]
  return p ? { start: p.day_start.slice(0, 5), end: p.day_end.slice(0, 5), break_mins: p.break_mins, days: p.days } : choicesNow().day
}

/** Book people in for a job, or for something else. */
export function book(v: Partial<Visit> & { starts: string; ends: string; staff: ID[] }): ID {
  return add('visits', { kind: v.job_id ? 'job' : 'other', ...v })
}
/** Move something in the calendar to another day or time, as long as it was. */
export function move(v: Visit, day: Day, start?: string, staff?: ID[]): void {
  const long = Date.parse(v.ends) - Date.parse(v.starts)
  const starts = at(day, start ?? clock(minutes(new Date(v.starts).toTimeString().slice(0, 5))))
  set('visits', v.id, { starts, ends: new Date(Date.parse(starts) + long).toISOString(), ...(staff ? { staff } : {}) })
}
/** Anybody booked somewhere else at the same time, or off. */
export function clashes(who: ID[], starts: string, ends: string, not?: ID): { staff: ID; why: string }[] {
  const a = all()
  const out: { staff: ID; why: string }[] = []
  for (const s of who) {
    const v = listOf(a, 'visits').find((x) => x.id !== not && x.staff.includes(s) && x.starts < ends && x.ends > starts && !x.all_day)
    if (v) out.push({ staff: s, why: v.job_id ? `already scheduled on ${a.jobs[v.job_id]?.number ?? 'another job'}` : `already scheduled for ${v.title || 'another appointment'}` })
    const l = listOf(a, 'leave').find((x) => x.staff_id === s && x.state === 'agreed' && x.from_on <= dayOf(ends) && x.to_on >= dayOf(starts))
    if (l) out.push({ staff: s, why: l.kind === 'sick' ? 'off sick' : 'on holiday' })
  }
  return out
}

/** Say yes or no to time off. The days are settled as it is agreed, so that they stay what they were agreed as. */
export function decideLeave(l: Leave, yes: boolean, reply = ''): void {
  const p = all().people[l.staff_id]
  readAbout((a) => a.ref === l.id)
  set('leave', l.id, { state: yes ? 'agreed' : 'declined', reply, ...(yes ? { days: workingDays(l, p ?? { days: choicesNow().day.days }, choicesNow()) } : {}) })
}
export const balanceOf = (who: ID, day = today()) => balance(all().people[who], listOf(all(), 'leave').filter((l) => l.staff_id === who), choicesNow(), day)

/** They have read a notice or a paper. */
export function sawIt(what: ID): void {
  if (!listOf(all(), 'seen').some((s) => s.what === what && s.staff_id === me())) add('seen', { what, staff_id: me() })
}
export function readAlerts(ids?: ID[]): void {
  const now = new Date().toISOString()
  for (const a of listOf(all(), 'alerts')) if (!a.read_at && (!ids || ids.includes(a.id))) set('alerts', a.id, { read_at: now })
}
/** Somebody is looking at what they were told about, so it is not news to them any more. */
export function readAbout(fits: (a: Alert) => boolean): void {
  const ids = listOf(all(), 'alerts').filter((a) => !a.read_at && fits(a)).map((a) => a.id)
  if (ids.length) readAlerts(ids)
}
export { addDays }
