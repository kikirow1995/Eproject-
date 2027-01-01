// Who has which lessons, what a yes and a no from the creator come to, and how each is undone. It is asked for here as the page asks, of the
// made-up account that everything is tried out in, which keeps to the same rules as the real one.

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))

/** The words of those that come with the app are a file of their own, and this device has never had it: whether it can be fetched, and how often it was only put on the device. */
const words = vi.hoisted(() => ({ gone: false, brought: 0 }))
vi.mock('../learn/ready', async (is) => {
  const real = await is<typeof import('../learn/ready')>()
  return { ...real, readyLessons: () => (words.gone ? Promise.reject(new Error('Failed to fetch')) : real.readyLessons()), bringWords: () => (words.brought++, real.bringWords()) }
})

import { readyLessons } from '../learn/ready'
import { shelves } from '../learn/shelf'
import type { Lesson } from '../model/lessons'
import { stepAside } from '../model/store'
import { storage } from '../platform/storage'
import { type Account, madeAccount } from '../tour/account'
import { openServer, shutServer } from '../tour/server'
import { makeStand } from '../tour/world'
import { db, pretend } from './api'
import { answerLessons as say, doneLesson, dropLesson, keepLesson, lookForLessons, seenAnswers, sendLesson, turnLesson, useLessons } from './lessons'
import { type Standing, useAccount } from './state'

let made: Account
const NAME = 'safe-isolation-circuit'
const who = (email: string) => String(made.tables.profiles.find((p) => p.email === email)!.id)
/** The next list that is asked for is as it was when it was asked for, and is not here until this is. */
let late: Promise<void> | undefined
type Answer = (got: unknown) => unknown
/** A question that is answered in its own good time. */
const later = (q: object, when: Promise<void>): object =>
  new Proxy(q, {
    get(o, k) {
      const x: unknown = Reflect.get(o, k)
      if (typeof x !== 'function') return x
      if (k === 'then') return (yes: Answer, no: Answer) => (x.call(o, (got: unknown) => when.then(() => got)) as Promise<unknown>).then(yes, no)
      return (...a: unknown[]) => later(x.apply(o, a) as object, when)
    },
  })
/** Somebody has signed in, on a device of their own, and has been brought up to date. `page`: they have opened the page. */
async function be(id: string, page = true): Promise<void> {
  await (await storage()).set('lessons', undefined)
  const server = openServer(made.tables, made.files, id)
  const from = (name: string) => {
    const [q, when] = [server.db.from(name), late]
    late = undefined
    return when ? later(q, when) : q
  }
  pretend({ ...server, db: new Proxy(server.db, { get: (o, k) => (k === 'from' ? from : Reflect.get(o, k)) }) })
  useAccount.setState({ me: undefined, lessons: undefined })
  const { data } = await db.rpc('standing')
  useAccount.setState({ me: data as Standing, phase: 'in' })
  await lookForLessons(page)
}
const boss = () => be(made.me)
const robin = () => be(who('robin@carter.example'))
const now = () => {
  const { rows, ready, answered } = useLessons.getState()
  const all = shelves(rows, ready, useAccount.getState().me?.id, answered)
  const names = (x: { lesson: Lesson }[]) => x.map((y) => y.lesson.title)
  return { all, wait: names(all.wait), used: names(all.used), away: names(all.away), yours: names(all.yours) }
}
const waiting = (id: string) => now().all.wait.find((x) => x.id === id)!
/** He says yes or no, and the page has been brought up to date after it. */
const answerLessons: typeof say = async (...said) => {
  const got = await say(...said)
  await lookForLessons(true)
  return got
}
const mine = async (title: string): Promise<Lesson> => ({ ...(await readyLessons())[0], title })

beforeEach(() => void (made = madeAccount('creator')))

describe('who has them', () => {
  it('has those that come with the app wait for the creator, and nobody else hears of them', async () => {
    await boss()
    const all = (await readyLessons()).map((x) => x.title)
    expect(now()).toMatchObject({ wait: all, used: [], away: [] })
    // the page says how many there are, and the menu keeps its number for what somebody sends
    expect([useLessons.getState().waits?.n, useAccount.getState().lessons]).toEqual([all.length, 0])
    await robin()
    expect(now()).toMatchObject({ wait: [], used: [], away: [], yours: [] })
    expect([useAccount.getState().lessons, useLessons.getState().ready]).toEqual([0, undefined])
  })

  it('counts what somebody has sent for the menu without the words of those that come with the app', async () => {
    await robin()
    await sendLesson(await keepLesson(await mine('Change a light')))
    await be(made.me, false)
    expect(useAccount.getState().lessons).toBe(1)
    expect([useLessons.getState().ready, useLessons.getState().waits]).toEqual([undefined, undefined])
    await lookForLessons(true)
    expect([useLessons.getState().waits?.n, useAccount.getState().lessons]).toEqual([(await readyLessons()).length + 1, 1])
  })

  it('has the rest where those that come with the app cannot be fetched, and has them once they can', async () => {
    await robin()
    await sendLesson(await keepLesson(await mine('Change a light')))
    words.gone = true
    await boss()
    expect(useLessons.getState()).toMatchObject({ unread: true, wrong: false, ready: undefined, waits: undefined })
    expect(useLessons.getState().rows).toHaveLength(1)
    expect(useAccount.getState().lessons).toBe(1)
    words.gone = false
    await lookForLessons(true)
    expect(useLessons.getState().unread).toBe(false)
    expect(now().wait).toHaveLength((await readyLessons()).length + 1)
  })

  it('has their words put on his device again by each new version of the app, where he has had them, and goes through none of them for it', async () => {
    const KEPT = 'lessons'
    /** The app is opened again: another version of it than the one that he had them in, where that is given. */
    const again = async (was?: string) => {
      const kv = await storage()
      const kept = (await kv.get<object>(KEPT))!
      await be(made.me, false)
      words.brought = 0
      useAccount.setState({ me: undefined })
      await kv.set(KEPT, was === undefined ? kept : { ...kept, words: was })
      useAccount.setState({ me: (await db.rpc('standing')).data as Standing })
      await lookForLessons()
      await new Promise((done) => setTimeout(done, 20))
      return [words.brought, useLessons.getState().ready] as const
    }
    // he has never been to the page: nothing is fetched for him, whichever version it is
    await be(made.me, false)
    expect(await again()).toEqual([0, undefined])
    await boss()
    expect(await again()).toEqual([0, undefined])
    expect(await again('1 Dec 2026, 09:00')).toEqual([1, undefined])
    // and that is that until the next one
    expect(await again()).toEqual([0, undefined])
    // one who had them before this was written down
    const kv = await storage()
    const { words: _, ...before } = (await kv.get<{ words: string; waits: object }>(KEPT))!
    expect(before.waits).toBeDefined()
    await kv.set(KEPT, before)
    expect(await again()).toEqual([1, undefined])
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
    const { n: said, undo } = await answerLessons([waiting(NAME)], true)
    expect(said).toBe(1)
    expect(now()).toMatchObject({ used: [title] })
    expect([now().wait.length, useLessons.getState().waits?.n]).toEqual([n - 1, n - 1])
    await robin()
    expect(now().used).toEqual([title])
    await boss()
    await undo()
    expect(now().used).toEqual([])
    expect(useLessons.getState().waits?.n).toBe(n)
    await robin()
    expect(now().used).toEqual([])
  })

  it('takes all of a sort at once, and undoes them at once', async () => {
    await boss()
    const all = now().all.wait
    const { undo } = await answerLessons(all, true)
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

  it('is not lost to a look at the lessons that had begun before it was said', async () => {
    await boss()
    const n = now().wait.length
    const title = waiting(NAME).lesson.title
    let arrive = () => {}
    late = new Promise<void>((done) => (arrive = done))
    const early = lookForLessons(true)
    await vi.waitFor(() => expect(late).toBeUndefined())
    // he has not to wait for the one that is on its way, nor for another after it: it is off the list as soon as it is said
    const { undo } = await say([waiting(NAME)], true)
    expect(made.tables.lessons).toHaveLength(1)
    expect(waiting(NAME)).toBeUndefined()
    expect(now().wait).toHaveLength(n - 1)
    arrive()
    await early
    // what has come knows nothing of it, and it stays off the list all the same
    expect([now().used, now().wait.length]).toEqual([[], n - 1])
    await lookForLessons(true)
    expect(now().used).toEqual([title])
    expect([now().wait.length, useLessons.getState().waits?.n]).toEqual([n - 1, n - 1])
    await undo()
    expect(made.tables.lessons).toEqual([])
    expect(now().used).toEqual([])
  })

  it('can be undone though the signal went before the page could be brought up to date', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await boss()
    const server = openServer(made.tables, made.files, made.me)
    pretend({ ...server, db: new Proxy(server.db, { get: (o, k) => (k === 'from' ? () => { throw new Error('Failed to fetch') } : Reflect.get(o, k)) }) })
    const { undo } = await answerLessons([waiting(NAME)], true)
    expect(made.tables.lessons).toHaveLength(1)
    expect(useLessons.getState().wrong).toBe(true)
    // and with none at all, whoever presses Undo is told that it was not undone
    await expect(undo()).rejects.toThrow('Failed to fetch')
    pretend(openServer(made.tables, made.files, made.me))
    await undo()
    expect(made.tables.lessons).toEqual([])
    vi.restoreAllMocks()
  })

  it('is said to the rest where one of them has been changed since they were looked at, and it is told why that one was not', async () => {
    await robin()
    const [a, b] = [await keepLesson(await mine('Change a light')), await keepLesson(await mine('Change a socket'))]
    for (const id of [a, b]) await sendLesson(id)
    await boss()
    const both = [waiting(a), waiting(b)]
    await robin()
    await keepLesson({ ...(await mine('Change a socket')), about: 'With another word in it' }, b)
    await sendLesson(b)
    await boss()
    const { n, why, undo } = await answerLessons([...both, waiting(NAME)], true)
    expect([n, why]).toEqual([2, 'It has been changed since you looked at it. Have another look first.'])
    expect(now().used).toContain('Change a light')
    expect(now().used).toHaveLength(2)
    // it waits as it is now, and can be answered as that
    expect(waiting(b)).toMatchObject({ lesson: { about: 'With another word in it' }, row: { v: 2 } })
    await undo()
    expect(now().used).toEqual([])
    expect(waiting(a).row!.state).toBe('sent')
    expect(waiting(b).row!.state).toBe('sent')
  })

  it('has him look again at one that was changed, or taken back, before he answered', async () => {
    await robin()
    const id = await keepLesson(await mine('Change a light'))
    await sendLesson(id)
    await boss()
    const old = waiting(id)
    await robin()
    await keepLesson({ ...(await mine('Change a light')), about: 'With another word in it' }, id)
    const later = made.tables.lessons.find((x) => x.id === id)!
    await boss()
    // it is being written again, and is nobody else's until it is sent
    await expect(answerLessons([old], true)).rejects.toThrow('That is not waiting any more.')
    expect(waiting(id)).toBeUndefined()
    later.state = 'sent'
    await expect(answerLessons([old], true)).rejects.toThrow('Have another look first.')
    expect(waiting(id).lesson.about).toBe('With another word in it')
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

describe('before it is known what he has said', () => {
  it('asks him about none of them', async () => {
    const ready = await readyLessons()
    expect(shelves(undefined, ready, made.me)).toMatchObject({ wait: [], used: [] })
    expect(shelves([], ready, made.me).wait).toHaveLength(ready.length)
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
    // this one is on the menu until he has answered it, whatever else is waiting
    expect(useAccount.getState().lessons).toBe(1)
    await lookForLessons(true)
    expect(useAccount.getState().lessons).toBe(1)
    await answerLessons([waiting(id)], false, 'Which light?')
    expect(useAccount.getState().lessons).toBe(0)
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
    expect(waiting(id)).toBeUndefined()
    await robin()
    await keepLesson(await mine('Change a light, my way'), id)
    expect(now()).toMatchObject({ used: ['Change a light'], yours: ['Change a light, my way'] })
    // and when it is sent again, he is told that there is one before it
    await sendLesson(id)
    await boss()
    expect(waiting(id).changed).toBe(true)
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
  /** Whatever is on its way to the account has got there. */
  const sent = () => vi.waitFor(() => expect(useLessons.getState().ticks).toEqual([]))

  it('is ticked with no signal, and told to the account when there is one', async () => {
    await boss()
    await answerLessons([waiting(NAME)], true)
    await robin()
    const [{ id, lesson }] = now().all.used
    const me = useAccount.getState().me!.id
    pretend(shutServer())
    const back = await doneLesson(id, lesson.v)
    expect(useLessons.getState()).toMatchObject({ done: { [id]: { v: 1 } }, ticks: [{ lesson: id }] })
    expect(made.tables.lessons_done).toEqual([])
    // what there is to learn from is still there
    expect(now().used).toHaveLength(1)
    pretend(openServer(made.tables, made.files, me))
    await lookForLessons(true)
    expect(made.tables.lessons_done).toMatchObject([{ who: me, lesson: id, v: 1 }])
    expect(useLessons.getState()).toMatchObject({ done: { [id]: { v: 1 } }, ticks: [] })
    await back()
    await sent()
    expect(made.tables.lessons_done).toEqual([])
    expect(useLessons.getState().done).toEqual({})
  })

  it('goes back to the day that it was done before, where it is undone', async () => {
    await boss()
    await answerLessons([waiting(NAME)], true)
    await robin()
    const [{ id, lesson }] = now().all.used
    const me = useAccount.getState().me!.id
    made.tables.lessons_done.push({ who: me, lesson: id, v: 1, at: '2026-11-02T10:00:00.000Z' })
    await lookForLessons(true)
    // at once, while the first of the two is still on its way
    const back = await doneLesson(id, lesson.v)
    expect(useLessons.getState().done[id].at).not.toMatch(/^2026-11-02/)
    await back()
    await sent()
    expect(made.tables.lessons_done).toEqual([{ who: me, lesson: id, v: 1, at: '2026-11-02T10:00:00.000Z' }])
    expect(useLessons.getState().done[id]).toEqual({ v: 1, at: '2026-11-02T10:00:00.000Z' })
  })
})
