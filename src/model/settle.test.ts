import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice, openApp } from '../platform/fakeDevice'
import { bothChanged, threeWays, tookIn, words } from './settle'
import type { LibThing } from './library'
import type { Settings } from './types'

const base = (): Settings => ({
  company: { name: 'A Company', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '' },
  engineers: [
    { id: 'a', name: 'Ann', position: '', signature: 'x' },
    { id: 'b', name: 'Bill', position: '', signature: '' },
  ] as unknown as Settings['engineers'],
  instruments: { mft: '', continuity: '', insulation: '', loop: '', rcd: '', electrode: '' },
  theme: 'dark',
  certSeq: 4,
  welcomed: true,
  trades: ['Plumber', 'Plasterer'],
})
const change = (fn: (s: Settings) => void) => {
  const s = base()
  fn(s)
  return s
}

const made = (id: string, updated: string, name = 'Mine') => ({ id, v: 1, kind: 'item', name, group: 'Seating', updated, spec: { t: 'model', w: 1, d: 1, ht: 1, stands: 'floor', code: 'CHR', parts: [] } }) as LibThing

describe('settings changed on two devices', () => {
  it('has what was changed on each, part by part', () => {
    const mine = change((s) => {
      s.company.phone = '1'
      s.engineers[0].position = 'Owner'
      s.trades = ['Plumber', 'Roofer']
      s.certSeq = 6
    })
    const theirs = change((s) => {
      s.company.email = 'e'
      s.engineers[0].signature = 'y'
      s.engineers.push({ id: 'c', name: 'Cat' } as never)
      s.trades = ['Tiler', 'Plumber', 'Plasterer']
      s.certSeq = 5
      s.trade = { quoteSeq: 12 } as never
    })
    for (const [m, t] of [
      [mine, theirs],
      [theirs, mine],
    ]) {
      const got = bothChanged(base(), m, t)
      expect(got).toMatchObject({ certSeq: 6, company: { phone: '1', email: 'e' }, trade: { quoteSeq: 12 } })
      expect(got.engineers.map((e) => e.name)).toEqual(['Ann', 'Bill', 'Cat'])
      expect(got.engineers[0]).toMatchObject({ position: 'Owner', signature: 'y' })
      expect([...got.trades!].sort()).toEqual(['Plumber', 'Roofer', 'Tiler'])
    }
  })

  it('has what somebody has made on each, the later of two that are the same, and what was used lately on both', () => {
    const was = { ...base(), myThings: [made('a', '1'), made('b', '1')], recentThings: ['stool'] }
    const mine = { ...was, myThings: [made('a', '3', 'Mine later'), made('b', '1'), made('c', '2')], recentThings: ['desk', 'stool'] }
    const theirs = { ...was, myThings: [made('a', '2', 'Theirs'), made('b', '2', 'Theirs later'), made('d', '2')], recentThings: ['armchair', 'stool'] }
    for (const [m, t] of [
      [mine, theirs],
      [theirs, mine],
    ]) {
      const got = bothChanged(was, m, t)
      expect(Object.fromEntries(got.myThings!.map((x) => [x.id, x.name]))).toEqual({ a: 'Mine later', b: 'Theirs later', c: 'Mine', d: 'Mine' })
      expect([...got.recentThings!].sort()).toEqual(['armchair', 'desk', 'stool'])
      expect(threeWays(was, m, t).myThings).toHaveLength(4)
    }
    // one that was thrown away stays away
    expect(bothChanged(was, { ...was, myThings: [made('a', '1')] }, { ...was, theme: 'light' }).myThings?.map((x) => x.id)).toEqual(['a'])
  })

  it('has nothing back that was taken out, unless somebody has worked on it since', () => {
    const without = change((s) => void s.engineers.splice(1, 1))
    expect(bothChanged(base(), without, change((s) => void (s.theme = 'light'))).engineers).toHaveLength(1)
    expect(bothChanged(base(), change((s) => void (s.theme = 'light')), without).engineers).toHaveLength(1)
    const worked = change((s) => void (s.engineers[1].position = 'Mate'))
    expect(bothChanged(base(), without, worked).engineers.map((e) => e.name)).toEqual(['Ann', 'Bill'])
    expect(bothChanged(base(), worked, without).engineers.map((e) => e.name)).toEqual(['Ann', 'Bill'])
  })

  it('takes the later of two that say when they were changed, and the one here of two that do not', () => {
    const t = (name: string, updated: string) => ({ id: 't', name, updated })
    expect(threeWays([t('one', '1')], [t('two', '2')], [t('three', '3')])).toEqual([t('three', '3')])
    expect(threeWays([t('one', '1')], [t('two', '4')], [t('three', '3')])).toEqual([t('two', '4')])
    expect(threeWays({ a: 1 }, { a: 2 }, { a: 3 })).toEqual({ a: 2 })
    expect(threeWays<object | undefined>({ a: 1 }, undefined, { a: 3 })).toEqual({ a: 3 })
    expect(threeWays<object>({ a: 1, b: 1 }, { b: 1 }, { a: 1, b: 2 })).toEqual({ b: 2 })
  })

  it('goes by what is in them, and not by the order it is in', () => {
    expect(words({ a: 1, b: { c: 1, d: undefined } })).toBe(words({ b: { c: 1 }, a: 1 }))
    const same = JSON.parse(words(base())) as Settings
    const theirs = change((s) => void (s.theme = 'light'))
    expect(bothChanged(same, base(), theirs)).toEqual(theirs)
  })
})

describe('settings from a backup', () => {
  it('brings in an engineer who is not here, once', () => {
    const got = tookIn(base(), { engineers: [{ id: 'z', name: ' ann ' }, { id: 'c', name: 'Cat' }] as never })
    expect(got.engineers.map((e) => e.name)).toEqual(['Ann', 'Bill', 'Cat'])
  })
  it('has the things that somebody has made put with those that are here, and what they used lately only where nothing has been used here', () => {
    const got = tookIn({ ...base(), myThings: [made('a', '2027-01-02')] }, { myThings: [made('a', '2027-01-03', 'Later'), made('b', '')], recentThings: ['office-chair', 7 as never] })
    expect(got.myThings?.map((t) => [t.id, t.name])).toEqual([['a', 'Later'], ['b', 'Mine']])
    expect(got.recentThings).toEqual(['office-chair'])
    expect(tookIn({ ...base(), recentThings: ['stool'] }, { recentThings: ['office-chair'] }).recentThings).toEqual(['stool'])
    for (const wrong of [undefined, null, 'x', [null, 7]]) {
      const same = tookIn(base(), { myThings: wrong as never, recentThings: wrong as never })
      expect([same.myThings, (same.recentThings ?? []).length]).toEqual([undefined, 0])
    }
  })

  it('keeps put away what was put away in either place, and has the kinds of item that were picked lately where none have been here', () => {
    const got = tookIn({ ...base(), putBy: ['due:a', 'ask:b'] }, { putBy: ['quote:c', 'due:a', 7 as never], recentKinds: ['usb'] })
    expect([...got.putBy!].sort()).toEqual(['ask:b', 'due:a', 'quote:c'])
    expect(got.recentKinds).toEqual(['usb'])
    // a new phone has none of its own yet
    expect(tookIn(base(), { putBy: ['due:a'] }).putBy).toEqual(['due:a'])
    expect(tookIn({ ...base(), putBy: ['due:a'], recentKinds: ['cooker'] }, { recentKinds: ['usb'] })).toMatchObject({ putBy: ['due:a'], recentKinds: ['cooker'] })
    for (const wrong of [undefined, null, 'x']) expect('putBy' in tookIn(base(), { putBy: wrong as never, recentKinds: wrong as never })).toBe(false)
  })
})

describe('in the app', () => {
  beforeEach(() => void fakeDevice())

  it('has Undo take back what was done, and not what was typed since', async () => {
    const app = await openApp()
    const st = app.getState
    st().setSettings((s) => {
      s.company.logo = 'data:image/png;base64,AAAA'
      s.engineers = base().engineers
    })
    st().changeSettings('Logo removed', (s) => void (s.company.logo = ''))
    // the message is still up when these are typed, and a certificate is started
    st().setSettings((s) => {
      s.company.phone = '0113 496 0000'
      s.certSeq = 9
    })
    st().said!.more!.run()
    expect(st().settings).toMatchObject({ certSeq: 9, company: { phone: '0113 496 0000', logo: 'data:image/png;base64,AAAA' } })
    st().changeSettings('Ann removed', (s) => void (s.engineers = s.engineers.filter((e) => e.id !== 'a')))
    st().setSettings((s) => void (s.engineers[0].position = 'Mate'))
    st().said!.more!.run()
    expect(st().settings.engineers.map((e) => [e.name, e.position])).toEqual([
      ['Ann', ''],
      ['Bill', 'Mate'],
    ])
  })

  it('puts a folder back so that another device hears of it', async () => {
    const app = await openApp()
    const { dropFolder, filingOf, foldersIn, joinFiling, makeFolder } = await import('./filing')
    const st = app.getState
    let id = ''
    vi.useFakeTimers({ now: Date.parse('2026-12-24T10:00:00Z'), toFake: ['Date'] })
    st().setSettings((s) => void (id = makeFolder(s, 'Lettings')))
    vi.setSystemTime(Date.parse('2026-12-24T10:01:00Z'))
    st().changeSettings('Lettings deleted', (s) => dropFolder(s, id))
    // the other one has heard that it went
    const other = structuredClone(filingOf(st().settings))
    vi.setSystemTime(Date.parse('2026-12-24T10:01:05Z'))
    st().said!.more!.run()
    expect(foldersIn(filingOf(st().settings), undefined)).toEqual([id])
    expect(foldersIn(joinFiling(other, st().settings.filing)!, undefined)).toEqual([id])
    // one that was only just made goes again on both
    st().changeSettings('Schools added', (s) => void makeFolder(s, 'Schools'))
    const heard = structuredClone(filingOf(st().settings))
    vi.setSystemTime(Date.parse('2026-12-24T10:01:09Z'))
    st().said!.more!.run()
    expect(foldersIn(joinFiling(heard, st().settings.filing)!, undefined)).toEqual([id])
    vi.useRealTimers()
  })

  it('puts work on the job it was meant for, though that has been left', async () => {
    const app = await openApp()
    const { putIn } = await import('./store')
    const st = app.getState
    await st().createProject('First')
    const first = st().project!.id
    await st().createProject('Second')
    const add = (text: string) => (p: { notes?: string }) => void (p.notes = `${p.notes ?? ''}${text}`)
    expect(await putIn(first, add('one'))).toBe(true)
    expect(st().project?.notes ?? '').toBe('')
    await st().openProject(first)
    st().mutate((p) => void (p.ref = 'R1'))
    expect(await putIn(first, add('two'))).toBe(true)
    expect(st().project).toMatchObject({ notes: 'onetwo', ref: 'R1' })
    st().undo()
    expect(st().project).toMatchObject({ notes: 'onetwo' })
    expect(st().project!.ref ?? '').toBe('')
    // and while it is being looked at as the client will see it
    await st().viewAsClient(true)
    expect(await putIn(first, add('three'))).toBe(true)
    await st().viewAsClient(false)
    expect(st().project!.notes).toBe('onetwothree')
    await st().closeProject()
    await st().openProject(first)
    expect(st().project!.notes).toBe('onetwothree')
    expect(await putIn('gone', add('x'))).toBe(false)
  })

  it('goes on to the certificates still being written when it puts a client right, whether the job is open or not', async () => {
    const app = await openApp()
    const { putIn } = await import('./store')
    const { newCertificate } = await import('../certs/autofill')
    const st = app.getState
    await st().createProject('First')
    const first = st().project!.id
    st().mutate((p) => {
      Object.assign(p.client, { name: 'Alice Old', email: 'alice@example.com' })
      p.siteAddress = '1 Old Road'
    })
    st().mutate((p) => {
      p.certificates = ['pat', 'eicr', 'fire-service'].map((form) => newCertificate(form, p, st().settings))
      // one has gone out, and on another somebody wrote who it is for themselves
      p.certificates[1].status = 'issued'
      p.certificates[2].data.clientName = 'The landlord'
    })
    const said = () => st().project!.certificates.map((c) => `${String(c.data.clientName)}, ${String(c.data.siteAddress)}, ${String(c.data.clientEmail)}`)
    const right = (name: string) => (p: { client: { name: string; email: string }; siteAddress: string }) => {
      Object.assign(p.client, { name, email: `${name.toLowerCase().replace(' ', '.')}@example.com` })
      p.siteAddress = `The house of ${name}`
    }
    const now = (name: string) => [`${name}, The house of ${name}, ${name.toLowerCase().replace(' ', '.')}@example.com`, 'Alice Old, 1 Old Road, alice@example.com', `The landlord, The house of ${name}, ${name.toLowerCase().replace(' ', '.')}@example.com`]
    await putIn(first, right('Alice New'))
    expect(said()).toEqual(now('Alice New'))
    // stepping back does not bring the first client back on any of them
    st().mutate((p) => void (p.ref = 'R1'))
    st().undo()
    expect(said()).toEqual(now('Alice New'))
    await st().closeProject()
    await putIn(first, right('Anne Third'))
    await st().openProject(first)
    expect(said()).toEqual(now('Anne Third'))
  })
})
