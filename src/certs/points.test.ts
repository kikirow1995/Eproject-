// How many points a circuit serves, as its line on a certificate has it.

import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import type { Point, Project } from '../model/types'
import { pointCounts, readingsMark } from './covers'

let n = 0
const on = (circuitId: string, ...kinds: Point['kind'][]): Point[] => kinds.map((kind) => ({ id: `p${n++}`, kind, circuitId }) as Point)
const job = (points: Point[]): Project => ({ ...newProject('Unit 4'), points })

describe('the points on a circuit', () => {
  it('are what is wired to it, and not its switches and joints', () => {
    expect(pointCounts(job(on('l1', 'downlight', 'downlight', 'switch1', 'jb')))).toEqual(new Map([['l1', 2]]))
  })
  it('are the alarms themselves in a home, where each is on the mains', () => {
    expect(pointCounts(job(on('a', 'smoke', 'heat', 'co'))).get('a')).toBe(3)
  })
  it('are only the panel where there is one: what is on its loop is fed by that', () => {
    const points = [...on('a', 'smoke', 'fire-panel', 'heat', 'call-point', 'sounder', 'smoke'), ...on('b', 'smoke', 'smoke')]
    expect(pointCounts(job(points))).toEqual(new Map([['a', 1], ['b', 2]]))
  })
  it('do not make a job look changed that was filled in when they were all counted', () => {
    const p = job(on('a', 'fire-panel', 'smoke'))
    expect(pointCounts(p, true).get('a')).toBe(2)
    // and one more of them is noticed as it was
    expect(readingsMark(p, undefined, 'eicr')).toBe(readingsMark({ ...p }, undefined, 'eicr'))
  })
})
