// A sheet that goes on from a certificate and came as a file of its own: which certificates can have it, and what becomes of
// both. The PDFs in here are only the names of their pages, and what is on each page is made up.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice, openApp } from '../platform/fakeDevice'
import { fakeSheet, type FakeColumn } from './fakeSheet'
import type { Page } from './sheet'

const COLS: FakeColumn[] = [[['Circuit number'], 40, true], [['Circuit description'], 120, true], [['Overcurrent protective device', 'BS (EN)'], 60, true], [['Overcurrent protective device', 'Type'], 40, true], [['Overcurrent protective device', 'Rating (A)'], 60, true]]
function board(name: string, ...ways: string[][]): Page {
  const s = fakeSheet('')
  s.say('Tysoft EasyCert', 30, 830, 7)
  s.panel('', 'DISTRIBUTION BOARD DETAILS', 40).box('DB reference:', 100, 20, 120, name)
  return s.panel('', 'SCHEDULE OF CIRCUIT DETAILS', 200).table(10, 24, COLS, ways).page
}
function certificate(number: string): Page {
  const s = fakeSheet('ELECTRICAL INSTALLATION CERTIFICATE')
  s.say('Tysoft EasyCert', 30, 830, 7)
  s.box('Certificate Number:', 430, -24, 110, number)
  s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 20, 200, 'Pat Lowe')
  s.panel('2', 'DETAILS OF THE INSTALLATION', 60).box('Installation address:', 140, 20, 300, '7 Example Terrace, Sampleton, ZZ1 2AB')
  return s.panel('3', 'DESIGN, CONSTRUCTION, INSPECTION AND TESTING', 60).box('Name:', 80, 20, 150, 'Sam Carter').box('Date:', 340, 20, 80, '04/03/2026').page
}
const PAGES: Record<string, () => Page> = {
  first: () => certificate('000100200300'),
  db1: () => board('DB 1', ['1', 'Lights', '60898', 'B', '6'], ['2', 'Sockets', '60898', 'B', '32']),
  more1: () => board('DB 1', ['3', 'Shower', '61009', 'A', '40']),
  db2: () => board('DB 2', ['1', 'Garage', '60898', 'C', '16']),
}
/** Whether they can be put together. */
let joins = true
vi.mock('../platform/pdf', async (was) => ({
  ...(await was<object>()),
  openPdf: async (b: Blob) => {
    const names = (await b.text()).replace('%PDF ', '').split(' ')
    return {
      pages: names.length,
      words: async (n: number) => PAGES[names[n - 1]]().words.map((w) => ({ s: w.s, x: w.x, y: w.y, w: w.w, h: w.size })),
      drawn: async (n: number) => PAGES[names[n - 1]](),
      page: async () => undefined,
      join: async (others: Blob[]) => {
        if (!joins) throw new Error('It cannot be put together.')
        return new Blob([[await b.text(), ...(await Promise.all(others.map((o) => o.text()))).map((t) => t.replace('%PDF ', ''))].join(' ')])
      },
      close() {},
    }
  },
}))

/** A browser turns a file into text for the store with this; there is none here. */
class Reader {
  result = ''
  onload = () => {}
  readAsDataURL(b: Blob) {
    void b.text().then((t) => {
      this.result = `data:${b.type};base64,${btoa(t)}`
      this.onload()
    })
  }
}
async function app() {
  const useStore = await openApp()
  const bring = await import('./bring')
  const further = await import('./further')
  const S = () => useStore.getState()
  /** A file as it is once it has been read, on its way to a job. */
  const file = async (pages: string, job = '') => ({ ...(await bring.readIn([new File([`%PDF ${pages}`], `${pages}.pdf`, { type: 'application/pdf' })])), job })
  return { S, file, ...bring, ...further }
}
beforeEach(() => {
  joins = true
  fakeDevice()
  vi.stubGlobal('FileReader', Reader)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

type Boards = { f: { name: string }; circuits: { no: string; desc: string; type: string }[] }[]
const ways = (data: Record<string, unknown>) => (data.boards as Boards).map((b) => [b.f.name, b.circuits.map((c) => `${c.no} ${c.desc} ${c.type}`)])

describe('a further sheet', () => {
  it('can go with any certificate that has a place for what is on it', async () => {
    const { takes, moreSaid } = await app()
    expect(['eic', 'eicr', 'meiwc-many', 'meiwc', 'fire-service'].map((formId) => takes({ formId }, 'sheet-board'))).toEqual([true, true, true, false, false])
    expect(['eicr', 'fire-service', 'visual', 'eic', 'danger'].map((formId) => takes({ formId }, 'sheet-observations'))).toEqual([true, true, true, false, false])
    expect(['el-completion', 'eic'].map((formId) => takes({ formId }, 'sheet-deviations'))).toEqual([true, false])
    // whatever there is to say about one is kept with any of them, and no sheet goes with another
    expect(['eic', 'danger', 'sheet-comments', 'sheet-board'].map((formId) => takes({ formId }, 'sheet-comments'))).toEqual([true, true, false, false])
    expect(moreSaid('sheet-board')).toBe('More circuits')
  })

  it('that comes in with its certificate becomes a part of it, with its pages after the ones that were there', async () => {
    const a = await app()
    const [cert, sheet] = [await a.file('first db1'), await a.file('db2')]
    expect([cert.copy?.formId, sheet.copy?.formId]).toEqual(['eic', 'sheet-board'])
    const got = await a.bringIn([sheet, cert].map((x) => (x === sheet ? { ...x, onto: { cert: cert.key } } : x)))
    expect(got.done).toHaveLength(1)
    await a.S().openProject(got.done[0].job)
    const [c, ...others] = a.S().project!.certificates
    expect(others).toEqual([])
    expect(ways(c.data)).toEqual([['DB 1', ['1 Lights B', '2 Sockets B']], ['DB 2', ['1 Garage C']]])
    expect(c.from!.pdf.pages).toBe(3)
    // either file is known if it is chosen again
    const { marks, read, kinds } = await a.alreadyHere()
    expect([cert, sheet].map((x) => marks.get(x.pdf!.mark)?.cert)).toEqual([c.id, c.id])
    expect([read.map((r) => r.what), [...kinds]]).toEqual([['EIC 000100200300'], ['eic']])
  })

  it('that goes with one that is here is added to it, what was put right on that stays, and it can all be taken back', async () => {
    const a = await app()
    const { done } = await a.bringIn([await a.file('first db1')])
    await a.S().openProject(done[0].job)
    const now = () => a.S().project!.certificates[0]
    a.S().mutate((d) => {
      const c = d.certificates[0]
      // one that was brought in before goes on reading as it did
      c.from!.standard = 'BS 7671, as it was read then'
      c.data.clientName = 'Pat Lowe-Smith'
      ;(c.data.boards as Boards)[0].circuits[0].desc = 'Lights, upstairs'
    })
    const was = structuredClone(now())
    const onto = { cert: was.id, job: done[0].job }
    const got = await a.bringIn([{ ...(await a.file('more1')), onto }, { ...(await a.file('db2')), onto }])
    expect(got).toMatchObject({ missed: 0, made: [], done: [{ cert: was.id }] })
    expect(now().data.clientName).toBe('Pat Lowe-Smith')
    expect(now().from!.standard).toBe('BS 7671, as it was read then')
    // the letter that could not be right was put right on the way in, and went to the RCD that it is of: that is kept with it
    expect(ways(now().data)).toEqual([['DB 1', ['1 Lights, upstairs B', '2 Sockets B', '3 Shower B']], ['DB 2', ['1 Garage C']]])
    expect(now().from!.fixed).toEqual([{ at: 'b0:r2:type', was: 'A', now: 'B' }, { at: 'b0:r2:rcdType', was: '', now: 'A' }])
    expect(now().from!.pdf).toMatchObject({ pages: 4, name: 'first db1.pdf' })
    expect(now().from!.pdf.id).not.toBe(was.from!.pdf.id)
    await a.takeBack(got)
    expect(now()).toEqual(was)
  })

  it('comes in by itself where nobody has said which it goes with, or the two cannot be put together', async () => {
    const a = await app()
    const alone = await a.bringIn([await a.file('db2')])
    await a.S().openProject(alone.done[0].job)
    expect(a.S().project!.certificates.map((c) => c.formId)).toEqual(['sheet-board'])
    joins = false
    const [cert, sheet] = [await a.file('first db1'), await a.file('more1')]
    const got = await a.bringIn([cert, { ...sheet, onto: { cert: cert.key } }])
    expect(got).toMatchObject({ missed: 0 })
    expect(got.done).toHaveLength(2)
  })
})

describe('what a certificate says once more has been put on it', () => {
  it('is what is on the new pages as well, with anything that was put right by hand left as it is', async () => {
    const { withMore } = await app()
    const was = { a: 'one', obs: [{ n: '1' }], also: 'Colour: red' }
    const now = { a: 'one', obs: [{ n: '1' }, { n: '2' }], also: 'Colour: red\nShape: round', comments: 'New' }
    expect(withMore({ ...was, a: 'two' }, was, now)).toEqual({ ...now, a: 'two' })
    expect(withMore({ ...was, obs: [], also: 'Colour: blue' }, was, now)).toEqual({ ...now, obs: [{ n: '2' }], also: 'Colour: blue\nShape: round' })
    // a board that has been taken off since stays off
    const b = (name: string, ...circuits: string[]) => ({ id: name, f: { name }, circuits: circuits.map((no) => ({ no })) })
    expect(withMore({ boards: [] }, { boards: [b('A', '1')] }, { boards: [b('A', '1', '2'), b('B', '1')] })).toEqual({ boards: [b('B', '1')] })
    // and nothing is written on one that the new pages say nothing about
    expect(withMore({ a: 'x' }, { a: 'y' }, { a: 'y' })).toEqual({ a: 'x' })
  })
})
