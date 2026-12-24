import { describe, expect, it } from 'vitest'
import { BUILDING_STAGES, changeKind, kindOf, startProgress } from './progress'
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
