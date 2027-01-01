// A job made on a build in EProject, as it is shown here: what it is made of, and what of it is still to be done.

import { describe, expect, it } from 'vitest'
import { isPart, isThere, notTicked, picturesIn, sceneCalled, thereAt, toDo, worksOf } from './scenes'
import type { Scene } from './types'

const scene = (id: string, x: Partial<Scene> = {}): Scene =>
  ({ id, job_id: 'j', eproject: 'home', explain: 'e1', step: id, sort: 1, called: 'Move the sockets', say: '', view: 'plan', name: '', words: '', pic: '', w: 4, h: 3, marks: [], photos: [], done_at: null, done_by: null, closed_at: null, ticked_at: null, shut_at: null, to_hear: false, created_at: '2027-01-01T09:00:00Z', updated_at: '', ...x }) as Scene
const at = '2027-01-04T09:00:00Z'

describe('what a job here is made of', () => {
  it('is the jobs on the build that are here, each with its scenes in turn', () => {
    const all = [
      scene('b2', { explain: 'e2', sort: 2, called: 'Loft lights', created_at: '2027-01-02T09:00:00Z', done_at: at }),
      scene('a2', { sort: 2 }),
      scene('b1', { explain: 'e2', called: 'Loft lights', created_at: '2027-01-02T09:00:00Z' }),
      scene('other', { job_id: 'k' }),
      scene('a1', { say: 'Key is next door' }),
    ]
    expect(worksOf(all, 'j').map((w) => [w.called, w.say, w.scenes.map((s) => s.id), w.done, w.closed])).toEqual([
      ['Move the sockets', 'Key is next door', ['a1', 'a2'], 0, false],
      ['Loft lights', '', ['b1', 'b2'], 1, false],
    ])
    expect(worksOf(all, 'none')).toEqual([])
  })
  it('still has to be done where it is not ticked, unless the job on the build has been finished with', () => {
    const all = [scene('a1', { done_at: at }), scene('a2', { sort: 2 }), scene('b1', { explain: 'e2', closed_at: at })]
    expect(toDo(all, 'j').map((s) => s.id)).toEqual(['a2'])
  })
  it('says what nobody has ticked, where it was finished here with some of it left', () => {
    const shut = { closed_at: at, shut_at: at }
    expect(notTicked([scene('a1', { done_at: at, ...shut }), scene('a2', { sort: 2, ...shut })], 'j').map((s) => s.id)).toEqual(['a2'])
    // said to be done on the build, all of it is
    expect(notTicked([scene('a1', { closed_at: at }), scene('a2', { sort: 2, closed_at: at })], 'j')).toEqual([])
    expect(notTicked([scene('a1')], 'j').map((s) => s.id)).toEqual(['a1'])
  })
})

describe('a job that is only one of the jobs on a build', () => {
  it('is one that was made for one, or has the scenes of one', () => {
    expect(isPart({ id: 'j', eproject: 'home', explain: 'e1' }, [])).toBe(true)
    expect(isPart({ id: 'j', eproject: 'home', explain: null }, [scene('a1')])).toBe(true)
  })
  it('is not the build itself, nor one that is on none', () => {
    expect(isPart({ id: 'j', eproject: 'home', explain: null }, [scene('a1', { job_id: 'k' }), scene('a2', { eproject: 'other' })])).toBe(false)
    expect(isPart({ id: 'j', eproject: null, explain: 'e1' }, [scene('a1')])).toBe(false)
  })
})

describe('a scene', () => {
  it('is called what it is about and the first thing that is said of it', () => {
    expect(sceneCalled({ name: 'Socket 4', words: 'Move it 300 mm left. Make good.' }, 1)).toBe('Socket 4: Move it 300 mm left')
    expect([sceneCalled({ name: '', words: 'New light here\nand a switch' }, 2), sceneCalled({ name: 'Hall', words: ' ' }, 2), sceneCalled({ name: '', words: '' }, 3)]).toEqual(['New light here', 'Hall', 'Scene 3'])
    expect(sceneCalled({ name: '', words: 'x'.repeat(300) }, 1)).toHaveLength(108)
  })
  it('has its picture and its photos among EProject’s files, and not ours', () => {
    const s = scene('a1', { pic: 'jobs/firm/p1', photos: [{ path: 'jobs/firm/f1', w: 4, h: 3, marks: [] }] })
    expect(picturesIn(s)).toEqual(['eproject:jobs/firm/p1', 'eproject:jobs/firm/f1'])
    expect(picturesIn(scene('a2'))).toEqual([])
    expect([isThere(thereAt('jobs/firm/p1')), isThere('jobs/j/a.jpg')]).toEqual(['jobs/firm/p1', undefined])
  })
})
