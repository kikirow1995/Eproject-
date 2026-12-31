// How everybody has done between two dates, worked out from what is on the device. For real the database does
// this (cp_measures), as only it can see everything; this is the same sum, for the demo and for the creator. The
// rules test puts the two side by side.

import { worthOf } from './charge'
import type { All, Cert, Day, Filed, ID, Job, Measure, Metric, Review, Time } from './types'
import { dayOf } from './when'

/** Something made of a whole table, kept for as long as nothing in it changes: there may be a year of weeks to measure from the same rows. */
export function once<T extends object, R>(what: (rows: T[]) => R): (table: Record<ID, T>) => R {
  const had = new WeakMap<object, { is: R }>()
  return (table) => {
    let x = had.get(table)
    if (!x) had.set(table, (x = { is: what(Object.values(table)) }))
    return x.is
  }
}
/** Looked up by the day they count for, and not looked for: after ten years there are five hundred weeks to look at, in twenty-five thousand rows. */
function byDay<T extends { day: Day }>(rows: T[]): (from: Day, to: Day) => T[] {
  const on = new Map<Day, T[]>()
  for (const r of rows) (on.get(r.day) ?? on.set(r.day, []).get(r.day)!).push(r)
  const days = [...on.keys()].sort()
  return (from, to) => {
    let [i, end] = [0, days.length]
    while (i < end) {
      const mid = (i + end) >> 1
      if (days[mid] < from) i = mid + 1
      else end = mid
    }
    const out: T[] = []
    for (; i < days.length && days[i] <= to; i++) out.push(...on.get(days[i])!)
    return out
  }
}
const doneIn = once((jobs: Job[]) => byDay(jobs.filter((j) => (j.status === 'finished' || j.status === 'closed') && j.finished_at).map((j) => ({ j, day: dayOf(j.finished_at!) }))))
const hoursIn = once((times: Time[]) => {
  const rows = times.filter((t) => t.ends).map((t) => ({ who: t.staff_id, kind: t.kind, job: t.job_id, day: dayOf(t.starts), n: (Date.parse(t.ends!) - Date.parse(t.starts)) / 3600000 - t.break_mins / 60 }))
  const by = new Map<ID, typeof rows>()
  for (const r of rows) if (r.job) (by.get(r.job) ?? by.set(r.job, []).get(r.job)!).push(r)
  return { on: byDay(rows.filter((r) => r.kind === 'job')), by }
})
const issuedIn = once((certs: Cert[]) => byDay(certs.filter((x) => x.issued_on).map((x) => ({ who: x.by_id, n: 1, day: x.issued_on! }))))
const praiseIn = once((reviews: Review[]) => byDay(reviews.filter((r) => r.stars === 5).map((r) => ({ staff: r.staff, day: r.on_day }))))
const picturedIn = once((files: Filed[]) => {
  const has = (kind: Filed['kind']) => new Set(files.filter((f) => f.kind === kind && f.job_id).map((f) => f.job_id!))
  const after = has('after')
  return new Set([...has('before')].filter((id) => after.has(id)))
})

const kept = new WeakMap<All, Map<string, Measure[]>>()
export function measure(all: All, from: Day, to: Day): Measure[] {
  const mine = kept.get(all) ?? kept.set(all, new Map()).get(all)!
  const key = `${from}/${to}`
  return mine.get(key) ?? mine.set(key, work(all, from, to)).get(key)!
}

function work(all: All, from: Day, to: Day): Measure[] {
  const times = hoursIn(all.times)
  const pictured = picturedIn(all.files)
  const sums = new Map<ID | null, { n: number; pounds: number; first: number; dated: number; prompt: number; pictured: number }>()
  const sum = (who: ID | null) => sums.get(who) ?? sums.set(who, { n: 0, pounds: 0, first: 0, dated: 0, prompt: 0, pictured: 0 }).get(who)!
  sum(null)
  for (const { j, day } of doneIn(all.jobs)(from, to)) {
    const put = new Map<ID, number>()
    for (const t of times.by.get(j.id) ?? []) put.set(t.who, (put.get(t.who) ?? 0) + t.n)
    const staff = j.staff.length ? j.staff : j.finished_by ? [j.finished_by] : []
    const crew = put.size ? [...put].map(([id, h]) => [id, Math.max(0, h)] as const) : staff.map((id) => [id, 0] as const)
    if (!crew.length) continue
    const whole = crew.reduce((n, [, h]) => n + h, 0)
    const pence = worthOf(all, j.id) ?? 0
    const both = pictured.has(j.id)
    for (const [id, share] of [...crew.map(([id, h]) => [id, whole > 0 ? h / whole : 1 / crew.length] as const), [null, 1] as const]) {
      const s = sum(id)
      s.n++
      s.pounds += (share * pence) / 100
      if (!j.returns) s.first++
      if (j.due_on) {
        s.dated++
        if (day <= j.due_on) s.prompt++
      }
      if (both) s.pictured++
    }
  }
  const out: Measure[] = []
  const round = (n: number) => Math.round(n * 100) / 100
  const say = (staff_id: ID | null, metric: Metric, value: number, of: number) => out.push({ staff_id, metric, value: round(value), of })
  for (const [id, s] of sums) {
    say(id, 'jobs', s.n, s.n)
    say(id, 'value', s.pounds, s.n)
    say(id, 'first_time', s.n ? (100 * s.first) / s.n : 0, s.n)
    say(id, 'on_time', s.dated ? (100 * s.prompt) / s.dated : 0, s.dated)
    say(id, 'photos', s.n ? (100 * s.pictured) / s.n : 0, s.n)
  }
  const tally = (metric: Metric, rows: { who: ID | null; n: number }[], whole: number, of: boolean) => {
    const by = new Map<ID | null, number>([[null, whole]])
    for (const r of rows) if (r.who) by.set(r.who, (by.get(r.who) ?? 0) + r.n)
    for (const [id, n] of by) say(id, metric, n, of ? n : 0)
  }
  const worked = times.on(from, to)
  tally('hours', worked, worked.reduce((n, r) => n + r.n, 0), false)
  const certs = issuedIn(all.certs)(from, to)
  tally('certs', certs, certs.length, true)
  const praise = praiseIn(all.reviews)(from, to)
  tally('reviews', praise.flatMap((r) => r.staff.map((who) => ({ who, n: 1 }))), praise.filter((r) => r.staff.length).length, true)
  return out
}
