import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice, openApp } from '../platform/fakeDevice'
import { bothChanged, threeWays, tookIn, words } from './settle'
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
    st().ui.toast!.more!.run()
    expect(st().settings).toMatchObject({ certSeq: 9, company: { phone: '0113 496 0000', logo: 'data:image/png;base64,AAAA' } })
    st().changeSettings('Ann removed', (s) => void (s.engineers = s.engineers.filter((e) => e.id !== 'a')))
    st().setSettings((s) => void (s.engineers[0].position = 'Mate'))
    st().ui.toast!.more!.run()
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
    st().ui.toast!.more!.run()
    expect(foldersIn(filingOf(st().settings), undefined)).toEqual([id])
    expect(foldersIn(joinFiling(other, st().settings.filing)!, undefined)).toEqual([id])
    // one that was only just made goes again on both
    st().changeSettings('Schools added', (s) => void makeFolder(s, 'Schools'))
    const heard = structuredClone(filingOf(st().settings))
    vi.setSystemTime(Date.parse('2026-12-24T10:01:09Z'))
    st().ui.toast!.more!.run()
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
})
