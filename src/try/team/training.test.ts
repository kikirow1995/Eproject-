// Training while the app is tried out: in the made-up company as in the real one, and with one lesson that still waits for the creator.

import { afterEach, describe, expect, it } from 'vitest'
import type { LessonRow } from '../../account/lessons'
import { trainedOf } from '../../certiphase/model/training'
import { theHost, useCp } from '../../certiphase/data/store'
import { readyIds, readyLessons } from '../../learn/ready'
import type { Tables } from '../../tour/server'
import { madeLessons } from '../lessons'
import { ALEX, forget, putBy, SAM, team } from './now'
import { BEFORE } from './training'
import { enterTeam, leaveTeam } from './visit'

afterEach(async () => {
  await leaveTeam()
  forget()
})
const training = () => theHost().training!
/** What is ticked for whoever is there, once they have opened the page. */
const ticked = async () => {
  await training().look()
  return training().now().list.filter((x) => x.done).map((x) => x.id)
}
const FIRST = 'safe-isolation-circuit'

describe('training in the made-up company', () => {
  it('has the lessons that the creator there has said yes to, and none on how to use the rest of the app', async () => {
    const all = await readyLessons()
    const rows = await madeLessons()
    expect(rows.map((x) => x.ready)).toEqual(all.slice(0, -1).map((x) => x.id))
    await enterTeam('employee')
    expect(training().now()).toEqual({ list: [], state: 'wait', waits: 0 })
    await training().look()
    const { list, state, waits } = training().now()
    expect(list.map((x) => x.id)).toEqual(all.slice(0, -1).filter((x) => x.sort !== 'app').map((x) => x.id))
    expect([state, waits, training().approve, training().completed]).toEqual(['here', 0, undefined, undefined])
  })

  it('ticks what Sam completes, for Alex to see, until it is undone or all of it is started again', async () => {
    expect(BEFORE.filter(([, lesson]) => !readyIds.includes(lesson))).toEqual([])
    await enterTeam('employee')
    expect(await ticked()).toEqual([FIRST])
    const first = training().now().list.find((x) => x.id === FIRST)!.done
    const next = training().now().list.find((x) => !x.done)!.id
    await training().complete(next)
    const back = await training().complete(FIRST)
    expect(training().now().list.find((x) => x.id === FIRST)!.done).not.toBe(first)
    await back()
    // that was only the second time: it is still completed, on the day that it was
    expect(training().now().list.find((x) => x.id === FIRST)!.done).toBe(first)
    expect((await ticked()).sort()).toEqual([FIRST, next].sort())

    await enterTeam('certiphase')
    expect(await ticked()).toEqual([])
    const sams = async () => trainedOf(training().now().list, await training().completed!(), Object.values(useCp.getState().all.staff)).find((w) => w.id === SAM)!.did.size
    expect(await sams()).toBe(2)
    expect((await training().completed!()).some((x) => x.who === ALEX)).toBe(false)

    // everything there is to try is gone through by itself, and afterwards it is as they had left it
    await leaveTeam()
    const put = putBy()
    await enterTeam('employee')
    expect(await ticked()).toEqual([FIRST])
    await leaveTeam()
    put()
    await enterTeam('employee')
    expect(await ticked()).toHaveLength(2)
    await leaveTeam()
    forget()
    await enterTeam('employee')
    expect(await ticked()).toEqual([FIRST])
  })

  it('says how many wait, and is right once the creator there has said yes to them', async () => {
    await enterTeam('certiphase')
    await training().look()
    expect(training().now().waits).toBe(1)
    await leaveTeam()
    const all = await readyLessons()
    const rows = await madeLessons()
    const last = { ...rows[0], id: 'last', ready: all.at(-1)!.id, data: (({ id: _id, v: _v, ...words }) => words)(all.at(-1)!) }
    // somebody is writing one there, which nobody else is told of
    const theirs: Partial<LessonRow> = { ...rows[1], id: 'theirs', ready: null, by_id: 'robin', state: 'draft' }
    team.account = { lessons: [...rows.slice(1), { ...rows[0], state: 'away' }, last, theirs] } as unknown as Tables
    await enterTeam('certiphase')
    await training().look()
    const { list, waits } = training().now()
    expect([waits, list.some((x) => x.id === rows[0].ready), list.some((x) => x.id === 'theirs')]).toEqual([0, false, false])
  })
})
