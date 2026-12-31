// Who has which lessons, what a yes and a no from the creator come to, and how each is undone. It is asked for here as the page asks, of the
// made-up account that everything is tried out in, which keeps to the same rules as the real one.

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))

import { readyLessons } from '../learn/ready'
import { shelves } from '../learn/shelf'
import type { Lesson } from '../model/lessons'
import { stepAside } from '../model/store'
import { storage } from '../platform/storage'
import { type Account, madeAccount } from '../tour/account'
import { openServer, shutServer } from '../tour/server'
import { makeStand } from '../tour/world'
import { db, pretend } from './api'
import { answerLessons, doneLesson, dropLesson, keepLesson, lookForLessons, seenAnswers, sendLesson, turnLesson, useLessons } from './lessons'
import { type Standing, useAccount } from './state'

let made: Account
const NAME = 'safe-isolation-circuit'
const who = (email: string) => String(made.tables.profiles.find((p) => p.email === email)!.id)
/** Somebody has signed in, on a device of their own, and has been brought up to date. */
async function be(id: string): Promise<void> {
  await (await storage()).set('lessons', undefined)
  pretend(openServer(made.tables, made.files, id))
  useAccount.setState({ me: undefined, lessons: undefined })
  const { data } = await db.rpc('standing')
  useAccount.setState({ me: data as Standing, phase: 'in' })
  await lookForLessons(true)
}
const boss = () => be(made.me)
const robin = () => be(who('robin@carter.example'))
const now = () => {
  const { rows, ready } = useLessons.getState()
  const all = shelves(rows, ready, useAccount.getState().me?.id)
  const names = (x: { lesson: Lesson }[]) => x.map((y) => y.lesson.title)
  return { all, wait: names(all.wait), used: names(all.used), away: names(all.away), yours: names(all.yours) }
}
const waiting = (id: string) => now().all.wait.find((x) => x.id === id)!
const mine = async (title: string): Promise<Lesson> => ({ ...(await readyLessons())[0], title })

beforeEach(() => void (made = madeAccount('creator')))

describe('who has them', () => {
  it('has those that come with the app wait for the creator, and nobody else hears of them', async () => {
    await boss()
    const all = (await readyLessons()).map((x) => x.title)
    expect(now()).toMatchObject({ wait: all, used: [], away: [] })
    expect(useAccount.getState().lessons).toBe(all.length)
    await robin()
    expect(now()).toMatchObject({ wait: [], used: [], away: [], yours: [] })
    expect([useAccount.getState().lessons, useLessons.getState().ready]).toEqual([0, undefined])
  })

  it('does not even ask for whoever is not one of his', async () => {
    const lee = String(made.tables.profiles.find((p) => p.role === 'engineer' && p.firm_id !== made.tables.profiles.find((q) => q.id === made.me)!.firm_id)!.id)
    const pat = String(made.tables.profiles.find((p) => p.role === 'customer')!.id)
    await boss()
    await answerLessons([waiting(NAME)], true)
    for (const id of [lee, pat]) {
      await be(id)
      expect(useLessons.getState().rows).toBeUndefined()
      // and would be given nothing if it did
      expect((await db.from('lessons').select('*')).data).toEqual([])
    }
  })
})

describe('yes and no', () => {
  it('lets everybody have the one he says yes to, until he undoes it', async () => {
    await boss()
    const n = now().wait.length
    const title = waiting(NAME).lesson.title
    const undo = await answerLessons([waiting(NAME)], true)
    expect(now()).toMatchObject({ used: [title] })
    expect([now().wait.length, useAccount.getState().lessons]).toEqual([n - 1, n - 1])
    await robin()
    expect(now().used).toEqual([title])
    await boss()
    await undo()
    expect(now().used).toEqual([])
    expect(useAccount.getState().lessons).toBe(n)
    await robin()
    expect(now().used).toEqual([])
  })

  it('takes all of a sort at once, and undoes them at once', async () => {
    await boss()
    const all = now().all.wait
    const undo = await answerLessons(all, true)
    expect(now()).toMatchObject({ wait: [] })
    expect(now().used).toHaveLength(all.length)
    await undo()
    expect(now().wait).toHaveLength(all.length)
  })

  it('keeps why not, and it can be used after all, and taken away again', async () => {
    await boss()
    const title = waiting(NAME).lesson.title
    await answerLessons([waiting(NAME)], false, 'Not yet')
    expect(now().away).toEqual([title])
    const [{ id, row }] = now().all.away
    expect(row!.answer).toBe('Not yet')
    await turnLesson(id, true)
    expect(now()).toMatchObject({ used: [title], away: [] })
    await turnLesson(id, false)
    await robin()
    expect(now().used).toEqual([])
  })

  it('has one whose words have been changed wait again, and what is learned from stays as it was', async () => {
    await boss()
    await answerLessons([waiting(NAME)], true)
    // an older version of the app said it in other words
    const copy = made.tables.lessons[0]
    Object.assign(copy, { data: { ...(copy.data as object), about: 'As it was said before' }, v: Number(copy.v) + 1 })
    await lookForLessons(true)
    expect(waiting(NAME).changed).toBe(true)
    expect(now().all.used[0].lesson.about).toBe('As it was said before')
    await answerLessons([waiting(NAME)], true)
    expect(waiting(NAME)).toBeUndefined()
    expect(now().all.used[0].lesson.about).not.toBe('As it was said before')
  })
})

describe('one’s own', () => {
  it('goes to the creator when it is sent, and what he says of it comes back once', async () => {
    await robin()
    const id = await keepLesson(await mine('Change a light'))
    expect(now().yours).toEqual(['Change a light'])
    await boss()
    expect(now().wait).not.toContain('Change a light')
    await robin()
    await sendLesson(id)
    await boss()
    expect(waiting(id).row!.by_name).toMatch(/^Robin/)
    await answerLessons([waiting(id)], false, 'Which light?')
    await robin()
    expect(useAccount.getState().lessons).toBe(1)
    expect(now().all.yours[0].row).toMatchObject({ state: 'no', answer: 'Which light?' })
    await seenAnswers()
    expect(useAccount.getState().lessons).toBe(0)
  })

  it('is learned from as it was when he said yes, whatever is done to it since', async () => {
    await robin()
    const id = await keepLesson(await mine('Change a light'))
    await sendLesson(id)
    await boss()
    await answerLessons([waiting(id)], true)
    await robin()
    await keepLesson(await mine('Change a light, my way'), id)
    expect(now()).toMatchObject({ used: ['Change a light'], yours: ['Change a light, my way'] })
  })

  it('can be thrown away, and had back', async () => {
    await robin()
    const id = await keepLesson(await mine('Change a light'))
    await sendLesson(id)
    const back = await dropLesson(id)
    expect(now().yours).toEqual([])
    await back()
    expect(now().all.yours[0].row).toMatchObject({ id, state: 'sent' })
  })
})

describe('somebody made up in his place', () => {
  it('has none of his, does nothing to them, and he has them again afterwards', async () => {
    await boss()
    await answerLessons([waiting(NAME)], true)
    const own = now().used
    expect(own).toHaveLength(1)
    const stand = (await makeStand())!
    const table = await stepAside(stand.settled)
    const other = madeAccount('creator')
    for (const id of [who('robin@carter.example'), other.me]) {
      await stand.signIn(other.tables, other.files, id)
      expect(useLessons.getState().rows).toBeUndefined()
      await lookForLessons(true)
      expect(now().used).toEqual([])
    }
    await answerLessons(now().all.wait, true)
    expect(now().used.length).toBeGreaterThan(1)
    table.clear()
    stand.gone()
    await table.back()
    // his account cannot be asked just now, so this is what is on his own device
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await lookForLessons(true)
    expect(now().used).toEqual(own)
    vi.restoreAllMocks()
  })
})

describe('done', () => {
  it('is ticked with no signal, and told to the account when there is one', async () => {
    await boss()
    await answerLessons([waiting(NAME)], true)
    await robin()
    const [{ id, lesson }] = now().all.used
    const me = useAccount.getState().me!.id
    pretend(shutServer())
    await doneLesson(id, lesson.v)
    expect(useLessons.getState()).toMatchObject({ done: { [id]: 1 }, ticks: [{ lesson: id }] })
    expect(made.tables.lessons_done).toEqual([])
    // what there is to learn from is still there
    expect(now().used).toHaveLength(1)
    pretend(openServer(made.tables, made.files, me))
    await lookForLessons(true)
    expect(made.tables.lessons_done).toMatchObject([{ who: me, lesson: id, v: 1 }])
    expect(useLessons.getState()).toMatchObject({ done: { [id]: 1 }, ticks: [] })
    await doneLesson(id, lesson.v, true)
    expect(made.tables.lessons_done).toEqual([])
    expect(useLessons.getState().done).toEqual({})
  })
})
