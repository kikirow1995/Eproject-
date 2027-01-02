import { afterEach, describe, expect, it, vi } from 'vitest'
import { type AtWork, atWork, day, refIn } from './practice'

// Whether what it says has been done has been, and whether all of it can be taken back.

let a: AtWork
afterEach(() => a.stop())
const note = { do: 'add', job: 'CP-26-0365', text: 'Warm white, 2700K.' }
const notes = () => Object.values(a.all().notes).filter((n) => n.text === note.text)

describe('what is said of it', () => {
  it('is that it was not done where the account would not have it, and nothing of it is left', async () => {
    a = await atWork('boss')
    const before = structuredClone({ jobs: a.all().jobs, clients: a.all().clients, visits: a.all().visits, money: a.all().money, tasks: a.all().tasks })
    // the price is refused, when the client and the job have gone through
    a.account.refuses = (c) => (c.t === 'money' ? 'That price is not one.' : undefined)
    const told = await a.run('cp_job', { do: 'new', title: 'X', new_client: { name: 'Somebody New' }, price: { pounds: 5 } })
    expect(told).toMatchObject({ wrong: true, text: 'NOT done: the account would not have it. That price is not one.' })
    expect(told.did).toBeUndefined()
    a.account.refuses = undefined
    a.sync()
    await vi.waitFor(() => expect(a.state().queue).toEqual([]))
    expect({ jobs: a.all().jobs, clients: a.all().clients, visits: a.all().visits, money: a.all().money, tasks: a.all().tasks }).toEqual(before)
    // and there is nothing of it to take back
    expect((await a.undo()).wrong).toBe(true)
  })
  it('is that it is waiting for a signal, where there is none, and it goes by itself after', async () => {
    a = await atWork('boss')
    a.account.gone = true
    const told = await a.run('cp_note', note)
    expect(told.wrong).toBeFalsy()
    expect(told.text).toMatch(/There is no signal\. It is kept on this device/)
    expect(notes()).toHaveLength(1)
    expect(Object.values(a.world.all.notes).some((n) => n.text === note.text)).toBe(false)
    a.account.gone = false
    a.sync()
    await vi.waitFor(() => expect(Object.values(a.world.all.notes).some((n) => n.text === note.text)).toBe(true))
  })
  it('is why, in the same words as the pages have, where somebody is not allowed', async () => {
    a = await atWork('Sam')
    const gone = Object.values(a.world.all.notes).find((n) => n.by_id !== a.me.id && a.all().notes[n.id])
    if (gone) {
      const told = await a.run('cp_note', { do: 'remove', id: `n:${gone.id.slice(-6)}` })
      expect(told.wrong).toBe(true)
      expect(a.all().notes[gone.id]).toBeTruthy()
    }
    expect(await a.run('cp_nothing')).toMatchObject({ wrong: true })
  })
})

describe('taking it back', () => {
  it('leaves a job, and whoever it is for, once somebody has put something else on it', async () => {
    a = await atWork('boss')
    const { add, del } = await import('../../certiphase/data/store')
    await a.run('cp_job', { do: 'new', title: 'New light in the porch', new_client: { name: 'Somebody New' }, checklist: ['Take a ladder'], visit: { day: day(3), start: '08:00', who: ['Sam'] }, anyway: true })
    const j = Object.values(a.all().jobs).find((x) => x.title === 'New light in the porch')!
    const mine = add('notes', { job_id: j.id, text: 'They have a dog.', by_id: a.me.id, outcome: null, hidden: false } as never)
    const told = await a.undo()
    expect(told).toMatchObject({ wrong: true, not: [`${j.number} has been left as it is, as there are notes on it now that would be lost with it. It can be cancelled, or deleted on its own page.`] })
    expect([a.all().jobs[j.id]?.title, a.all().clients[j.client_id!]?.name]).toEqual(['New light in the porch', 'Somebody New'])
    // and one that has only what it was made with goes, with everything of it
    a.asks()
    await a.run('cp_job', { do: 'new', title: 'Another light', new_client: { name: 'Nobody Else' }, checklist: ['Take a ladder'], visit: { day: day(3), start: '12:00', who: ['Sam'] }, anyway: true })
    const k = Object.values(a.all().jobs).find((x) => x.title === 'Another light')!
    expect((await a.undo()).wrong).toBeFalsy()
    expect([a.all().jobs[k.id], a.all().clients[k.client_id!], Object.values(a.all().visits).filter((v) => v.job_id === k.id), Object.values(a.all().tasks).filter((t) => t.job_id === k.id)]).toEqual([undefined, undefined, [], []])
    del('notes', mine)
  })
  it('is for the last thing that was asked for, and again for the one before', async () => {
    a = await atWork('boss')
    await a.run('cp_note', note)
    const todo = await a.run('cp_note', { do: 'checklist', job: 'CP-26-0365', items: ['Fit the drivers'] })
    expect(todo.did).toBe('1 item on the checklist of CP-26-0365')
    a.asks()
    await a.run('cp_note', { ...note, text: 'Another one' })
    a.asks()
    // this time nothing was done but to look
    await a.run('cp_read', { what: 'today' })
    const first = await a.run('cp_undo')
    expect(first).toMatchObject({ did: 'Took back: Note on CP-26-0365' })
    expect(Object.values(a.all().notes).some((n) => n.text === 'Another one')).toBe(false)
    expect(notes()).toHaveLength(1)
    await a.run('cp_undo')
    expect(notes()).toHaveLength(0)
    expect(Object.values(a.all().tasks).some((t) => t.text === 'Fit the drivers')).toBe(false)
    expect((await a.run('cp_undo')).text).toMatch(/nothing here to take back/)
    expect(Object.values(a.world.all.notes).some((n) => n.text === note.text || n.text === 'Another one')).toBe(false)
  })
  it('puts a thing that was changed twice back as it was before both', async () => {
    a = await atWork('boss')
    const j = Object.values(a.all().jobs).find((x) => x.number === 'CP-26-0392')!
    await a.run('cp_job', { do: 'change', job: j.number, about: 'First', title: 'One' })
    await a.run('cp_job', { do: 'change', job: j.number, about: 'Second' })
    expect(a.all().jobs[j.id]).toMatchObject({ about: 'Second', title: 'One' })
    await a.undo()
    expect(a.all().jobs[j.id]).toMatchObject({ about: j.about, title: j.title })
  })
  it('says what could not be', async () => {
    a = await atWork('boss')
    await a.run('cp_note', note)
    a.account.refuses = () => 'The job has been archived.'
    const told = await a.undo()
    expect(told.wrong).toBe(true)
    expect(told.text).toBe('Taken back: Note on CP-26-0365. But not all of it could be: The job has been archived. Read it again to see how it stands.')
  })
})

describe('references', () => {
  it('are short, are each of one thing only, and are only for what is there', async () => {
    a = await atWork('boss')
    const { text } = await a.run('cp_read', { what: 'jobs', state: 'all' })
    expect(text.length).toBeGreaterThan(500)
    const list = await a.run('cp_read', { what: 'expenses', state: 'all' })
    const refs = [...list.text.matchAll(/\be:[0-9a-f-]+/g)].map((m) => m[0])
    expect(new Set(refs).size).toBe(refs.length)
    for (const r of refs) expect(Object.keys(a.all().costs).filter((id) => id.endsWith(r.slice(2)))).toHaveLength(1)
    expect((await a.run('cp_cost', { do: 'remove', id: 'e:ffffff' })).text).toMatch(/There is nothing e:ffffff there/)
    // one of another sort is not taken for it
    expect((await a.run('cp_note', { do: 'remove', id: refIn(list, 'e') })).wrong).toBe(true)
  })
})
