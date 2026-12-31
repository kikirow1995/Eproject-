// The Training page, the menus that lead to it and what the creator is told of it, with an app around the section that has lessons, and with one
// that has none: the section also runs in a page of its own, and inside a version of the app from before there were any.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import { matches } from '../model/jobs'
import type { Course, Lesson, Training } from '../model/training'

let training: Training | undefined
vi.mock('../data/store', async (all) => ({ ...(await all<typeof import('../data/store')>()), theHost: () => ({ training }) as Host }))

const { useCounts } = await import('../ui/counts')
const { waysFor } = await import('../ui/ways')
const { TrainingPage } = await import('./Training')

const lesson = (id: string, more: Partial<Lesson> = {}): Lesson => ({ id, title: `Lesson ${id}`, about: `What ${id} is about.`, topic: 'Working safely', slides: 12, minutes: 6, ...more })
const has = (course: Partial<Course>, more: Partial<Training> = {}): Training => {
  const is: Course = { list: [], state: 'here', waits: 0, ...course }
  return { now: () => is, watch: () => () => {}, look: async () => {}, show: () => null, complete: async () => async () => {}, ...more }
}
const creator = { approve: () => {}, completed: async () => [] }
/** The words on the page, in the order that they are read. */
const page = () => renderToStaticMarkup(createElement(TrainingPage)).replace(/<[^>]+>/g, '|').split('|').filter(Boolean)
const names = (boss: boolean) => waysFor(boss).flatMap((g) => g.ways).map((w) => w.name)

beforeEach(() => void (training = undefined))

describe('Training', () => {
  it('has the lessons a topic at a time, with how long each takes and when it was completed', () => {
    training = has({ list: [lesson('a'), lesson('b', { topic: 'Testing', minutes: 1, done: '2027-01-04T09:00:00Z' }), lesson('c', { done: '2026-11-02T09:00:00Z', changed: true })] })
    expect(page().join('|')).toMatch(/Training\|2 of 3 lessons completed\|Working safely\|Lesson a\|What a is about\.\|12 slides, about 6 minutes\|Lesson c\|What c is about\.\|12 slides, about 6 minutes\|Completed .+, updated since\|Testing\|Lesson b\|What b is about\.\|12 slides, about 1 minute\|Completed /)
  })

  it('says so where there are none, and where they could not be fetched', () => {
    training = has({})
    expect(page()).toEqual(['Training', 'No lessons available yet'])
    training = has({ state: 'none' })
    expect(page()).toEqual(['Training', 'Lessons could not be loaded', 'They have to be downloaded once before they can be used offline.', 'Try again'])
    training = has({ state: 'wait' })
    expect(page()).toEqual(['Training', 'Loading…'])
  })

  it('tells the creator how many wait for them, and has what everybody has completed for them and nobody else', () => {
    training = has({ list: [lesson('a')], waits: 2 }, creator)
    expect(page().join('|')).toContain('|Lessons|Employee records|2 lessons are waiting for your approval. Employees can see a lesson once it has been approved.|Review|Working safely|')
    training = has({ waits: 1 }, creator)
    expect(page()).toEqual(['Training', '1 lesson is waiting for your approval. Employees can see a lesson once it has been approved.', 'Review', 'No lessons approved yet'])
    training = has({ list: [lesson('a')] })
    expect(page().join('|')).not.toMatch(/Employee records|Review/)
  })
})

describe('the way to it', () => {
  it('is on the menu of everybody, and found by what else it may be called', () => {
    training = has({})
    for (const boss of [true, false]) {
      expect(names(boss).filter((x) => x === 'Training')).toHaveLength(1)
      for (const words of ['train', 'lesson', 'courses']) expect(waysFor(boss).flatMap((g) => g.ways).filter((w) => matches(words, w.name, w.also)).map((w) => w.page)).toContain('training')
    }
  })

  it('is nowhere without lessons, and everything else is where it was', () => {
    training = has({})
    const all = [true, false].map(names)
    training = undefined
    expect([true, false].map(names)).toEqual(all.map((some) => some.filter((x) => x !== 'Training')))
    expect(page()).toEqual([])
    // the same ones each time, as the menus go by whether they have changed
    expect(waysFor(true)).toBe(waysFor(true))
  })

  it('has on it how many wait for the creator', () => {
    const count = () => {
      let is: number | undefined
      renderToStaticMarkup(createElement(() => ((is = useCounts().training), null)))
      return is
    }
    expect(count()).toBe(0)
    training = has({ waits: 3 }, creator)
    expect(count()).toBe(3)
  })
})
