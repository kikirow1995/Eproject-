// What takes a while to work out is worked out once for each time that something has changed, and not again for every letter that is
// typed, every line that asks for it or every page that is opened. And what comes of it is what always did.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { freeze, produce } from 'immer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newCertificate } from '../certs/autofill'
import { CertsTab } from '../certs/CertsTab'
import { pointCounts } from '../certs/covers'
import { dayInFull, daysInFull } from '../certs/front'
import { attention, registerRow } from '../certs/register'
import { calcAll } from '../elec/calc'
import { addDays, money } from '../model/basics'
import { dayShort, dayWord } from '../model/dates'
import { buildDemo } from '../model/demo'
import { defaultSettings, metaOf, useStore } from '../model/store'
import { toDo } from '../model/today'
import type { Project } from '../model/types'
import { useToDo } from './Today'

vi.mock('../certs/CertEditor', () => ({ CertEditor: ({ id }: { id: string }) => `This one is open: ${id}` }))
vi.mock('../certs/register', async (real) => {
  const was = await real<typeof import('../certs/register')>()
  return { ...was, attention: vi.fn(was.attention), registerRow: vi.fn(was.registerRow) }
})
vi.mock('../model/today', async (real) => {
  const was = await real<typeof import('../model/today')>()
  return { ...was, toDo: vi.fn(was.toDo) }
})

// what is drawn with no page to be on goes by the state that the store began with
const began = useStore.getInitialState()
const was = { ...began }
afterEach(() => {
  Object.assign(began, was)
  vi.clearAllMocks()
})
/** A house with three certificates begun on it. */
function house(): Project {
  const p = buildDemo()
  for (const k of ['eicr', 'eic', 'pat']) p.certificates.push(newCertificate(k, p, defaultSettings()))
  return freeze(p, true)
}

describe('the sums of a job', () => {
  it('are there still for the job as it was, for whatever holds that against the job as it is', () => {
    const then = house()
    const now = produce(then, (d) => void (d.circuits[0].test.r1r2 = 0.77))
    const [a, b] = [calcAll(then), calcAll(now)]
    expect(b).not.toBe(a)
    for (let i = 0; i < 3; i++) {
      expect(calcAll(then)).toBe(a)
      expect(calcAll(now)).toBe(b)
    }
    // none of it is held on to once another job is open
    calcAll(freeze({ ...buildDemo(), id: 'another' }, true))
    expect(calcAll(then)).not.toBe(a)
    // and what they come to is what they come to for a job that nothing has been kept for
    for (const p of [then, now]) expect([...calcAll(p)]).toEqual([...calcAll(structuredClone(p))])
  })
})

describe('how many points each circuit has', () => {
  it('is counted once, and afresh when something is drawn or taken away', () => {
    const p = house()
    const n = pointCounts(p)
    // a letter in a certificate leaves everything that is drawn as it was
    const typed = produce(p, (d) => void (d.certificates[0].data.extent = 'All of it'))
    expect(pointCounts(typed)).toBe(n)
    const x = p.points.find((q) => q.circuitId && q.kind === 'socket2')!
    const less = produce(p, (d) => void (d.points = d.points.filter((q) => q.id !== x.id)))
    expect(pointCounts(less).get(x.circuitId!)).toBe(n.get(x.circuitId!)! - 1)
    expect(pointCounts(p).get(x.circuitId!)).toBe(n.get(x.circuitId!))
  })

  it('is not mixed up with everything that is drawn on it, a panel’s loop as well', () => {
    const p = produce(house(), (d) => {
      const on = d.points.find((q) => q.circuitId)!
      d.points.push({ ...on, id: 'panel', kind: 'fire-panel' }, { ...on, id: 'head', kind: 'smoke' })
    })
    const id = p.points.find((q) => q.id === 'panel')!.circuitId!
    const [served, drawn] = [pointCounts(p).get(id)!, pointCounts(p, true).get(id)!]
    expect(drawn).toBeGreaterThan(served)
    expect([pointCounts(p).get(id), pointCounts(p, true).get(id)]).toEqual([served, drawn])
  })
})

describe('the list of the certificates on a job', () => {
  const drawn = (project: Project, certId?: string) => {
    Object.assign(began, { project, ui: { ...was.ui, screen: 'project', tab: 'certs', certId } })
    return renderToStaticMarkup(createElement(CertsTab))
  }
  it('is left alone while one of them is open, and is there with all of them once it is shut', () => {
    const p = house()
    const { id } = p.certificates[0]
    expect(drawn(p, id)).toBe(`This one is open: ${id}`)
    expect([vi.mocked(attention).mock.calls.length, vi.mocked(registerRow).mock.calls.length]).toEqual([0, 0])
    expect(drawn(p).match(/cx-card/g)).toHaveLength(p.certificates.length)
    expect(vi.mocked(attention)).toHaveBeenCalledTimes(p.certificates.length)
    // one that is not there any more is not an open one
    expect(drawn(p, 'gone').match(/cx-card/g)).toHaveLength(p.certificates.length)
  })
})

describe('what there is to do on Home', () => {
  it('is there at once for whoever comes back to it, and is worked out again when a job has changed', () => {
    const got: ReturnType<typeof useToDo>[] = []
    const Home = () => (got.push(useToDo()), null)
    const open = () => renderToStaticMarkup(createElement(Home))
    const m = { ...metaOf(house()), status: 'booked' as const, booked: { day: '2020-01-06' } }
    Object.assign(began, { index: [m] })
    open()
    open()
    expect(vi.mocked(toDo)).toHaveBeenCalledTimes(1)
    expect(got[0]).toBe(got[1])
    expect(got[0].length).toBeGreaterThan(0)
    Object.assign(began, { index: [m, { ...m, id: 'b', name: 'Another' }] })
    open()
    expect(vi.mocked(toDo)).toHaveBeenCalledTimes(2)
    expect(got[2].length).toBeGreaterThan(got[0].length)
  })
})

describe('a day and a price, as they are written', () => {
  it('say what they always did, on any day of any year', () => {
    const long = (v: string, how: Intl.DateTimeFormatOptions) => new Date(`${v}T12:00:00`).toLocaleDateString('en-GB', how)
    const today = '2026-07-15'
    for (let i = -500; i < 500; i++) {
      const v = addDays(today, i)
      const year = Math.abs(i) > 180 ? { year: 'numeric' as const } : {}
      if (Math.abs(i) > 1) expect(dayWord(v, today)).toBe(long(v, { weekday: 'short', day: 'numeric', month: 'short', ...year }))
      expect(dayShort(v, today)).toBe(long(v, { day: 'numeric', month: 'short', ...(v.startsWith('2026') ? {} : { year: 'numeric' }) }))
      expect(dayInFull(v)).toBe(long(v, { day: 'numeric', month: 'long', year: 'numeric' }))
    }
    expect([dayWord('', today), dayWord('soon', today), dayInFull('soon'), dayInFull('')]).toEqual(['', 'soon', 'soon', ''])
    expect(daysInFull('2026-02-28', '2026-03-03')).toBe('28 February to 3 March 2026')
    // one that is no day at all, as the 00/00/0000 of a certificate that another program made: it does not take the page down with it
    for (const v of ['0000-00-00', '2026-13-31']) expect([dayInFull(v), daysInFull(v, '2026-03-03')]).toEqual([long(v, {}), `${long(v, {})} to 3 March 2026`])
    for (const n of [0, 0.005, 0.1, 1, 12.345, 999.995, 1000, 1234567.891, -4.5, -1000]) expect(money(n)).toBe(`${n < 0 ? '−' : ''}£${Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
  })
})
