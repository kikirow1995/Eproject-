// The things people do that take more than one change: clocking on, wrapping a job up, sending a week in.

import { addDays, at, dayOf, daysBetween, lastOn, meets, range, timeOf, today, weekOf } from '../model/when'
import type { Alert, Day, ID, Job, Leave, LeaveKind, Outcome, Status, Tables, Time, TimeKind, Visit } from '../model/types'
import { daysOfWork } from '../model/holidays'
import { asItStood, goesAhead, nextVisit } from '../model/jobs'
import { balance, covers, inTheWay, workingDays } from '../model/leave'
import { type Turn, turnId } from '../model/todos'
import { GOES_BY, goingBy, lastChange } from './rules'
import { add, change, choicesNow, del, listOf, set, useCp } from './store'

const all = () => useCp.getState().all
const me = () => useCp.getState().me.id

/** What somebody is clocked on to now, if anything. */
export const onNow = (times: Time[], who: ID): Time | undefined => times.find((t) => t.staff_id === who && !t.ends)
export const useOn = (who?: ID): Time | undefined => useCp((s) => onNow(listOf(s.all, 'times'), who ?? s.me.id))

/** Clock on. Whatever they were on before stops at the same moment. */
export function clockOn(job: ID | null, kind: TimeKind = job ? 'job' : 'yard'): /** The way back to whatever they were on before. */ () => void {
  const now = new Date().toISOString()
  const was = onNow(listOf(all(), 'times'), me())
  if (was && was.job_id === job && was.kind === kind) return () => undefined
  if (was) stopTime(was, now)
  const id = add('times', { staff_id: me(), job_id: job, kind, starts: now, ends: null })
  return () => {
    const t = all().times[id]
    // they have clocked out of it since, or gone on to something else
    if (!t || t.ends) return
    del('times', id)
    if (was && all().times[was.id]) set('times', was.id, { ends: null })
    else if (was) add('times', was)
  }
}
function stopTime(t: Time, now: string, more: Partial<Time> = {}): void {
  // pressed on and straight off again: it was not meant
  if (!more.outcome && Date.parse(now) - Date.parse(t.starts) < 60000) return del('times', t.id)
  set('times', t.id, { ends: now, ...more })
}
/** Clock off. What comes back has them clocked on again from when they were, unless they are on to something else by then. */
export function clockOff(more: { note?: string; break_mins?: number; ends?: string } = {}): () => void {
  const was = onNow(listOf(all(), 'times'), me())
  if (!was) return () => undefined
  stopTime(was, more.ends ?? new Date().toISOString(), { outcome: null, note: more.note ?? '', break_mins: more.break_mins ?? 0 })
  return () => {
    if (onNow(listOf(all(), 'times'), was.staff_id)) return
    if (all().times[was.id]) set('times', was.id, { ends: null, note: was.note, break_mins: was.break_mins })
    else add('times', was)
  }
}
/** Say how a job stands, with or without having clocked on to it. What comes back undoes it: they are clocked on again, unless they are on to something else by then. */
export function wrapUp(job: Job, outcome: Outcome, note: string, more: { ends?: string; break_mins?: number; ticked?: string[] } = {}): () => void {
  const on = onNow(listOf(all(), 'times'), me())
  const t = on?.job_id === job.id ? on : undefined
  const words = note.trim()
  const text = [words, more.ticked?.length ? `Completed: ${more.ticked.join(' · ')}` : ''].filter(Boolean).join('\n')
  const noted = text ? add('notes', { job_id: job.id, text, outcome }) : undefined
  if (t) stopTime(t, more.ends ?? new Date().toISOString(), { outcome, note: words, break_mins: more.break_mins ?? 0 })
  else if (job.status !== outcome) set('jobs', job.id, { status: outcome })
  return () => {
    if (noted && all().notes[noted]) del('notes', noted)
    if (t && all().times[t.id]) set('times', t.id, onNow(listOf(all(), 'times'), t.staff_id) ? { outcome: null } : { ends: null, outcome: null, note: t.note, break_mins: t.break_mins })
    const is = all().jobs[job.id]
    // somebody who works there can only say how it stands. The dates that go with that are for the account to put right
    if (is && is.status !== job.status) set('jobs', job.id, useCp.getState().me.boss ? asItStood(job) : { status: job.status })
  }
}

/**
 * Delete something that others may go by: a client or a certificate, which its link with EProject goes by, a file, which a certificate or a
 * supplier invoice may be, or an invoice, which materials came on. They let go of it as it goes, so what comes back puts it in again and
 * gives it back to each of them. Without that a client would not be kept the same in EProject any more, and a file that is nobody's is
 * cleared away by the account after a while.
 */
export function takeOut<T extends keyof typeof GOES_BY>(t: T, row: Tables[T]): () => void {
  const by = goingBy(all(), t, row.id)
  // what only the creator can see about a client goes with them
  const own = t === 'clients' ? all().client_notes[row.id] : undefined
  del(t, row.id)
  return () => {
    add(t, row)
    if (own) add('client_notes', own)
    // one that has been given something else since is left with that
    for (const x of by) if ((all()[x.t][x.id] as unknown as Record<string, unknown> | undefined)?.[x.box] === null) set(x.t, x.id, { [x.box]: row.id })
  }
}
// ── tasks ──

/** Say of a task that it is done, or that it is not. What comes back takes that back. On a private one it is whoever says so who has done it. */
export function answer(t: Turn, said: 'done' | 'not', note = ''): () => void {
  const id = t.done?.id ?? turnId('done', t.todo, t.who, t.due)
  const who = t.todo.private ? useCp.getState().me.id : t.who
  if (t.done) set('dones', id, { said, note, ...(who === t.done.staff_id ? {} : { staff_id: who }) })
  else add('dones', { id, todo_id: t.todo.id, staff_id: who, due_on: t.due, said, note })
  return () => (t.done ? set('dones', id, { said: t.done.said, note: t.done.note }) : del('dones', id))
}
/** Sign one off, send it back, or take back whichever it was. */
export function pass(t: Turn, passed: boolean | null, reply = ''): void {
  const id = t.pass?.id ?? turnId('pass', t.todo, t.who, t.due)
  if (passed === null) return del('passes', id)
  if (t.pass) set('passes', id, { passed, reply })
  else add('passes', { id, todo_id: t.todo.id, staff_id: t.who, due_on: t.done?.due_on ?? t.due, passed, reply })
}
/** As it was before it was signed off, or sent back, just now. */
export const unpass = (t: Turn) => (): void => (t.pass ? set('passes', t.pass.id, { passed: t.pass.passed, reply: t.pass.reply }) : pass(t, null))

/** Delete a job and what is on it. What a supplier has charged is kept, so the scans of that are taken off the job first: they would go with it. */
export function deleteJob(id: ID): void {
  const { bills, files } = all()
  for (const page of Object.values(bills).flatMap((b) => [b.file_id, ...b.pages])) if (page && files[page]?.job_id === id) set('files', page, { job_id: null, hidden: true })
  del('jobs', id)
}

/**
 * Give a job another status. One that will not go ahead, or is not scheduled any more, takes what is still to come of it out of
 * the calendar, as somebody would turn up to it otherwise. What comes back says how many visits those were, and has the way back.
 */
export function setStatus(j: Job, status: Status): { gone: number; back: () => void } {
  const now = new Date().toISOString()
  // the soonest first: a customer who had agreed a day is given that of the first one that is put back
  const gone = status === 'new' || status === 'cancelled' ? listOf(all(), 'visits').filter((v) => v.job_id === j.id && v.starts > now).sort((a, b) => (a.starts < b.starts ? -1 : 1)) : []
  set('jobs', j.id, { status })
  for (const v of gone) del('visits', v.id)
  return {
    gone: gone.length,
    // the visits first: a job that is not scheduled becomes so with the first of them, whatever it was before
    back: () => {
      for (const v of gone) add('visits', v)
      set('jobs', j.id, asItStood(j))
    },
  }
}

/** Send in everything from a week that has not been. What comes back takes it back again; one that had been queried stays sent, as the question went with the sending of it. */
export function sendWeek(day: Day): () => void {
  const days = new Set(weekOf(day))
  const mine = listOf(all(), 'times').filter((t) => t.staff_id === me() && t.ends && days.has(dayOf(t.starts)) && (t.state === 'open' || t.state === 'queried'))
  for (const t of mine) set('times', t.id, { state: 'sent' })
  return () => mine.filter((t) => t.state === 'open' && all().times[t.id]?.state === 'sent').forEach((t) => set('times', t.id, { state: 'open' }))
}
/** Approve them, at the hours that were read: whoever they are of may have changed them at the same moment, and nobody is paid for hours that were not seen. What comes back undoes it: each is again as it was, with any query that had been raised. */
export function agreeAll(times: Time[]): () => void {
  const some = times.filter((t) => t.ends && t.state !== 'agreed')
  for (const { id, starts, ends, break_mins } of some) set('times', id, { state: 'agreed', starts, ends, break_mins })
  return () => some.forEach(({ id, state, query }) => set('times', id, { state, query }))
}

/** The hours somebody usually works on a day. */
export function usual(who?: ID): { start: string; end: string; break_mins: number; days: number[] } {
  const p = all().people[who ?? me()]
  return p ? { start: p.day_start.slice(0, 5), end: p.day_end.slice(0, 5), break_mins: p.break_mins, days: p.days } : choicesNow().day
}

/** The day that is most likely meant for something new: today, or the next one that is worked once the hours of today are over. Somebody who works past midnight still has theirs to come. */
export function soonest(who?: ID): Day {
  const u = usual(who)
  return u.end > u.start && timeOf(new Date().toISOString()) >= u.end ? daysOfWork(today(), 2, u.days, choicesNow())[1] : today()
}

/** A job that needs another visit is scheduled by one that is still to come, and so is one for today that is put in once its hours have begun. */
function comes(id: ID): void {
  const v = all().visits[id]
  if (v?.job_id && v.ends > new Date().toISOString() && all().jobs[v.job_id]?.status === 'unfinished') set('jobs', v.job_id, { status: 'booked' })
}
/** Book people in for a job, or for something else. */
export function book(v: Partial<Visit> & { starts: string; ends: string; staff: ID[] }): ID {
  const id = add('visits', { kind: v.job_id ? 'job' : 'other', ...v })
  comes(id)
  return id
}
/**
 * A job as it stood before something in the calendar changed that: one that needs a visit is scheduled by the first that is still to come,
 * and stays so when that is taken back. One that somebody has started on in the meantime, or finished, stays as they have it. `who`: whoever
 * it was for. A visit puts them on the job, where they see all of it, so they are taken off again, but for anybody who has another visit
 * there or has been to it.
 */
function standAgain(j?: Job, who: ID[] = []): void {
  const is = j && all().jobs[j.id]
  if (!j || !is) return
  const there = (s: ID) => listOf(all(), 'visits').some((v) => v.job_id === j.id && v.staff.includes(s)) || listOf(all(), 'times').some((t) => t.job_id === j.id && t.staff_id === s)
  const staff = is.staff.filter((s) => j.staff.includes(s) || !who.includes(s) || there(s))
  const row: Partial<Job> = {
    ...(is.status !== j.status && (is.status === 'booked' || is.status === 'unfinished' || is.status === 'new') ? asItStood(j) : {}),
    ...(staff.length < is.staff.length ? { staff } : {}),
  }
  if (Object.keys(row).length) set('jobs', j.id, row)
}
/** Take out of the calendar what has just been put in. `j`: the job it was for, as it stood before then. */
export function unbook(ids: ID[], j?: Job): void {
  const who = ids.flatMap((id) => all().visits[id]?.staff ?? [])
  for (const id of ids) del('visits', id)
  standAgain(j, who)
}
/** Change something in the calendar. What comes back puts it as it was. */
export function changeVisit(v: Visit, row: Partial<Visit>): () => void {
  const j = v.job_id ? all().jobs[v.job_id] : undefined
  const back = change('visits', v.id, row)
  // one that was over, and is now for today
  if (v.ends <= new Date().toISOString()) comes(v.id)
  return () => {
    back()
    standAgain(j, row.staff)
  }
}
/** Take something out of the calendar. A job that is scheduled and has nothing more to come has to be scheduled again, however often somebody has been to it: as one that needs another visit, if it did before. What comes back puts it back in. */
export function removeVisit(v: Visit): () => void {
  const j = v.job_id ? all().jobs[v.job_id] : undefined
  del('visits', v.id)
  const is = j && all().jobs[j.id]
  if (is?.status === 'booked' && !nextVisit(listOf(all(), 'visits'), is.id)) set('jobs', is.id, is.returns || lastChange(all(), is)?.was === 'unfinished' ? { status: 'unfinished', returns: is.returns - 1 } : { status: 'new' })
  return () => {
    add('visits', v)
    standAgain(j)
  }
}
/** When something in the calendar would be on another day: at the same times, whatever the clocks have done in between, or from another time and as long as it was. */
export function movedTo(v: Visit, day: Day, start?: string): { starts: string; ends: string } {
  const starts = at(day, start ?? timeOf(v.starts))
  return { starts, ends: start && start !== timeOf(v.starts) ? new Date(Date.parse(starts) + Date.parse(v.ends) - Date.parse(v.starts)).toISOString() : at(addDays(day, daysBetween(dayOf(v.starts), dayOf(v.ends))), timeOf(v.ends)) }
}
export const move = (v: Visit, day: Day, start?: string, staff?: ID[]): (() => void) => changeVisit(v, { ...movedTo(v, day, start), ...(staff ? { staff } : {}) })
export interface Clash {
  staff: ID
  /** After "Sam is …" */
  why: string
  /** They are off, for the whole of a day or for half of one. */
  off?: 'whole' | 'half'
}
const OFF: Partial<Record<LeaveKind, string>> = { sick: 'off sick', holiday: 'on holiday' }
/** Anybody booked somewhere else at the same time, or off. */
export function clashes(who: ID[], starts: string, ends: string, not?: ID): Clash[] {
  const a = all()
  const out: Clash[] = []
  const [from, to] = [dayOf(starts), lastOn(starts, ends)]
  for (const s of who) {
    const v = listOf(a, 'visits').find((x) => x.id !== not && x.staff.includes(s) && meets(x, { starts, ends }) && goesAhead(x, a.jobs))
    if (v) out.push({ staff: s, why: v.job_id ? `already scheduled on ${a.jobs[v.job_id]?.number ?? 'another job'}` : `already scheduled for ${v.title || 'another appointment'}` })
    const leave = listOf(a, 'leave').filter((x) => x.staff_id === s && x.from_on <= to && x.to_on >= from)
    const off = leave.filter((x) => x.state === 'agreed').flatMap((l) => range(l.from_on < from ? from : l.from_on, l.to_on > to ? to : l.to_on).map((d) => ({ l, much: covers(l, d)! }))).sort((x, y) => Number(x.much === 'half') - Number(y.much === 'half'))[0]
    if (off) out.push({ staff: s, off: off.much, why: off.much === 'half' ? 'off for half of the day' : (OFF[off.l.kind] ?? 'on leave') })
    else if (leave.some((x) => x.state === 'asked')) out.push({ staff: s, why: 'waiting for a leave request to be approved' })
  }
  return out
}

/**
 * Say yes or no to time off. The days are settled as it is agreed, so that they stay what they were agreed as, and what they were counted from
 * goes with them: whoever asked may have changed the dates at the same moment, and what is agreed to is what was read. What comes back undoes it.
 */
export function decideLeave(l: Leave, yes: boolean, reply = ''): () => void {
  const p = all().people[l.staff_id]
  const { state, days, reply: said, kind, from_on, to_on, from_half, to_half } = l
  readAbout((a) => a.ref === l.id)
  set('leave', l.id, { state: yes ? 'agreed' : 'declined', reply, ...(yes ? { kind, from_on, to_on, from_half, to_half, days: workingDays(l, p ?? { days: choicesNow().day.days }, choicesNow()) } : {}) })
  return () => set('leave', l.id, { state, days, reply: said })
}
/** What is in the way of saying yes to it. */
export const wayOf = (l: Leave) => inTheWay(l, listOf(all(), 'visits').filter((v) => goesAhead(v, all().jobs)), listOf(all(), 'leave'), all().people[l.staff_id], choicesNow())
export const balanceOf = (who: ID, day = today()) => balance(all().people[who], listOf(all(), 'leave').filter((l) => l.staff_id === who), choicesNow(), day, today())

/** They have read a notice or a paper. What comes back says that they have not, after all. */
export function sawIt(what: ID): () => void {
  if (listOf(all(), 'seen').some((s) => s.what === what && s.staff_id === me())) return () => undefined
  const id = add('seen', { what, staff_id: me() })
  return () => del('seen', id)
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
