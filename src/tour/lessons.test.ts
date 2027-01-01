// Lessons in the account that stands in for the real one: who may see one, write one and learn from one, and what the creator’s yes and no do to it.

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))

import type { ID } from '../model/types'
import { madeAccount } from './account'
import { openServer, type Files, type Row, type Tables, type Ways } from './server'

let t: Tables
let files: Files
const ways: Ways = { up: async () => {}, pay: async () => true, card: async () => undefined, give: async () => undefined, back: () => {}, ai: { ask: () => ({}), live: async () => {} }, leave: async () => {} }
const who = (name: string): Row => t.profiles.find((p) => p.name === name)!
const be = (name: string) => openServer(t, files, who(name).id, ways).db
const lesson = (title: string) => ({ title, about: '', sort: 'testing', level: 1, build: 'home', slides: [{ title: 'One', words: 'Look at the board.' }] })
const [A, B] = ['11111111-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000002'] as ID[]
const seen = async (name: string): Promise<Row[]> => (await be(name).from('lessons').select('*').order('made_at')).data as Row[]
const saidOf = async (name: string, fn: string, x: Row): Promise<string | undefined> => (await be(name).rpc(fn, x)).error?.message

beforeEach(() => void ({ tables: t, files } = madeAccount('creator')))

// Robin Shaw works for the creator, and is learning. Sam Reed has a company of their own, and Dee Walsh is a customer
describe('lessons', () => {
  it('that come with the app are learned from once the creator has said yes to them, by those who work for them and nobody else', async () => {
    const both = [{ ready: 'ring', data: lesson('A ring') }, { ready: 'fuse', data: lesson('A fuse') }]
    expect(await saidOf('Robin Shaw', 'use_lessons', { items: both, yes: true })).toBe('Only the creator can change that.')
    expect(await saidOf('Alex Carter', 'use_lessons', { items: [], yes: true })).toBe('There is nothing there to say yes or no to.')
    expect(await saidOf('Alex Carter', 'use_lessons', { items: both, yes: true })).toBeUndefined()
    expect(await saidOf('Alex Carter', 'use_lessons', { items: [both[1]], yes: false, said: 'Not yet' })).toBeUndefined()
    expect((await seen('Robin Shaw')).map((x) => x.data.title)).toEqual(['A ring'])
    expect((await seen('Alex Carter')).map((x) => [x.ready, x.state, x.answer])).toEqual([['ring', 'used', ''], ['fuse', 'away', 'Not yet']])
    for (const x of ['Sam Reed', 'Dee Walsh']) expect(await seen(x)).toEqual([])
    // taken away, given back, and what was said last undone
    const [ring, fuse] = await seen('Alex Carter')
    expect(await saidOf('Alex Carter', 'turn_lesson', { item: ring.id, yes: false })).toBeUndefined()
    expect(await seen('Robin Shaw')).toEqual([])
    expect(await saidOf('Alex Carter', 'undo_lessons', { items: [ring.id, fuse.id] })).toBeUndefined()
    expect((await seen('Robin Shaw')).map((x) => x.ready)).toEqual(['ring', 'fuse'])
    expect(await saidOf('Alex Carter', 'undo_lessons', { items: [ring.id] })).toBeUndefined()
    expect((await seen('Robin Shaw')).map((x) => x.ready)).toEqual(['fuse'])
  })

  it('that somebody writes are only theirs until they are sent, and a yes is to what was looked at', async () => {
    const robin = be('Robin Shaw')
    expect((await robin.from('lessons').upsert({ id: A, data: lesson('My own') })).error).toBeNull()
    // twice over a poor signal is once, and with other words in it it is put right
    expect((await robin.from('lessons').upsert({ id: A, data: lesson('My own') })).error).toBeNull()
    expect((await robin.from('lessons').upsert({ id: A, data: lesson('My own, again') })).error).toBeNull()
    expect(t.lessons.map((x) => [x.data.title, x.v, x.state, x.by_name])).toEqual([['My own, again', 2, 'draft', 'Robin Shaw']])
    expect(await seen('Alex Carter')).toEqual([])
    expect(await saidOf('Alex Carter', 'decide_lesson', { item: A, seen: 2, yes: true })).toBe('That is not waiting any more.')
    expect(await saidOf('Sam Reed', 'send_lesson', { item: A })).toBe('That is not one of yours, or it has been sent already.')
    expect(await saidOf('Robin Shaw', 'send_lesson', { item: A })).toBeUndefined()
    expect(await saidOf('Robin Shaw', 'send_lesson', { item: A })).toBe('That is not one of yours, or it has been sent already.')
    expect(await saidOf('Alex Carter', 'decide_lesson', { item: A, seen: 1, yes: true })).toBe('It has been changed since you looked at it. Have another look first.')
    expect(await saidOf('Alex Carter', 'decide_lesson', { item: A, seen: 2, yes: true, said: ' Good ' })).toBeUndefined()
    const copy = () => t.lessons.find((x) => x.from_id === A)
    expect(copy()).toMatchObject({ state: 'used', from_v: 2, was: null, data: { title: 'My own, again' } })
    expect((await seen('Robin Shaw')).find((x) => x.id === A)).toMatchObject({ state: 'taken', answer: 'Good', new_to_them: true })
    expect(await saidOf('Robin Shaw', 'seen_lessons', {})).toBeUndefined()
    // changed after that, it is theirs alone again, and what is learned from stays as it was
    await be('Robin Shaw').from('lessons').update({ data: lesson('Another') }).eq('id', A)
    expect(t.lessons.find((x) => x.id === A)).toMatchObject({ state: 'draft', v: 3, answer: '', new_to_them: false })
    expect(copy()!.data.title).toBe('My own, again')
    await saidOf('Robin Shaw', 'send_lesson', { item: A })
    await saidOf('Alex Carter', 'decide_lesson', { item: A, seen: 3, yes: true })
    expect(copy()).toMatchObject({ from_v: 3, data: { title: 'Another' } })
    expect(t.lessons).toHaveLength(2)
    await saidOf('Alex Carter', 'undo_lessons', { items: [A] })
    expect(t.lessons.find((x) => x.id === A)!.state).toBe('sent')
    expect(copy()).toMatchObject({ state: 'used', was: null, data: { title: 'My own, again' } })
    // a no changes nothing about the copy, and neither does taking it back
    await saidOf('Alex Carter', 'decide_lesson', { item: A, seen: 3, yes: false, said: 'Too long' })
    await saidOf('Alex Carter', 'undo_lessons', { items: [A] })
    expect(copy()).toMatchObject({ state: 'used', data: { title: 'My own, again' } })
    // a copy is nobody’s to change by hand, and one of their own can be thrown away
    await be('Alex Carter').from('lessons').delete().eq('id', copy()!.id)
    await be('Robin Shaw').from('lessons').delete().eq('id', A)
    expect(t.lessons.map((x) => x.state)).toEqual(['used'])
  })

  it('are written, and ticked, only by those who learn with the creator', async () => {
    const refused = async (name: string, what: PromiseLike<{ error: { message: string } | null }>) => [name, (await what).error?.message]
    for (const x of ['Sam Reed', 'Dee Walsh']) {
      expect(await refused(x, be(x).from('lessons').upsert({ id: B, data: lesson('No') }))).toEqual([x, 'new row violates row-level security policy for table "lessons"'])
      expect(await refused(x, be(x).from('lessons_done').upsert({ lesson: A, v: 1, at: '2027-01-01' }, { onConflict: 'who,lesson' }))).toEqual([x, 'new row violates row-level security policy for table "lessons_done"'])
    }
    expect((await be('Robin Shaw').from('lessons').insert({ id: B, data: lesson('Mine'), state: 'used' })).error?.message).toBe('permission denied for table lessons')
    for (const v of [1, 2]) expect((await be('Robin Shaw').from('lessons_done').upsert({ lesson: A, v, at: '2027-01-01' }, { onConflict: 'who,lesson' })).error).toBeNull()
    expect((await be('Robin Shaw').from('lessons_done').select('lesson,v')).data).toEqual([{ lesson: A, v: 2 }])
    expect((await be('Alex Carter').from('lessons_done').select('lesson,v')).data).toHaveLength(1)
    await be('Robin Shaw').from('lessons_done').delete().eq('who', who('Robin Shaw').id).eq('lesson', A)
    expect(t.lessons_done).toEqual([])
  })
})
