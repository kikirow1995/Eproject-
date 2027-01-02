// Everything there is to try, done one after another: as it is on the page, and all in one go. It is the longest of the tests, so it is in a
// file of its own, for the others in try.test.ts to be gone through beside it.

import { describe, expect, it, vi } from 'vitest'
import type { Tables } from '../tour/server'
import { at, c, doIt, one, same, task, was } from './creator'
import { PEOPLE, somebody, WHO } from './people'
import type { Task } from './tasks'

describe('all that there is to try', () => {
  it('can all be done in the order that it is on the page, one person after another, and is ticked as it is', async () => {
    const wrong: string[] = []
    // Sam sees what has come back before Alex has gone in, so that is answered by itself, and is there to be answered all the same
    for (const t of PEOPLE.flatMap((p) => c.TASKS.filter((t) => t.who === p.id && t.run && t.worked))) {
      await c.takeMeTo(t.id)
      const how = await doIt(t).then(() => undefined, (e: Error) => e.message)
      if (how) wrong.push(`${t.id}: ${how}`)
      c.lookAtTasks()
      await vi.waitFor(() => expect(c.useTry.getState().done[t.id]).toBe(true)).catch(() => wrong.push(`${t.id}: it is not ticked`))
    }
    expect(wrong).toEqual([])
    await c.stopTrying()
    same()
  }, 600000)

  it('is done to nothing of the creator’s own: with nobody made up there, or somebody else, none of it is done by itself', async () => {
    const { settings, project, index } = one.st()
    const not = async (of: Task[]) => {
      for (const t of of) expect([t.id, await t.run!().then(() => 'It was done.', (e: Error) => e.message)]).toEqual([t.id, 'The one who does that is not there.'])
    }
    const can = c.TASKS.filter((t) => t.run)
    await not(can)
    expect([one.st().settings === settings, one.st().project === project, one.st().index === index]).toEqual([true, true, true])
    expect(c.theirs()).toEqual(was)
    await c.beSomebody('let-in')
    await not(can.filter((t) => t.who !== 'let-in'))
    await c.stopTrying()
    same()
  }, 120000)

  it('goes through, and leaves everything of the creator’s own as it was', async () => {
    const wrong: string[] = []
    let n = 0
    let now!: Tables
    let first!: Tables
    at.made = (x) => {
      now = x.tables
      first = structuredClone(now)
    }
    /** What would be ticked by now, and whatever was ticked by something else than what is done for it. */
    const ticked = new Set<string>()
    const early: string[] = []
    const gone = (t: Task) => {
      try {
        return !t.worked!(now, first)
      } catch {
        return false
      }
    }
    await c.checkAll((t, how) => {
      n++
      if (how) wrong.push(`${t.id}: ${how}`)
      for (const x of c.TASKS)
        if (x.worked && !somebody(x.who).team && !ticked.has(x.id) && gone(x)) {
          ticked.add(x.id)
          if (x.id !== t.id) early.push(`${x.id}, by ${t.id}`)
        }
    })
    expect(wrong).toEqual([])
    // a yes to a quote is on the job by itself once whoever wrote it is there, and that is all that there is to see
    expect(early.map((x) => x.split(',')[0])).toEqual(['trade/answer'])
    expect(n).toBe(c.TASKS.filter((t) => t.run).length)
    // their own ticks are for what they have tried themselves
    expect(c.useTry.getState().done).toEqual({})
    same()
  }, 600000)

  it('can be left half way, and whoever they were being is as they had left them', async () => {
    await c.beSomebody('free')
    await doIt(task('free/note'))
    const names = one.st().index.map((m) => m.name)
    let n = 0
    await expect(
      c.checkAll(() => {
        if (++n === 3) throw new Error('That is enough.')
      }),
    ).rejects.toThrow('That is enough.')
    expect(n).toBe(3)
    expect(c.useTry.getState()).toMatchObject({ on: 'free', done: { 'free/note': true } })
    expect(one.who().me).toMatchObject({ id: WHO.free })
    expect(one.st().index.map((m) => m.name)).toEqual(names)
    await c.stopTrying()
    same()
  }, 120000)
})
