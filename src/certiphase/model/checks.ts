// The measures of a bonus that has several, and how each of them stands. One that can be counted is met once it
// comes to its number. The rest are said to be done by whoever is doing them, and are met only when the creator
// has ticked them off.

import { idFor } from './ids'
import type { All, Answer, Bonus, Check, Choices, Day, ID, Measure, Metric, Ticked } from './types'

/** open: nothing said yet. said: they say it is done. not: they say it is not. back: looked at and sent back. met: ticked off, or its number reached. */
export type Standing = 'open' | 'said' | 'not' | 'back' | 'met'
export interface Stand {
  check: Check
  state: Standing
  answer?: Answer
  tick?: Ticked
  /** Where it is counted: what it has come to. */
  value?: number
  /** Too few jobs for a percentage to mean anything yet. */
  tooFew?: boolean
}
export const STANDING: Record<Standing, { name: string; look?: 'good' | 'warn' | 'bad' | 'info' }> = {
  open: { name: 'Not started' },
  said: { name: 'Awaiting sign-off', look: 'info' },
  not: { name: 'Not completed', look: 'warn' },
  back: { name: 'Returned', look: 'bad' },
  met: { name: 'Signed off', look: 'good' },
}
export const isMany = (b: Pick<Bonus, 'checks'> | undefined): boolean => !!b?.checks.length
const PERCENT: Metric[] = ['first_time', 'on_time', 'photos']

/** The mark that what somebody says about one of them goes by, and the creator's tick for it. */
export const markOf = (what: 'answer' | 'tick', b: ID, check: ID, who: ID, from: Day): ID => idFor(what, b, check, who, from)

/** How each of them stands, for one person or for the whole team, over the week or the month that starts on `from`. */
export function stands(b: Pick<Bonus, 'id' | 'who' | 'checks' | 'at_least'>, who: ID, from: Day, measures: Measure[], answers: Answer[], ticks: Ticked[]): Stand[] {
  const team = b.who === 'team'
  const theirs = <T extends Answer | Ticked>(rows: T[], check: ID) => rows.filter((r) => r.bonus_id === b.id && r.check_id === check && r.from_on === from && (team || r.staff_id === who))
  return b.checks.map((check): Stand => {
    if (check.metric) {
      const m = measures.find((x) => x.metric === check.metric && x.staff_id === (team ? null : who))
      const value = Number(m?.value ?? 0)
      const tooFew = PERCENT.includes(check.metric) && Number(m?.of ?? 0) < Math.max(1, b.at_least)
      return { check, value, tooFew, state: !tooFew && value >= Number(check.at ?? 1) ? 'met' : 'open' }
    }
    const said = theirs(answers, check.id).sort((x, y) => (x.said_at < y.said_at ? 1 : -1))
    const done = theirs(ticks, check.id)
    const passed = done.find((t) => t.passed)
    if (passed) return { check, state: 'met', tick: passed, answer: said.find((a) => a.staff_id === passed.staff_id) ?? said[0] }
    const answer = said[0]
    const tick = answer ? done.find((t) => t.staff_id === answer.staff_id) : done[0]
    // looked at after they last said anything about it
    if (tick && (!answer || answer.said_at <= tick.ticked_at)) return { check, state: 'back', tick, answer }
    return { check, answer, tick, state: !answer ? 'open' : answer.said === 'done' ? 'said' : 'not' }
  })
}

/** What the ones that are met pay, and all of them together. */
export function pays(b: Pick<Bonus, 'checks' | 'steps'>, all: Stand[]): { met: number; pence: number; most: number } {
  const met = all.filter((s) => s.state === 'met')
  const extra = Number(b.steps[0]?.pence ?? 0)
  const sum = (list: { check: Check }[]) => list.reduce((n, s) => n + Number(s.check.pence || 0), 0)
  return { met: met.length, pence: sum(met) + (all.length && met.length === all.length ? extra : 0), most: sum(all) + extra }
}

/** What there is in the list to pick from, once these have been put in or changed. What one pays belongs to the bonus and not to the list. */
export function keepMeasures(list: Choices['measures'], add: Omit<Check, 'pence'>[]): Choices['measures'] {
  const bare = ({ id, name, about, photo, metric, at }: Omit<Check, 'pence'>) => ({ id, name, about, photo, ...(metric ? { metric, at } : {}) })
  const next = list.map((m) => bare(add.find((a) => a.id === m.id) ?? m))
  return [...next, ...add.filter((a) => !list.some((m) => m.id === a.id)).map(bare)]
}
/** The same measure in another bonus, put right as well. The number to reach, and what it pays, are that bonus's own. */
export const putRight = (checks: Check[], now: Omit<Check, 'pence'>[]): Check[] =>
  checks.map((c) => {
    const n = now.find((x) => x.id === c.id)
    if (!n) return c
    const { metric: _m, at, ...rest } = c
    return { ...rest, name: n.name, about: n.about, photo: n.photo, ...(n.metric ? { metric: n.metric, at: n.metric === c.metric ? (at ?? n.at) : n.at } : {}) }
  })

export interface Waiting {
  b: Bonus
  s: Stand
  who: ID
  from: Day
}
/** Everything that somebody says is done and nobody has looked at yet, whichever bonus and whichever month it is for, the longest waiting first. */
export function waitingFor(all: Pick<All, 'bonuses' | 'answers' | 'ticks' | 'staff'>): Waiting[] {
  const [answers, ticks] = [Object.values(all.answers), Object.values(all.ticks)]
  const out = new Map<string, Waiting>()
  for (const a of answers) {
    const b = all.bonuses[a.bonus_id]
    if (!b?.active || a.said !== 'done' || !all.staff[a.staff_id]?.active) continue
    const s = stands(b, a.staff_id, a.from_on, [], answers, ticks).find((x) => x.check.id === a.check_id && !x.check.metric)
    if (s?.state === 'said') out.set([b.id, a.check_id, b.who === 'team' ? '' : a.staff_id, a.from_on].join(), { b, s, who: s.answer!.staff_id, from: a.from_on })
  }
  return [...out.values()].sort((x, y) => (x.s.answer!.said_at < y.s.answer!.said_at ? -1 : 1))
}
