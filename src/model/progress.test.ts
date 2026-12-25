import { describe, expect, it } from 'vitest'
import { BUILDING_STAGES, changeKind, forecast, kindOf, logDay, startProgress } from './progress'
import { buildDemo } from './demo'
import type { Project } from './types'

const job = (): Project => {
  const p = structuredClone(buildDemo())
  delete p.progress
  return p
}

describe('changing the kind of job', () => {
  it('carries over what is done, keeps stages of your own, and can be told apart afterwards', () => {
    const p = job()
    const pr = startProgress(p, 'install')
    expect(kindOf(pr)).toBe('install')
    pr.stages.find((s) => s.name === 'Inspection and testing')!.done = 60
    pr.stages.push({ id: 'mine', name: 'Paint the cupboard', weight: 5, done: 20 })
    pr.days.push({ id: 'd', date: '2026-01-05', engineer: 'A', hours: 8, people: 1, notes: '', holdUps: '', overall: 6, stages: {} } as never)
    changeKind(p, 'alteration')
    const now = p.progress!
    expect(kindOf(now)).toBe('alteration')
    expect(now.stages.filter((s) => s.id !== 'mine').map((s) => s.name)).toEqual(BUILDING_STAGES.alteration.stages.map((s) => s.name))
    expect(now.stages.find((s) => s.name === 'Inspection and testing')!.done).toBe(60)
    expect(now.stages.find((s) => s.id === 'mine')!.done).toBe(20)
    expect(now.days).toHaveLength(1)
  })

  it('knows the kind of a job from before it was written down', () => {
    const p = job()
    const pr = startProgress(p, 'inspection')
    delete pr.kind
    expect(kindOf(pr)).toBe('inspection')
    pr.stages = []
    expect(kindOf(pr)).toBeUndefined()
  })
})

describe('the forecast', () => {
  it('goes at the same rate when a day is written up late', () => {
    const p = job()
    const pr = startProgress(p, 'install')
    const all = (pc: number) => Object.fromEntries(pr.stages.map((s) => [s.id, pc]))
    const day = (date: string, pc: number) => logDay(p, { date, engineer: 'A', hours: 8, people: 1, notes: '', holdUps: '', stages: all(pc) })
    day('2026-01-06', 10)
    day('2026-01-07', 20)
    // Monday had been forgotten: it is written up last, and the job had got to 30 by then
    day('2026-01-05', 30)
    const f = forecast(p.progress, '2026-01-07')
    expect(f.daysWorked).toBe(3)
    expect(f.rate).toBeCloseTo(10, 6)
    expect(f.daysLeft).toBe(7)
  })
})

describe('the day a job was started', () => {
  it('is no later than the first day that was worked on it, whenever that was written up', () => {
    const p = job()
    startProgress(p, 'install').start = '2026-01-07'
    const day = (date: string) => logDay(p, { date, engineer: 'A', hours: 8, people: 1, notes: '', holdUps: '', stages: {} })
    day('2026-01-08')
    expect(p.progress!.start).toBe('2026-01-07')
    day('2026-01-05')
    expect(p.progress!.start).toBe('2026-01-05')
  })
})
