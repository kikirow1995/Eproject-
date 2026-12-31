// Bonuses: what can be aimed for, over how long, and what reaching it pays. The database counts how
// everybody has done (cp_measures); what that comes to is worked out here, in one place, so that what the
// creator sees while changing a bonus is what the person will see, and what is paid.

import { isMany, pays, perDay, rowsOf, stands } from './checks'
import { atRate } from './money'
import { type Known, neededFor, type Turn } from './todos'
import type { Period } from './period'
import type { All, Answer, Bonus, Check, Count, ID, Measure, Metric, PaidBy, Span, Staff, Step, Target, Ticked } from './types'

export const METRICS: Record<Metric, { name: string; goal: string; many: string; one: string; about: string; /** The same, to the person it is about. */ mine: string; percent?: true; money?: true }> = {
  jobs: { name: 'Jobs completed', goal: 'jobs completed', many: 'jobs', one: 'job', about: 'Counts each completed job the employee worked on.', mine: 'Counts each completed job you worked on.' },
  value: { name: 'Value of completed jobs', goal: 'of completed work', many: 'pounds', one: 'pound', money: true, about: 'The value of each completed job, shared in proportion to the hours each employee recorded. Employees see a running total, from which the value of a job could be worked out.', mine: 'The value of completed jobs, shared in proportion to recorded hours.' },
  hours: { name: 'Hours on jobs', goal: 'hours on jobs', many: 'hours', one: 'hour', about: 'Hours recorded against jobs, excluding breaks.', mine: 'Hours you recorded against jobs, excluding breaks.' },
  first_time: { name: 'First-time completion', goal: 'of jobs completed first time', many: '%', one: '%', percent: true, about: 'The share of jobs completed without a return visit.', mine: 'The share of your jobs completed without a return visit.' },
  on_time: { name: 'Completed on time', goal: 'of jobs completed on time', many: '%', one: '%', percent: true, about: 'The share completed on or before the due date. Only jobs with a due date are counted.', mine: 'The share of your jobs completed on or before the due date.' },
  photos: { name: 'Before and after photos', goal: 'of jobs with before and after photos', many: '%', one: '%', percent: true, about: 'The share of completed jobs with both a before and an after photo.', mine: 'The share of your completed jobs with both a before and an after photo.' },
  certs: { name: 'Certificates issued', goal: 'certificates issued', many: 'certificates', one: 'certificate', about: 'Certificates issued in the employee’s name, by date of issue.', mine: 'Certificates issued in your name, by date of issue.' },
  reviews: { name: 'Five-star reviews', goal: 'five-star reviews', many: 'reviews', one: 'review', about: 'Five-star customer reviews you have recorded against the employee.', mine: 'Five-star customer reviews recorded for your jobs.' },
  count: { name: 'Custom measure', goal: '', many: '', one: '', about: 'A figure you enter yourself, for anything the system does not record.', mine: 'Recorded by your manager.' },
}
export const SPANS: Record<Span, { name: string; each: string }> = {
  week: { name: 'Week', each: 'every week' }, month: { name: 'Month', each: 'every month' }, quarter: { name: 'Quarter', each: 'every quarter' }, year: { name: 'Year', each: 'every year' },
}

export const PAID_BY: Record<PaidBy, string> = { wages: 'With wages', bank: 'Bank transfer', cash: 'Cash', voucher: 'Voucher', other: 'Other' }
/** How it is paid, in words: "With wages, last Friday of the month". The database says it the same way when it tells them. */
export const paidBy = (b: Pick<Bonus, 'paid_by' | 'paid_how'>): string => (b.paid_by === 'other' && b.paid_how ? b.paid_how : [PAID_BY[b.paid_by], b.paid_how].filter(Boolean).join(', '))
/** The same where there is only room for a word or two. */
export const paidShort = (b: Pick<Bonus, 'paid_by' | 'paid_how'>): string => (b.paid_by === 'other' && b.paid_how ? b.paid_how : PAID_BY[b.paid_by])

export { nextPeriod, type Period, periodOf } from './period'

/** Lowest first, with anything that is not a step left out. */
export const tidy = (steps: Step[]): Step[] =>
  steps
    .map((s) => ({ ...s, at: Number(s.at), pence: Math.round(Number(s.pence)) }))
    .filter((s) => Number.isFinite(s.at) && Number.isFinite(s.pence))
    .sort((a, b) => a.at - b.at)

export interface Result {
  value: number
  pence: number
  /** The highest step reached, or -1. */
  step: number
  /** The next one there is to reach. */
  next?: Step
  /** How far there is to go to it. */
  toGo: number
  /** Too few jobs for a percentage to mean anything yet. */
  tooFew: boolean
  /** With several measures: the most there is to earn. */
  most?: number
  /** Where some of them are done every day: how many have been signed off with each day counted by itself, out of how many. With so much for each day, the days that all of them have been. */
  days?: { met: number; of: number }
  /** Tasks that have to be signed off before it is paid, how many of them still have to be, and what they are holding back. */
  held?: { tasks: Turn[]; left: number; pence: number }
}

/** What a score is worth. */
export function worth(b: Pick<Bonus, 'pays' | 'per_pence' | 'at_least' | 'metric'>, raw: Step[], value: number, of = 0): Result {
  const steps = tidy(raw)
  const tooFew = !!METRICS[b.metric].percent && of < b.at_least
  let step = -1
  if (!tooFew && (value > 0 || !METRICS[b.metric].percent || of > 0)) steps.forEach((s, i) => value >= s.at && (step = i))
  const next = steps[step + 1]
  let pence = 0
  if (step >= 0) {
    if (b.pays === 'sum') pence = steps.slice(0, step + 1).reduce((n, s) => n + s.pence, 0)
    else if (b.pays === 'per') pence = steps[0].pence + atRate(Math.max(0, value - steps[0].at), b.per_pence)
    else pence = steps[step].pence
  }
  return { value, pence, step, next, toGo: next ? Math.max(0, next.at - value) : 0, tooFew }
}

export const stepsFor = (b: Bonus, who: string | null, targets: Target[]): Step[] => {
  const own = who && targets.find((t) => t.bonus_id === b.id && t.staff_id === who)
  return own && own.steps.length ? own.steps : b.steps
}
/** Whether somebody is in one. A bonus for every employee is not for the creator, who is only in the ones they have put themselves in. */
export const isFor = (b: Pick<Bonus, 'staff'>, s: Pick<Staff, 'id' | 'boss'>): boolean => (b.staff.length ? b.staff.includes(s.id) : !s.boss)
/** The creator's own: nobody else is in it. */
export const isOwn = (b: Pick<Bonus, 'staff'>, me: Pick<Staff, 'id' | 'boss'>): boolean => me.boss && b.staff.length === 1 && b.staff[0] === me.id

/** What a result is worked out from, besides what the database measured. */
export interface Marks {
  targets: Target[]
  counts: Count[]
  answers: Answer[]
  ticks: Ticked[]
  /** What the tasks that a bonus depends on, and the days that somebody is off, are worked out from. */
  known?: Known
}
const marked = new WeakMap<All, Marks>()
export function marksOf(all: All): Marks {
  let m = marked.get(all)
  if (!m) marked.set(all, (m = { targets: Object.values(all.targets), counts: Object.values(all.counts), answers: rowsOf(all.answers), ticks: rowsOf(all.ticks), known: all }))
  return m
}
/** How somebody has done at one bonus. Where there are tasks it depends on, nothing is paid until every one of theirs has been signed off. */
export function resultFor(b: Bonus, who: string, measures: Measure[], marks: Marks, p: Period): Result {
  const r = scored(b, who, measures, marks, p)
  const tasks = marks.known ? neededFor(marks.known, b, who, p.from, p.to) : []
  if (!tasks.length) return r
  const left = tasks.filter((t) => t.state !== 'met').length
  return { ...r, pence: left ? 0 : r.pence, held: { tasks, left, pence: r.pence } }
}
const counted = new WeakMap<Count[], Map<ID, Count[]>>()
/** Those of one scheme. There may be one for every toolbox talk that there has ever been. */
function countsFor(counts: Count[], b: ID): Count[] {
  let by = counted.get(counts)
  if (!by) {
    counted.set(counts, (by = new Map()))
    for (const c of counts) (by.get(c.bonus_id) ?? by.set(c.bonus_id, []).get(c.bonus_id)!).push(c)
  }
  return by.get(b) ?? []
}
/** The same by its targets or its measures alone: from what the database measured, anything counted by hand, and what has been ticked off. */
function scored(b: Bonus, who: string, measures: Measure[], marks: Marks, p: Period): Result {
  const { targets, counts } = marks
  if (isMany(b)) {
    const { met, pence, most, days } = pays(b, stands(b, who, p, measures, marks))
    const n = b.checks.length
    const extra = Number(b.steps[0]?.pence ?? 0)
    return { value: met, pence, step: met === n ? 0 : -1, toGo: n - met, tooFew: false, most, ...(days ? { days } : {}), ...(met < n && extra ? { next: { at: n, pence: extra } } : {}) }
  }
  const theirs = (c: Count) => c.on_day >= p.from && c.on_day <= p.to && (b.who === 'team' || c.staff_id === who)
  const byHand = countsFor(counts, b.id).filter(theirs).reduce((n, c) => n + Number(c.value), 0)
  const m = measures.find((x) => x.metric === b.metric && x.staff_id === (b.who === 'team' ? null : who))
  return worth(b, stepsFor(b, b.who === 'team' ? null : who, targets), (b.metric === 'count' ? 0 : Number(m?.value ?? 0)) + byHand, m?.of ?? 0)
}

/** The same with each day counted, where some of the measures are done every day: "12 of 21 days", or "34 of 64 completed" where there are several. */
export function scoreOf(b: Bonus, r: Pick<Result, 'value' | 'days'>): string {
  if (b.metric === 'count' && !b.unit && !isMany(b)) return String(r.value)
  if (!r.days) return amount(b, r.value)
  return `${r.days.met} of ${r.days.of} ${b.checks.length === 1 || perDay(b) ? (r.days.of === 1 ? 'day' : 'days') : 'completed'}`
}
/** As far as somebody has got, and no further: 94.6% is not shown as the 95% that they are still to reach. */
export const reached = (value: number, to = 1): number => Math.floor(value * to + 1e-6) / to
/** 14 jobs, £12,400, 92%, 3 toolbox talks, 2 of 5 measures. */
export function amount(b: Pick<Bonus, 'metric' | 'unit'> & { checks?: Check[] }, value: number): string {
  if (b.checks?.length) return `${value} of ${b.checks.length} ${b.checks.length === 1 ? 'measure' : 'measures'}`
  const m = METRICS[b.metric]
  const n = reached(value, 10)
  if (m.money) return `£${reached(value).toLocaleString('en-GB')}`
  if (m.percent) return `${reached(value)}%`
  return `${n.toLocaleString('en-GB')} ${b.metric === 'count' ? b.unit || 'recorded' : n === 1 ? m.one : m.many}`
}
/** What it is for, in a few words: "jobs finished". */
export const goalOf = (b: Pick<Bonus, 'metric' | 'unit'>): string => (b.metric === 'count' ? b.unit || 'recorded manually' : METRICS[b.metric].goal)

/** Some to start from, for a creator with none yet. */
export const READY_MADE: { name: string; about: string; bonus: Pick<Bonus, 'name' | 'metric' | 'period' | 'who' | 'steps' | 'pays' | 'per_pence' | 'at_least' | 'unit' | 'icon' | 'note'> }[] = [
  { name: 'Jobs completed', about: 'Three monthly targets', bonus: { name: 'Jobs completed', metric: 'jobs', period: 'month', who: 'each', steps: [{ at: 12, pence: 5000 }, { at: 16, pence: 10000 }, { at: 20, pence: 17500 }], pays: 'top', per_pence: 0, at_least: 0, unit: '', icon: 'job', note: '' } },
  { name: 'First-time completion', about: 'Rewards work completed without a return visit', bonus: { name: 'First-time completion', metric: 'first_time', period: 'month', who: 'each', steps: [{ at: 85, pence: 4000 }, { at: 95, pence: 8000 }], pays: 'top', per_pence: 0, at_least: 5, unit: '', icon: 'target', note: 'Applies once five jobs have been completed in the month.' } },
  { name: 'Five-star reviews', about: 'A set amount for each review', bonus: { name: 'Five-star reviews', metric: 'reviews', period: 'month', who: 'each', steps: [{ at: 1, pence: 1500 }], pays: 'per', per_pence: 1500, at_least: 0, unit: '', icon: 'star', note: '' } },
  { name: 'Team target', about: 'One shared target for the whole team', bonus: { name: 'Team target', metric: 'jobs', period: 'quarter', who: 'team', steps: [{ at: 120, pence: 15000 }, { at: 150, pence: 30000 }], pays: 'top', per_pence: 0, at_least: 0, unit: '', icon: 'team', note: '' } },
]
