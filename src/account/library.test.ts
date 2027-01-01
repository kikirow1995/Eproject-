// What a company has made for the library, on several devices and by several people, with and without a signal.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LibThing } from '../model/library'
import type { Asked } from '../model/made'
import { A, B, type Device, newDevice, page, signIn } from './devices'
import { fakeServer, person } from './fakeServer'

// what comes with the app is no part of this, and there is a great deal of it to be fetched each time that the app is opened
vi.mock('../model/shelf', async () => ({ readThing: (await import('../model/readthing')).readThing, SHELF: new Map() }))

const C = 'cccccccc-0000-4000-8000-00000000000c'
const D = 'dddddddd-0000-4000-8000-00000000000d'
let s: ReturnType<typeof fakeServer>
let later = 0
beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const now = Date.now
  later = 0
  vi.spyOn(Date, 'now').mockImplementation(() => now() + later)
  s = fakeServer()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

let n = 0
const stool = (more: Partial<LibThing> = {}): LibThing => ({
  id: `11111111-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  v: 1,
  kind: 'item',
  name: 'Round stool',
  group: 'Seating',
  made: 'you',
  spec: { t: 'model', w: 0.4, d: 0.4, ht: 0.45, stands: 'floor', code: 'STL', parts: [{ s: 'rod', r: 0.2, h: 0.45, at: [0, 0, 0], tone: '#8a5a3c' }] },
  ...more,
})
/** The same one, changed. */
const next = (t: LibThing, more: Partial<LibThing>): LibThing => ({ ...t, ...more, v: t.v + 1 })

/** Somebody signed in with the app open on a device. */
async function open(who: string, d: Device = newDevice()) {
  d.pick()
  signIn(s, who, d)
  const p = await page()
  const lib = await import('./library')
  const made = await import('../model/made')
  const { loadShelf } = await import('../model/library')
  await loadShelf()
  const names = () => made.mineNow().map((t) => t.name).sort()
  return { ...p, d, lib, made, look: () => (d.pick(), lib.lookForLibrary()), names, stand: (t: LibThing) => made.useMade.getState().stands.get(t.id), all: () => made.useMade.getState().everybody.map((t) => t.name).sort() }
}
const noSignal = (on = true) => (s.refuse = on ? () => 'drop' : undefined)
const there = () => s.library.map((r) => r.name).sort()
/** For as long as something thrown away can be had back. */
const undone = () => (later += 10_000)

describe('something made', () => {
  it('is here at once with no signal, and is still here when the app is opened again with none', async () => {
    person(s, A, 'engineer', 'Alan')
    const one = await open(A)
    noSignal()
    const t = stool()
    one.made.keepMine(t)
    expect(one.names()).toEqual(['Round stool'])
    expect(one.made.madeBy(t.id)?.name).toBe('Round stool')
    expect(one.stand(t)).toEqual({ state: 'mine', waits: true })
    await expect(one.look()).rejects.toThrow()
    // the settings go to each person's account whole, and are no place for it
    expect(one.st().settings.myThings).toBeUndefined()
    const again = await open(A, one.d)
    expect(again.who().phase).toBe('in')
    await again.lib.libraryHere()
    expect(again.names()).toEqual(['Round stool'])
    noSignal(false)
    await again.look()
    expect(again.stand(t)).toEqual({ state: 'mine' })
    expect(there()).toEqual(['Round stool'])
  })

  it('is there for a colleague, and for nobody else', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    person(s, B, 'engineer', 'Bob', { firm_id: a.firm })
    person(s, C, 'engineer', 'Cat')
    person(s, D, 'creator', 'Dee')
    const one = await open(A)
    const t = stool()
    one.made.keepMine(t)
    await one.look()
    const [bob, cat, dee] = [await open(B), await open(C), await open(D)]
    for (const x of [bob, cat, dee]) await x.look()
    expect([bob.names(), cat.names(), cat.all(), dee.names(), dee.all(), dee.made.useMade.getState().asked]).toEqual([['Round stool'], [], [], [], [], []])
    // and Bob puts it right, on top of the one that he has
    bob.made.keepMine(next(bob.made.madeBy(t.id)!, { name: 'Tall stool' }))
    await bob.look()
    await one.look()
    expect(one.names()).toEqual(['Tall stool'])
    expect(s.library).toHaveLength(1)
    expect(s.library[0]).toMatchObject({ v: 2, by_id: A })
  })

  it('goes once, however often it is sent and whatever is done to it while the answers are lost', async () => {
    person(s, A, 'engineer', 'Alan')
    const one = await open(A)
    let t = stool()
    /** It gets there, and nothing is heard back. */
    const lost = () => {
      let done = false
      s.refuse = (m, p) => {
        if (done && p === '/rest/v1/library') return 'drop'
        if (p === '/rest/v1/library' && (m === 'POST' || m === 'PATCH')) done = true
        return undefined
      }
      const was = globalThis.fetch
      vi.stubGlobal('fetch', async (...x: Parameters<typeof fetch>) => {
        const r = await was(...x)
        if (done) throw new TypeError('Failed to fetch')
        return r
      })
      return () => (vi.stubGlobal('fetch', was), (s.refuse = undefined))
    }
    one.made.keepMine(t)
    for (const name of ['Second name', 'Third name', 'Fourth name']) {
      const back = lost()
      await one.look().catch(() => {})
      back()
      one.made.keepMine((t = next(t, { name })))
    }
    await one.look()
    expect(there()).toEqual(['Fourth name'])
    expect(one.names()).toEqual(['Fourth name'])
    expect(one.stand(t)).toEqual({ state: 'mine' })
  })

  it('is kept both ways where it was changed on two devices at once', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    person(s, B, 'engineer', 'Bob', { firm_id: a.firm })
    const one = await open(A)
    const t = stool()
    one.made.keepMine(t)
    await one.look()
    const two = await open(B)
    await two.look()
    two.made.keepMine(next(t, { name: 'Bob’s stool' }))
    one.made.keepMine(next(t, { name: 'Alan’s stool' }))
    await two.look()
    await one.look()
    expect(one.st().said?.text).toBe('Alan’s stool was changed on another device as well. Both are kept: the one from here is now called Alan’s stool (2).')
    await two.look()
    expect([one.names(), two.names(), there()]).toEqual(Array(3).fill(['Alan’s stool (2)', 'Bob’s stool']))
  })

  it('that is thrown away can be had back with nothing sent, and is otherwise gone from everywhere', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    person(s, B, 'engineer', 'Bob', { firm_id: a.firm })
    const one = await open(A)
    const t = stool()
    one.made.keepMine(t)
    await one.look()
    const two = await open(B)
    await two.look()
    one.made.dropMine(t.id)
    expect(one.names()).toEqual([])
    await one.look()
    // there is still an Undo for it
    expect(there()).toEqual(['Round stool'])
    one.made.keepMine(t)
    expect([one.names(), one.stand(t)]).toEqual([['Round stool'], { state: 'mine' }])
    undone()
    await one.look()
    expect(there()).toEqual(['Round stool'])
    one.made.dropMine(t.id)
    undone()
    await one.look()
    await two.look()
    expect([there(), one.names(), two.names()]).toEqual([[], [], []])
    // and it does not come back with the app
    const again = await open(A, one.d)
    await again.lib.libraryHere()
    expect(again.names()).toEqual([])
  })

  it('is not lost to an Undo that comes just too late', async () => {
    person(s, A, 'engineer', 'Alan')
    const one = await open(A)
    const t = stool()
    one.made.keepMine(t)
    await one.look()
    one.made.dropMine(t.id)
    undone()
    // pressed while it is on its way out of the account
    s.refuse = (m, p) => {
      if (m === 'DELETE' && p === '/rest/v1/library') one.made.keepMine(t)
      return undefined
    }
    await one.look()
    s.refuse = undefined
    await one.look()
    expect([one.names(), there()]).toEqual([['Round stool'], ['Round stool']])
  })

  /** From now on what is sent gets there, and nothing is heard back. */
  const unheard = () => {
    let got = false
    const was = globalThis.fetch
    s.refuse = (m, p) => {
      if (got && p === '/rest/v1/library') return 'drop'
      if (p === '/rest/v1/library' && (m === 'POST' || m === 'PATCH')) got = true
      return undefined
    }
    vi.stubGlobal('fetch', async (...x: Parameters<typeof fetch>) => {
      const r = await was(...x)
      if (got) throw new TypeError('Failed to fetch')
      return r
    })
    return () => (vi.stubGlobal('fetch', was), (s.refuse = undefined))
  }

  it('that somebody had open to change it while a colleague changed it as well is kept both ways, though theirs was here by then', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    person(s, B, 'engineer', 'Bob', { firm_id: a.firm })
    const one = await open(A)
    const t = stool()
    one.made.keepMine(t)
    await one.look()
    const two = await open(B)
    await two.look()
    // Alan has it open to change it, and Bob's comes in behind that
    const from = one.made.madeBy(t.id)!
    two.made.keepMine(next(t, { name: 'Bob’s stool' }))
    await two.look()
    await one.look()
    expect(one.names()).toEqual(['Bob’s stool'])
    one.d.pick()
    one.made.keepMine(next(from, { name: 'Alan’s stool' }))
    await one.look()
    await two.look()
    expect(one.st().said?.text).toContain('was changed on another device as well. Both are kept')
    expect([one.names(), two.names(), there()]).toEqual(Array(3).fill(['Alan’s stool (2)', 'Bob’s stool']))
  })

  it('is as it was after an Undo, where what is undone had got there with nothing heard back', async () => {
    person(s, A, 'engineer', 'Alan')
    const one = await open(A)
    const t = stool()
    one.made.keepMine(t)
    await one.look()
    const heard = unheard()
    one.made.keepMine(next(t, { name: 'Not that' }))
    await one.look().catch(() => {})
    heard()
    expect(there()).toEqual(['Not that'])
    one.made.keepMine({ ...t, v: 3 })
    await one.look()
    expect([one.names(), there()]).toEqual([['Round stool'], ['Round stool']])
  })

  it('is gone when it is thrown away, where the last that was sent of it got there with nothing heard back', async () => {
    person(s, A, 'engineer', 'Alan')
    const one = await open(A)
    const [t, u] = [stool(), stool({ name: 'Bench' })]
    one.made.keepMine(t)
    await one.look()
    // one that is changed, and one that is new
    for (const x of [next(t, { name: 'Tall stool' }), u]) {
      const heard = unheard()
      one.made.keepMine(x)
      await one.look().catch(() => {})
      heard()
      expect(there()).toContain(x.name)
      one.made.dropMine(x.id)
      undone()
      await one.look()
      expect([one.names(), there()].flat()).not.toContain(x.name)
    }
    expect([one.names(), there()]).toEqual([[], []])
  })

  it('is not thrown away with what somebody has done to it since, and what is done to one that has been is kept', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    person(s, B, 'engineer', 'Bob', { firm_id: a.firm })
    const one = await open(A)
    const [t, u] = [stool(), stool({ name: 'Square stool' })]
    one.made.keepMine(t)
    one.made.keepMine(u)
    await one.look()
    const two = await open(B)
    await two.look()
    two.made.keepMine(next(t, { name: 'With a back' }))
    two.made.dropMine(u.id)
    one.made.dropMine(t.id)
    one.made.keepMine(next(u, { name: 'Square stool with arms' }))
    undone()
    await two.look()
    await one.look()
    await two.look()
    expect([one.names(), two.names(), there()]).toEqual(Array(3).fill(['Square stool with arms', 'With a back']))
  })
})

describe('what is asked of the account', () => {
  it('is one short question where nothing has changed, and no more than that has', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    person(s, B, 'engineer', 'Bob', { firm_id: a.firm })
    const one = await open(A)
    for (let i = 0; i < 45; i++) one.made.keepMine(stool({ name: `Stool ${i}` }))
    await one.look()
    expect(s.library).toHaveLength(45)
    const two = await open(B)
    const asked = async (go: () => Promise<unknown>) => {
      s.log.length = 0
      await go()
      return s.log.filter((x) => x.startsWith(B) && x.includes('/library')).length
    }
    // it stops half way, and goes on from there
    let left = 3
    s.refuse = (_m, p, _q, _b, who) => (p === '/rest/v1/library' && who === B && left-- <= 0 ? 'drop' : undefined)
    await expect(two.look()).rejects.toThrow()
    s.refuse = undefined
    expect(two.names()).toHaveLength(20)
    await two.look()
    expect(two.names()).toHaveLength(45)
    expect(await asked(two.look)).toBe(1)
    one.made.keepMine(next(one.made.mineNow()[7], { name: 'Another name' }))
    one.made.keepMine(stool({ name: 'One more' }))
    await one.look()
    expect(await asked(two.look)).toBe(2)
    expect(two.names()).toEqual(one.names())
    one.made.dropMine(one.made.mineNow()[3].id)
    undone()
    await one.look()
    expect(await asked(two.look)).toBe(2)
    expect(two.names()).toEqual(one.names())
    expect(two.names()).toHaveLength(45)
  })

  it('is no fault where the account is from before there was a library', async () => {
    person(s, A, 'creator', 'Alan')
    s.refuse = (_m, p) => (p === '/rest/v1/library' ? { status: 404, body: { code: 'PGRST205', message: "Could not find the table 'public.library' in the schema cache", details: null, hint: null } } : undefined)
    const one = await open(A)
    const t = stool()
    one.made.keepMine(t)
    await one.sync.syncNow()
    expect([one.who().sync, one.who().stuck, one.names()]).toEqual(['idle', undefined, ['Round stool']])
    expect(one.stand(t)).toEqual({ state: 'mine', waits: true })
    await expect(one.lib.offerThing(t.id)).rejects.toThrow('It is not in your account yet, so nobody can be asked. Try again in a minute.')
    s.refuse = undefined
    await one.sync.syncNow()
    expect(there()).toEqual(['Round stool'])
  })

  it('is said in words where the account will not take one, and keeps none of the others waiting', async () => {
    person(s, A, 'engineer', 'Alan')
    const one = await open(A)
    const [bad, good] = [stool({ name: 'Bad' }), stool({ name: 'Good' })]
    let tries = 0
    s.refuse = (m, p, _q, b) => (m === 'POST' && p === '/rest/v1/library' && b.name === 'Bad' ? (tries++, { status: 400, body: { code: 'P0001', message: 'That is a lot in one day. The rest will go tomorrow.' } }) : undefined)
    one.made.keepMine(bad)
    one.made.keepMine(good)
    await one.sync.syncNow()
    expect([there(), one.names(), one.who().sync]).toEqual([['Good'], ['Bad', 'Good'], 'idle'])
    expect(one.stand(bad)).toEqual({ state: 'mine', waits: true, why: 'That is a lot in one day. The rest will go tomorrow.' })
    await expect(one.lib.offerThing(bad.id)).rejects.toThrow('That is a lot in one day.')
    // it is not asked again every minute
    await one.look()
    expect(tries).toBe(1)
    later += 2 * 3600_000
    s.refuse = undefined
    await one.look()
    expect(there()).toEqual(['Bad', 'Good'])
  })

  it('is nothing for a customer', async () => {
    person(s, A, 'customer', 'Carol')
    const one = await open(A)
    await one.look()
    expect(s.log.filter((x) => x.includes('library'))).toEqual([])
    expect(one.made.useMade.getState().own).toBeUndefined()
  })
})

describe('what was made before there was an account', () => {
  const photo = () => stool({ kind: 'texture', name: 'Our wall', group: 'Brick', spec: { t: 'texture', use: ['outside'], base: '#aa8866', look: { kind: 'picture', pic: 'pic1', w: 1, h: 1 } } })
  it('goes there with the rest, but for a finish that is a photo', async () => {
    person(s, A, 'engineer', 'Alan')
    const one = await open(A)
    const [t, p, odd] = [stool(), photo(), stool({ id: 'k3x9', name: 'Old stool' })]
    one.st().setSettings((x) => void (x.myThings = [t, p, odd]))
    expect(one.names()).toEqual(['Old stool', 'Our wall', 'Round stool'])
    await one.look()
    expect(there()).toEqual(['Old stool', 'Round stool'])
    expect(s.library.every((r) => /^[0-9a-f-]{36}$/.test(r.id))).toBe(true)
    expect(one.st().settings.myThings?.map((x) => x.name)).toEqual(['Our wall'])
    expect(one.names()).toEqual(['Old stool', 'Our wall', 'Round stool'])
    // and what is made of a photo from now on stays with it
    one.made.keepMine(next(p, { name: 'Our other wall' }))
    await one.look()
    expect(one.names()).toEqual(['Old stool', 'Our other wall', 'Round stool'])
    expect(there()).toEqual(['Old stool', 'Round stool'])
  })

  it('and what comes out of a backup takes the place of nothing that has been changed since', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    person(s, B, 'engineer', 'Bob', { firm_id: a.firm })
    const one = await open(A)
    const [t, u] = [stool(), stool({ name: 'Bench' })]
    one.made.keepMine(t)
    one.made.keepMine(u)
    await one.look()
    one.made.keepMine(next(t, { name: 'Changed since' }))
    one.made.dropMine(u.id)
    undone()
    await one.look()
    // on a device that has not seen any of it yet
    const two = await open(B)
    two.st().setSettings((x) => void (x.myThings = [t, u]))
    await two.look()
    expect([two.names(), there()]).toEqual([['Bench', 'Changed since'], ['Bench', 'Changed since']])
    expect(two.st().settings.myThings).toBeUndefined()
  })

  it('out of somebody else’s backup is another one, and not theirs', async () => {
    person(s, A, 'engineer', 'Alan')
    person(s, B, 'engineer', 'Bob')
    const one = await open(A)
    const t = stool()
    one.made.keepMine(t)
    await one.look()
    const two = await open(B)
    two.st().setSettings((x) => void (x.myThings = [t]))
    await two.look()
    expect(two.names()).toEqual(['Round stool'])
    expect(new Set(s.library.map((r) => r.id)).size).toBe(2)
    expect(s.library.map((r) => r.by_id)).toEqual([A, B])
  })
})

describe('somebody who goes to another company', () => {
  it('has nothing of the last one’s, but for what had not been sent yet', async () => {
    person(s, A, 'engineer', 'Alan')
    const b = person(s, B, 'engineer', 'Bob')
    const one = await open(A)
    const [t, u] = [stool(), stool({ name: 'Theirs' })]
    one.made.keepMine(t)
    one.made.keepMine(u)
    await one.look()
    noSignal()
    one.made.keepMine(next(t, { name: 'Changed with no signal' }))
    one.made.dropMine(u.id)
    await one.look().catch(() => {})
    noSignal(false)
    s.users.get(A).firm_id = b.firm
    undone()
    const again = await open(A, one.d)
    await again.look()
    expect(again.names()).toEqual(['Changed with no signal'])
    expect(s.library.filter((r) => r.firm_id === b.firm).map((r) => r.name)).toEqual(['Changed with no signal'])
    expect(s.library.filter((r) => r.firm_id !== b.firm).map((r) => r.name).sort()).toEqual(['Round stool', 'Theirs'])
  })
})

describe('asking for everybody to have one', () => {
  const start = async () => {
    person(s, A, 'engineer', 'Alan')
    person(s, B, 'engineer', 'Bob')
    person(s, D, 'creator', 'Dee')
    const one = await open(A)
    const t = stool()
    one.made.keepMine(t)
    return { one, t, dee: await open(D), bob: await open(B) }
  }
  const asked = (x: Awaited<ReturnType<typeof open>>): Asked[] => x.made.useMade.getState().asked!
  const ways = (x: Awaited<ReturnType<typeof open>>) => (x.d.pick(), x.made.useMade.getState().ways!)

  it('goes to the creator, who alone is told whose it is, and everybody has what was looked at', async () => {
    const { one, t, dee, bob } = await start()
    // it is sent first, if it has not gone yet
    await ways(one).offer(t.id)
    expect(one.stand(t)).toEqual({ state: 'offered' })
    await dee.look()
    expect(asked(dee)).toMatchObject([{ thing: { id: t.id, name: 'Round stool' }, name: 'Alan', email: 'alan@example.com', firm: 'Alan Ltd' }])
    expect([dee.who().things, dee.names(), dee.all()]).toEqual([1, [], []])
    await ways(dee).decide(asked(dee)[0], true, ' Lovely ')
    expect([asked(dee), dee.who().things, dee.all()]).toEqual([[], 0, ['Round stool']])
    await bob.look()
    expect([bob.all(), bob.names(), bob.who().things ?? 0]).toEqual([['Round stool'], [], 0])
    const copy = bob.made.useMade.getState().everybody[0]
    expect(copy.id).not.toBe(t.id)
    expect(bob.made.madeBy(copy.id)).toMatchObject({ name: 'Round stool', spec: { t: 'model' } })
    await one.look()
    // it is theirs that they are shown, and not the same one twice
    expect([one.stand(t), one.all(), one.who().things]).toEqual([{ state: 'taken', answer: 'Lovely', everybody: 'this', news: true }, [], 1])
    ways(one).read()
    await one.look()
    expect([one.stand(t), one.who().things]).toEqual([{ state: 'taken', answer: 'Lovely', everybody: 'this' }, 0])
    // changed by its maker, everybody still has the one that was looked at, until it is offered and looked at again
    one.made.keepMine(next(one.made.madeBy(t.id)!, { name: 'Better stool' }))
    expect(one.stand(t)).toEqual({ state: 'mine', everybody: 'before', waits: true })
    await one.look()
    await bob.look()
    expect(bob.all()).toEqual(['Round stool'])
    await ways(one).offer(t.id)
    await dee.look()
    expect(asked(dee)).toMatchObject([{ before: true, thing: { name: 'Better stool' } }])
    await ways(dee).decide(asked(dee)[0], true, '')
    await bob.look()
    expect(bob.made.useMade.getState().everybody).toMatchObject([{ id: copy.id, name: 'Better stool', v: 2 }])
  })

  it('or is told no, and why, and can offer it again', async () => {
    const { one, t, dee } = await start()
    await ways(one).offer(t.id)
    await dee.look()
    await ways(dee).decide(asked(dee)[0], false, 'It has two legs')
    await one.look()
    expect(one.stand(t)).toEqual({ state: 'no', answer: 'It has two legs', news: true })
    await ways(one).offer(t.id)
    await ways(one).unoffer(t.id)
    expect(one.stand(t)).toEqual({ state: 'mine' })
    await dee.look()
    expect(asked(dee)).toEqual([])
  })

  it('is refused where it was changed after it was looked at, and what is there then is the changed one', async () => {
    const { one, t, dee } = await start()
    await ways(one).offer(t.id)
    await dee.look()
    const seen = asked(dee)[0]
    one.d.pick()
    one.made.keepMine(next(t, { name: 'Rude stool' }))
    await one.look()
    await ways(one).offer(t.id)
    await expect(ways(dee).decide(seen, true, '')).rejects.toThrow('It has been changed since you looked at it. Have another look first.')
    await dee.look()
    expect(asked(dee)[0].thing.name).toBe('Rude stool')
    expect(dee.all()).toEqual([])
  })

  it('and it can be taken away from everybody again', async () => {
    const { one, t, dee, bob } = await start()
    await ways(one).offer(t.id)
    await dee.look()
    await ways(dee).decide(asked(dee)[0], true, '')
    await bob.look()
    // the creator puts it right for everybody
    const copy = dee.made.useMade.getState().everybody[0]
    dee.made.keepMine(next(copy, { name: 'Stool, round' }))
    expect(dee.all()).toEqual(['Stool, round'])
    await dee.look()
    await bob.look()
    expect([bob.all(), dee.names()]).toEqual([['Stool, round'], []])
    await ways(dee).takeBack(copy.id, 'There is a better one')
    await bob.look()
    await one.look()
    expect([bob.all(), one.names(), one.stand(t)]).toEqual([[], ['Round stool'], { state: 'no', answer: 'There is a better one', news: true }])
  })

  it('is not needed by the creator, whose own are everybody’s as they stand', async () => {
    const { dee, bob } = await start()
    const t = stool({ name: 'Dee’s bench' })
    dee.d.pick()
    dee.made.keepMine(t)
    await ways(dee).offer(t.id)
    expect([dee.names(), dee.all(), dee.stand(t)]).toEqual([['Dee’s bench'], [], { state: 'shared', everybody: 'this' }])
    await bob.look()
    expect(bob.made.useMade.getState().everybody.map((x) => x.id)).toEqual([t.id])
    // nobody else can do anything to it: it is another of their own that they make of it
    bob.made.keepMine(next(t, { name: 'Bob’s bench' }))
    await bob.look()
    expect(s.library.map((r) => r.name).sort()).toEqual(expect.arrayContaining(['Dee’s bench']))
    await ways(dee).takeBack(t.id, '')
    expect(dee.stand(t)).toEqual({ state: 'mine' })
  })
})
