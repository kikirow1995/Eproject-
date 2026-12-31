// How somebody is doing at their bonuses, and how far there is to go.

import { Award, Camera, Clock, FileBadge, Gauge, ListChecks, type LucideIcon, PoundSterling, Star, Target as TargetIcon, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { measuresOf, useCp, useRows } from '../data/store'
import { amount, goalOf, isFor, type Marks, marksOf, METRICS, type Period, periodOf, type Result, resultFor, scoreOf, SPANS, stepsFor, tidy } from '../model/bonus'
import { doneOf, isDaily, isMany, perDay, type Stand, stands } from '../model/checks'
import { measure } from '../model/measure'
import { pounds } from '../model/money'
import type { Bonus, Day, ID, Measure, Metric, Step } from '../model/types'
import { today } from '../model/when'
import { Track } from './brand'

export const ICONS: Record<string, LucideIcon> = { job: ListChecks, target: TargetIcon, star: Star, team: Users, clock: Clock, money: PoundSterling, camera: Camera, cert: FileBadge, prompt: Gauge, award: Award }
const USUAL: Record<Metric, string> = { jobs: 'job', hours: 'clock', value: 'money', first_time: 'target', on_time: 'prompt', photos: 'camera', certs: 'cert', reviews: 'star', count: 'award' }
export const iconOf = (b: Pick<Bonus, 'icon' | 'metric' | 'who'>): LucideIcon => ICONS[b.icon] ?? ICONS[b.who === 'team' ? 'team' : USUAL[b.metric]]

const keep = new Map<string, Measure[]>()
/** What has been measured over each of some stretches of time. The creator has it all here; for the rest the account is asked, and until it answers what is on the device does. */
export function useMeasures(spans: { from: Day; to: Day }[]): Map<string, Measure[]> {
  const boss = useCp((s) => s.me.boss)
  const who = useCp((s) => s.me.id)
  const all = useCp((s) => s.all)
  const heard = useCp((s) => s.heard)
  const keys = [...new Set(spans.map((s) => `${s.from}/${s.to}`))].sort().join(' ')
  const [, fresh] = useState(0)
  useEffect(() => {
    if (boss || !keys) return
    let on = true
    for (const k of keys.split(' ')) {
      const [from, to] = k.split('/')
      measuresOf(from, to).then(
        (m) => {
          keep.set(who + k, m)
          if (on) fresh((n) => n + 1)
        },
        () => {},
      )
    }
    return () => void (on = false)
  }, [keys, boss, who, heard])
  const here = useMemo(() => new Map(keys ? keys.split(' ').map((k) => [k, measure(all, k.split('/')[0], k.split('/')[1])]) : []), [keys, all])
  if (boss) return here
  return new Map([...here].map(([k, m]) => [k, keep.get(who + k) ?? m]))
}

export interface Doing {
  bonus: Bonus
  period: Period
  steps: Step[]
  result: Result
  /** How each of its measures stands, where it has several. */
  all: Stand[]
}
/** Everything that a result is worked out from, as it is on the device. */
export const useMarks = (): Marks => marksOf(useCp((s) => s.all))
/** How somebody is doing at each of their bonuses, in the stretch that a day falls in. */
export function useDoing(who: ID, day: Day = today()): Doing[] {
  const bonuses = useRows('bonuses')
  const boss = useCp((s) => !!s.all.staff[who]?.boss)
  const mine = useMemo(() => bonuses.filter((b) => b.active && isFor(b, { id: who, boss })).sort((a, b) => a.sort - b.sort || (a.created_at < b.created_at ? -1 : 1)), [bonuses, who, boss])
  const measured = useMeasures(mine.map((b) => periodOf(b.period, day)))
  const marks = useMarks()
  return mine.map((bonus) => {
    const period = periodOf(bonus.period, day)
    return doingOf(bonus, who, period, measured.get(`${period.from}/${period.to}`) ?? [], marks)
  })
}
export const doingOf = (bonus: Bonus, who: ID, period: Period, m: Measure[], marks: Marks): Doing => ({
  bonus, period, steps: tidy(stepsFor(bonus, bonus.who === 'team' ? null : who, marks.targets)), result: resultFor(bonus, who, m, marks, period), all: stands(bonus, who, period, m, marks),
})

/** How near they are to each target, as a bar with a part for each. So much for each one has nothing to fill, and shows none. */
export function BonusTrack({ b, steps, value, all }: { b: Pick<Bonus, 'metric' | 'unit' | 'pays' | 'per_pence'> & { checks?: Bonus['checks'] }; steps: Step[]; value: number; /** How each of its measures stands, where it has several. */ all?: Stand[] }) {
  // one part for each measure, the ones that are furthest on first
  if (b.checks?.length) return <Track parts={all?.length ? all.map(doneOf).sort((x, y) => y - x) : b.checks.map((_, i) => (i < value ? 1 : 0))} label={amount(b, value)} />
  if (!steps.length || b.pays === 'per') return null
  let sum = 0
  const marks = steps.map((s) => {
    sum += s.pence
    return { top: pounds(b.pays === 'sum' ? sum : s.pence), under: short(b, s.at), got: value >= s.at }
  })
  const parts = steps.map((s, i) => {
    const from = i ? steps[i - 1].at : 0
    return (value - from) / Math.max(0.0001, s.at - from)
  })
  return <Track parts={parts} marks={marks} label={`${amount(b, value)}. ${marks.map((m) => `${m.top} at ${m.under}${m.got ? ', reached' : ''}`).join('. ')}`} />
}
const short = (b: Pick<Bonus, 'metric' | 'unit'>, at: number) => (b.metric === 'count' ? String(at) : METRICS[b.metric].money ? `£${at.toLocaleString('en-GB')}` : METRICS[b.metric].percent ? `${at}%` : amount(b, at))

/** How far there is to go, in words. */
export function toGo(d: Pick<Doing, 'bonus' | 'result' | 'steps'>): string {
  const { bonus: b, result: r } = d
  // what they have earned waits for the tasks that go with it
  if (r.held?.left && r.held.pence) return `${pounds(r.held.pence)} once ${r.held.left} required ${r.held.left === 1 ? 'task is' : 'tasks are'} signed off`
  if (isMany(b)) {
    // what comes with each day is there to be earned however the others went
    if (r.toGo && b.checks.some(isDaily) && (perDay(b) || b.checks.some((c) => c.pence))) return `Up to ${pounds(r.most)} ${SPANS[b.period].each}`
    if (!r.toGo) return b.checks.length === 1 ? 'Measure completed' : 'All measures completed'
    return `${r.toGo} ${r.value ? 'more ' : ''}to complete${r.next ? ` for ${pounds(b.checks.some((c) => c.pence) ? r.next.pence + b.checks.reduce((n, c) => n + Number(c.pence), 0) : r.next.pence)}` : ''}`
  }
  if (r.tooFew) return `Applies from ${b.at_least} completed jobs`
  if (b.pays === 'per') return r.value < (d.steps[0]?.at ?? 1) ? `${pounds(d.steps[0]?.pence)} for the first, then ${pounds(b.per_pence)} each` : `${pounds(b.per_pence)} for each one`
  if (!r.next) return d.steps.length ? 'All targets reached' : 'No targets set'
  const what = METRICS[b.metric].percent ? `Reach ${r.next.at}%` : METRICS[b.metric].money ? `£${Math.ceil(r.toGo).toLocaleString('en-GB')} more` : `${Math.ceil(r.toGo)} more`
  const worth = b.pays === 'sum' ? r.pence + r.next.pence : r.next.pence
  return `${what} for ${pounds(worth)}`
}
export { goalOf, scoreOf }

export const Stars = ({ n, size = 16 }: { n: number; size?: number }) => (
  <span className="cp-row" style={{ gap: 2 }} role="img" aria-label={`${n} out of 5 stars`}>
    {Array.from({ length: 5 }, (_, i) => <Star key={i} size={size} fill={i < n ? 'var(--yellow)' : 'none'} stroke={i < n ? 'var(--yellow-edge)' : 'var(--line-2)'} />)}
  </span>
)
