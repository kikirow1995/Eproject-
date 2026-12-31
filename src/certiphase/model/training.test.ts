import { describe, expect, it } from 'vitest'
import { byTopic, type Completed, type Lesson, trainedOf } from './training'

const lesson = (id: string, topic = 'Testing', more: Partial<Lesson> = {}): Lesson => ({ id, title: `Lesson ${id}`, about: '', topic, slides: 8, minutes: 4, ...more })
const did = (who: string, lesson: string, day: string, name = who): Completed => ({ who, name, lesson, at: `2027-01-${day}T09:00:00Z` })
const staff = (...names: string[]) => names.map((id) => ({ id, name: id, active: true, boss: false }))

describe('training lessons', () => {
  it('are a topic at a time, in the order that they come in', () => {
    const list = [lesson('a', 'Working safely'), lesson('b'), lesson('c', 'Working safely'), lesson('d')]
    expect(byTopic(list).map(([topic, some]) => [topic, some.map((x) => x.id)])).toEqual([['Working safely', ['a', 'c']], ['Testing', ['b', 'd']]])
    expect(byTopic([])).toEqual([])
  })
})

describe('employee records', () => {
  const list = [lesson('a'), lesson('b'), lesson('c')]

  it('has everybody who works here, whether or not they have completed any', () => {
    const all = trainedOf(list, [did('Robin', 'a', '04'), did('Robin', 'c', '09')], staff('Robin', 'Ash'))
    expect(all.map((w) => [w.name, w.did.size, w.last])).toEqual([['Ash', 0, undefined], ['Robin', 2, '2027-01-09T09:00:00Z']])
    // the last that they completed is first: it is what is looked for
    expect([...all[1].did]).toEqual([['c', '2027-01-09T09:00:00Z'], ['a', '2027-01-04T09:00:00Z']])
  })
  it('leaves out whoever runs the company, and whoever has left it', () => {
    const left = [...staff('Ash'), { id: 'Lee', name: 'Lee', active: false, boss: false }, { id: 'Alex', name: 'Alex', active: true, boss: true }]
    expect(trainedOf(list, [did('Lee', 'a', '04'), did('Alex', 'a', '04')], left).map((w) => w.name)).toEqual(['Ash'])
  })
  it('counts only the lessons that there are now', () => {
    expect(trainedOf(list, [did('Ash', 'gone', '20'), did('Ash', 'b', '04')], staff('Ash')).map((w) => [w.did.size, w.last])).toEqual([[1, '2027-01-04T09:00:00Z']])
  })
  it('has somebody who is not an employee here once they have completed one, by the name that comes with it', () => {
    expect(trainedOf(list, [did('x1', 'a', '04', 'Sam Carter'), did('x2', 'a', '05', '')], staff('Ash')).map((w) => w.name)).toEqual(['Ash', 'Sam Carter'])
  })
})
