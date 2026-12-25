// How everybody has done between two dates, worked out from what is on the device. For real the database does
// this (cp_measures), as only it can see everything; this is the same sum, for the demo. The rules test puts
// the two side by side.

import type { All, Day, ID, Measure, Metric } from './types'
import { dayOf } from './when'

export function measure(all: All, from: Day, to: Day): Measure[] {
  const inside = (d: Day | null) => !!d && d >= from && d <= to
  const jobs = Object.values(all.jobs).filter((j) => (j.status === 'finished' || j.status === 'closed') && j.finished_at && inside(dayOf(j.finished_at)))
  const files = Object.values(all.files)
  const times = Object.values(all.times).filter((t) => t.ends)
  const hoursOf = (t: (typeof times)[number]) => (Date.parse(t.ends!) - Date.parse(t.starts)) / 3600000 - t.break_mins / 60
  const sums = new Map<ID | null, { n: number; pounds: number; first: number; dated: number; prompt: number; pictured: number }>()
  const sum = (who: ID | null) => sums.get(who) ?? sums.set(who, { n: 0, pounds: 0, first: 0, dated: 0, prompt: 0, pictured: 0 }).get(who)!
  sum(null)
  for (const j of jobs) {
    const put = new Map<ID, number>()
    for (const t of times) if (t.job_id === j.id) put.set(t.staff_id, (put.get(t.staff_id) ?? 0) + hoursOf(t))
    const staff = j.staff.length ? j.staff : j.finished_by ? [j.finished_by] : []
    const crew = put.size ? [...put].map(([id, h]) => [id, Math.max(0, h)] as const) : staff.map((id) => [id, 0] as const)
    if (!crew.length) continue
    const whole = crew.reduce((n, [, h]) => n + h, 0)
    const m = all.money[j.id]
    const pence = Number(m?.invoice_pence ?? m?.quote_pence ?? 0)
    const both = files.some((f) => f.job_id === j.id && f.kind === 'before') && files.some((f) => f.job_id === j.id && f.kind === 'after')
    for (const [id, share] of [...crew.map(([id, h]) => [id, whole > 0 ? h / whole : 1 / crew.length] as const), [null, 1] as const]) {
      const s = sum(id)
      s.n++
      s.pounds += (share * pence) / 100
      if (!j.returns) s.first++
      if (j.due_on) {
        s.dated++
        if (dayOf(j.finished_at!) <= j.due_on) s.prompt++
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
  const worked = times.filter((t) => t.kind === 'job' && inside(dayOf(t.starts))).map((t) => ({ who: t.staff_id, n: hoursOf(t) }))
  tally('hours', worked, worked.reduce((n, r) => n + r.n, 0), false)
  const certs = Object.values(all.certs).filter((x) => inside(x.issued_on))
  tally('certs', certs.map((x) => ({ who: x.by_id, n: 1 })), certs.length, true)
  const praise = Object.values(all.reviews).filter((r) => r.stars === 5 && inside(r.on_day))
  tally('reviews', praise.flatMap((r) => r.staff.map((who) => ({ who, n: 1 }))), praise.filter((r) => r.staff.length).length, true)
  return out
}
