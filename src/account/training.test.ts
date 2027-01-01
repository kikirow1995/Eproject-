// Training in the Certiphase part, from the account: who is given which lessons there, what becomes of a tick, and what only the creator has.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))

import { readyLessons } from '../learn/ready'
import { shelves } from '../learn/shelf'
import { useStore } from '../model/store'
import { storage } from '../platform/storage'
import { type Account, madeAccount } from '../tour/account'
import { openServer, shutServer } from '../tour/server'
import { db, pretend } from './api'
import { answerLessons, lookForLessons, useLessons } from './lessons'
import { type Standing, useAccount } from './state'
import { keepLearning, trainingFor } from './training'

let made: Account
const SAM = '00000000-0000-4000-8000-000000000901'
const NAME = 'safe-isolation-circuit'
/** Somebody real has signed in, on a device of their own: the made-up account says of everybody that they are made up. */
async function be(id: string): Promise<Standing> {
  await (await storage()).set('lessons', undefined)
  pretend(openServer(made.tables, made.files, id))
  useAccount.setState({ me: undefined, lessons: undefined })
  const { data } = await db.rpc('standing')
  const { madeUp: _, ...me } = data as Standing
  useAccount.setState({ me: { ...me, team: me.role === 'employee' }, phase: 'in' })
  return useAccount.getState().me!
}
/** The creator has said yes to all but the last of those that come with the app. */
async function approved(): Promise<void> {
  await be(made.me)
  await lookForLessons(true)
  const { rows, ready } = useLessons.getState()
  await answerLessons(shelves(rows, ready, made.me).wait.slice(0, -1), true)
}
const sent = () => vi.waitFor(() => expect(useLessons.getState().ticks).toEqual([]))

beforeEach(() => {
  made = madeAccount('creator')
  const robin = made.tables.profiles.find((p) => p.email === 'robin@carter.example')!
  made.tables.profiles.push({ ...robin, id: SAM, role: 'employee', firm_id: null, name: 'Sam Carter', email: 'sam@carter.example' })
})
afterEach(() => vi.unstubAllGlobals())

describe('training from the account', () => {
  it('has what the creator has said yes to for an employee, less what is about using the rest of the app', async () => {
    await approved()
    const sam = await be(SAM)
    const training = trainingFor(sam)
    expect(training.now()).toEqual({ list: [], state: 'wait', waits: 0 })
    const told = vi.fn()
    const stop = training.watch(told)
    await training.look()
    expect(told).toHaveBeenCalled()
    const all = await readyLessons()
    expect(training.now().list.map((x) => x.title)).toEqual(all.slice(0, -1).filter((x) => x.sort !== 'app').map((x) => x.title))
    expect(training.now()).toMatchObject({ state: 'here', waits: 0 })
    // it is the same one until something in it changes: what draws it goes by that
    expect(training.now()).toBe(training.now())
    // neither how many wait, nor who has completed what, is for anybody but the creator
    expect([training.approve, training.completed]).toEqual([undefined, undefined])
    expect(trainingFor({ role: 'engineer' }).completed).toBeUndefined()
    stop()
  })

  it('opens one that is there, and nothing in the place of one that has gone', async () => {
    await approved()
    const training = trainingFor(await be(SAM))
    await training.look()
    const [first] = training.now().list
    const shut = () => {}
    // whoever has only this part of the app has it as their device is, until they choose
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    expect(training.show(first.id, shut, shut)).toMatchObject({ props: { lesson: { id: first.id, title: first.title }, theme: 'dark', shut } })
    expect(training.show('gone', shut, shut)).toBeUndefined()
  })

  it('ticks one with no signal, and tells the account as soon as there is one', async () => {
    await approved()
    const training = trainingFor(await be(SAM))
    await training.look()
    const { id } = training.now().list[0]
    const on = new Map<string, () => void>()
    vi.stubGlobal('addEventListener', (what: string, f: () => void) => void on.set(what, f))
    vi.stubGlobal('removeEventListener', (what: string) => void on.delete(what))
    const stop = keepLearning()
    pretend(shutServer())
    const back = await training.complete(id)
    expect(training.now().list[0]).toMatchObject({ id, changed: false })
    expect(training.now().list[0].done).toBeTruthy()
    expect(made.tables.lessons_done).toEqual([])
    pretend(openServer(made.tables, made.files, SAM))
    on.get('online')!()
    await sent()
    expect(made.tables.lessons_done).toMatchObject([{ who: SAM, lesson: id, v: 1 }])
    await back()
    await sent()
    expect([training.now().list[0].done, made.tables.lessons_done]).toEqual([undefined, []])
    stop()
    expect(on.size).toBe(0)
  })

  it('counts those that wait once a page that says how many is up, and not before', async () => {
    const all = (await readyLessons()).length
    const training = trainingFor(await be(made.me))
    await lookForLessons()
    expect([training.now().waits, useLessons.getState().ready]).toEqual([0, undefined])
    const stop = training.watch(() => {})
    await vi.waitFor(() => expect(training.now().waits).toBe(all), { timeout: 5000 })
    stop()
  })

  it('tells the creator how many wait and who has completed which, and takes him to where they are approved', async () => {
    await approved()
    await be(SAM)
    await lookForLessons(true)
    const sams = trainingFor(useAccount.getState().me!)
    await sams.look()
    const { id } = useLessons.getState().rows!.find((x) => x.ready === NAME)!
    await sams.complete(id)
    await sent()
    const training = trainingFor(await be(made.me))
    await training.look()
    expect(training.now()).toMatchObject({ state: 'here', waits: 1 })
    expect(await training.completed!()).toMatchObject([{ who: SAM, name: 'Sam Carter', lesson: id }])
    // what Sam has done is not ticked for him
    expect(training.now().list.filter((x) => x.done)).toEqual([])
    training.approve!()
    expect(useStore.getState().ui).toMatchObject({ screen: 'learning', from: { label: 'Certiphase', ui: { screen: 'certiphase' } } })
  })
})
