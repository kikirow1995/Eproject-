// The electrical installation certificate, the condition reports and their extra sheets, from starting one to what the
// customer is handed.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { pretendSmall } from '../platform/small'
import { newCertificate } from './autofill'
import { askNow, atOrigin, byCircuit, fedFrom, follows, ORIGIN, unsaid, withRcd, withSpd } from './boardAsks'
import { checkCertificate, lookOver } from './check'
import { forAll, putForAll, putWorked } from './circuitAsks'
import { beginsWith } from './covers'
import { itemHere } from './itemhere'
import { formOf, pickOf } from './forms'
import { recordRest } from './lists'
import { beforeIssue } from './looked'
import { LAID } from './names'
import { buildPdf } from './pdf'
import { OBS_LIBRARY } from './phrases'
import { workedOut } from './quick'
import { boxesById, keepInStep, mayBeNa, offersFor } from './quickOffers'
import { boardGaps, putUsual, quickSteps } from './quickSteps'
import { boards, codedSchedule, itemLabel, newBoard, partsOn, sigKey, type BoardSched, type FormDef, type Row } from './schema'
import { evened, filled } from './schedulePdf'
import { FITTED, USUAL, usualRows } from './usual'
import { keepStep, MANY, stepLeft } from './whereLeft'

const S = defaultSettings()
const REPORTS = ['eicr', 'eicr:rented', 'eicr:full']
const ALL = [...REPORTS, 'eic', 'eic:one']

interface Said {
  text: string
  y: number
}
/** What is written on each page, in the order that it is drawn in, with how far up the page it is. */
async function pages(c: Certificate, p: Project = newProject('A made-up job'), f: FormDef = formOf(c)!): Promise<{ wide: boolean; all: Said[] }[]> {
  const doc = await buildPdf(c, f, { ...p, certificates: [] }, S)
  return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x, i) => {
    const info = doc.getPageInfo(i + 1).pageContext as unknown as { mediaBox: { topRightX: number; topRightY: number } }
    const all: Said[] = []
    let y = 0
    for (const m of (x ?? []).join('\n').matchAll(/(?:^|\s)[\d.-]+ ([\d.-]+) Td|\(((?:\\.|[^\\)])*)\) Tj/g)) {
      if (m[1] !== undefined) y = Number(m[1])
      else all.push({ text: m[2].replace(/\\(.)/g, '$1'), y })
    }
    return { wide: info.mediaBox.topRightX > info.mediaBox.topRightY, all }
  })
}
const texts = (x: { all: Said[] }) => x.all.map((t) => t.text)

/** So many circuits of a home on each of so many boards, tested. */
const boardsOf = (circuits: number, n: number): BoardSched[] =>
  Array.from({ length: n }, (_, b) => ({
    id: `b${b}`,
    f: { name: b ? `Board ${b + 1}` : 'Consumer unit', location: 'Under the stairs', phases: '1', zdb: '0.21', ipf: '1.8', phaseSeq: 'N/A', spdType: 'T2', polarity: 'Yes' },
    circuits: usualRows(Array.from({ length: circuits }, (_, i) => ({ id: USUAL[i % USUAL.length].id, name: `Circuit number ${i + 1}` })), 'rcbo', 0, false).map((r) => ({ ...r, r1r2: '0.3', zs: '0.5', pol: '✓' })),
  }))
/** One that is filled in and has gone out. */
function made(pick: string, circuits = 6, n = 1, data: Record<string, unknown> = {}, p = newProject('A made-up job')): Certificate {
  const form = pickOf(pick)!
  const c = newCertificate(pick, p, S)
  putUsual(form, c)
  for (const sec of partsOn(form, c.data)) {
    if (sec.kind === 'checklist') recordRest(c.data, sec, sec.items.filter((x) => !x.head && !x.note))
    if (sec.kind === 'signatures') for (const r of sec.roles) Object.assign(c.data, { [sigKey(r.id, 'name')]: 'Sam Carter', [sigKey(r.id, 'company')]: 'Carter Electrical', [sigKey(r.id, 'date')]: '2027-01-15' })
  }
  if (n) c.data.boards = boardsOf(circuits, n)
  return { ...c, status: 'issued', issued: '2027-01-15', laid: LAID, data: { ...c.data, ...data } }
}
/** What stands last on a page, over the line at the foot of it. */
const lastOn = (x: { all: Said[] }): string => {
  const foot = Math.min(...x.all.filter((t) => /^Page \d+ of \d+$/.test(t.text)).map((t) => t.y))
  const above = x.all.filter((t) => t.y > foot + 6)
  const low = Math.min(...above.map((t) => t.y))
  return above.filter((t) => t.y < low + 3).map((t) => t.text).join(' | ')
}

describe('the pages, with many circuits and with few', () => {
  it.each(ALL)('%s has no heading alone at the foot of one, and none with next to nothing on it', async (pick) => {
    const heads = new Set(pickOf(pick)!.sections.flatMap((s) => (s.kind === 'checklist' ? s.items.filter((x) => x.head).map((x) => x.text.slice(0, 24)) : [])))
    for (const n of [1, 2, 3])
      for (const circuits of [6, 12, 30]) {
        const all = await pages(made(pick, circuits, n))
        const what = `${pick}, ${circuits} circuits on ${n}`
        expect(all.filter((x) => x.wide).length, what).toBe(n * (circuits > 18 ? 2 : 1))
        for (const [i, x] of all.entries()) {
          const last = lastOn(x)
          expect(last === last.toUpperCase() && /[A-Z]{4}/.test(last), `${what}, page ${i + 1} ends with ${last}`).toBe(false)
          expect([...heads].some((h) => last.includes(h)), `${what}, page ${i + 1} ends with ${last}`).toBe(false)
          // the letterhead, the title and the foot take about nine of them
          expect(texts(x).length, `${what}, page ${i + 1}`).toBeGreaterThan(24)
        }
      }
  }, 90_000)

  it('has all that is said of a board in two rows over its circuits', async () => {
    const x = (await pages(made('eicr'))).at(-1)!
    // what the board is and what was found at it, and under that what it is protected by: each of them by its name
    const at = (label: string) => x.all.find((t) => t.text === label)!.y
    const line = (labels: string[]) => new Set(labels.map((l) => Math.round(at(l))))
    expect([line(['Designation', 'Location', 'Zdb', 'Ipf']).size, line(['BS (EN)', 'Idn', 'Type(s)']).size]).toEqual([1, 1])
    expect(at('Designation') - at('BS (EN)')).toBeGreaterThan(10)
    for (const name of ['Distribution', 'At the', 'Supply', 'RCD', 'SPD']) expect(texts(x), name).toContain(name)
  })

  it('shares the circuits of a large board out, so that the last page is not left with one', async () => {
    const long = boardsOf(30, 1)
    // two lines to each takes them on to a third page
    long[0].circuits = long[0].circuits.map((r) => ({ ...r, desc: `${r.desc} and the store that is behind it` }))
    const wide = (await pages(made('eicr', 0, 1, { boards: long }))).filter((x) => x.wide)
    const on = wide.map((x) => texts(x).filter((t) => /^Circuit number \d+/.test(t)).length)
    expect(on.reduce((n, x) => n + x, 0)).toBe(30)
    expect(Math.min(...on)).toBeGreaterThanOrEqual(5)
    // and those before the last have no empty lines at the foot of them
    expect(filled([6.4, 6.4], 40, true)).toEqual({ rows: [20, 20], blank: 0 })
    expect(evened([[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [12]], Array(13).fill(6), 40).map((x) => x.length)).toEqual([8, 5])
    // as far as there is room for them over the testers
    expect(evened([[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [12]], Array(13).fill(6), 13).map((x) => x.length)).toEqual([11, 2])
    expect(evened([[0, 1, 2]], [6, 6, 6], 40)).toEqual([[0, 1, 2]])
  })

  it('gives a long remark the room that short names leave, so that eight circuits stay on the one page', async () => {
    const SAID = ['R1+R2 calculated from the ring, (r1 + r2) ÷ 4; Zs calculated (Zdb + R1+R2)', 'Zs calculated (Zdb + R1+R2)']
    const of = (desc: string) => [{ ...boardsOf(8, 1)[0], circuits: boardsOf(8, 1)[0].circuits.map((r, i) => ({ ...r, desc: `${desc} ${i + 1}`, remarks: SAID[i < 2 ? 0 : 1] })) }]
    const wide = async (desc: string) => (await pages(made('sheet-board', 0, 1, { belongsTo: 'EICR-0007', boards: of(desc) }))).filter((x) => x.wide)
    const short = await wide('Sockets')
    expect(short).toHaveLength(1)
    // a name that needs its room keeps it
    const long = (await wide('Sockets in the hall, the landing and the two rooms over the shop')).flatMap(texts)
    expect(long.join(' ')).toContain('Sockets in the hall, the')
  })

  it('ends one with no board yet among the rest, and not with a page that says only that', async () => {
    for (const pick of ALL) {
      const all = await pages({ ...made(pick, 0, 0), status: 'draft', issued: undefined, laid: undefined })
      const on = all.findIndex((x) => texts(x).includes('No schedule recorded on this certificate.'))
      expect(on, pick).toBeGreaterThan(-1)
      expect(all[on].wide, pick).toBe(false)
      expect(texts(all[on]).length, pick).toBeGreaterThan(24)
    }
  })

  it('says over the page what is signed for there', async () => {
    const people = { designShared: 'Yes', [sigKey('design2', 'name')]: 'Jo Fields', [sigKey('design', 'name')]: 'Pat Example', [sigKey('construction', 'name')]: 'Jo Fields' }
    let over = 0
    // where the page ends depends on how much there is before them
    for (let n = 0; n < 60; n += 3) {
      const all = await pages(made('eic', 6, 1, { ...people, extent: 'A new consumer unit, and every circuit tested before it was put back on. '.repeat(n) }))
      const on = all.filter((x) => texts(x).some((t) => /^For the (design|construction|inspection)/.test(t)))
      if (on.length > 1) over++
      for (const x of on) expect(texts(x).some((t) => t.startsWith('DECLARATIONS')), `with ${n} lines before them`).toBe(true)
    }
    expect(over).toBeGreaterThan(0)
  })

  it('has a long address and a long name whole at the top of it', async () => {
    const p = newProject('A made-up job')
    Object.assign(p, { siteAddress: 'Flat 12B, The Old Grain Warehouse, 148 to 152 Lower Canal Street, Sampletown-on-the-Water', sitePostcode: 'SA1 1AA', client: { name: 'Mrs Alexandra Featherstonehaugh-Cholmondeley and Mr Jonathan Featherstonehaugh-Cholmondeley' } })
    for (const pick of ALL) {
      const first = texts((await pages(made(pick, 6, 1, {}, p), p))[0])
      const strip = first.slice(0, first.indexOf('COMPANY DETAILS')).join(' ')
      for (const x of ['148 to 152 Lower Canal Street', 'Sampletown-on-the-Water', 'SA1 1AA', 'Jonathan Featherstonehaugh-Cholmondeley']) expect(strip, pick).toContain(x)
    }
  })
})

describe('an extra sheet for a board', () => {
  it('is the board itself, with what it belongs with over it, and no page before it', async () => {
    const c = made('sheet-board', 6, 2, { belongsTo: 'EICR-0007', clientName: 'Pat Lowe', siteAddress: '14 Example Street, Sampletown' })
    const all = await pages(c)
    expect(all.map((x) => x.wide)).toEqual([true, true])
    for (const x of all) {
      expect(texts(x).filter((t) => ['Belongs with', 'EICR-0007', 'Pat Lowe', '14 Example Street, Sampletown', 'Sam Carter'].includes(t))).toHaveLength(5)
      expect(texts(x).some((t) => t.startsWith('This sheet is part of the certificate whose number is on it'))).toBe(true)
    }
    expect(all.map((x) => texts(x).filter((t) => /^Page/.test(t)))).toEqual([['Page 1 of 2'], ['Page 2 of 2']])
    // begun, with no board on it yet, it is a page as any other
    expect((await pages({ ...made('sheet-board', 0, 0), status: 'draft', issued: undefined, laid: undefined })).map((x) => x.wide)).toEqual([false])
  })
})

describe('the main switch', () => {
  const said = (was: Record<string, unknown>, now: Record<string, unknown>) => {
    const d = { ...was, ...now }
    keepInStep(pickOf('eic')!, was, d)
    return [d.mainRcdType, d.mainFuse]
  }
  it('has no RCD in it where it is made to the standard of a plain switch, and nobody is asked for one', () => {
    expect(said({}, { mainBs: 'BS EN 60947-3' })).toEqual(['N/A', undefined])
    expect(said({}, { mainBs: 'BS EN 60898' })).toEqual(['N/A', undefined])
    // an RCD has no fuse or setting of its own, and its type is on the front of it for somebody to say
    expect(said({}, { mainBs: 'BS EN 61008' })).toEqual([undefined, 'N/A'])
    // one to 60947-2 can have an RCD built in, and an RCBO is both
    expect(said({}, { mainBs: 'BS EN 60947-2' })).toEqual([undefined, undefined])
    expect(said({}, { mainBs: 'BS EN 61009' })).toEqual([undefined, undefined])
  })
  it('leaves what somebody has said alone, and takes back what it said itself', () => {
    expect(said({ mainRcdType: 'A' }, { mainBs: 'BS EN 60947-3' })).toEqual(['A', undefined])
    expect(said({ mainBs: 'BS EN 60947-3', mainRcdType: 'N/A' }, { mainBs: 'BS EN 61008' })).toEqual(['', 'N/A'])
  })
  it('is asked for no more than what it is, where it is a plain one', () => {
    const form = pickOf('eic')!
    const p = newProject('A made-up job')
    const c = newCertificate('eic', p, S)
    putUsual(form, c)
    const was = { ...c.data }
    Object.assign(c.data, { mainBs: 'BS EN 60947-3' })
    keepInStep(form, was, c.data)
    const asked = quickSteps(form, c, p, S, { was: new Set(), found: [] }).flatMap((x) => x.boxes.filter((b) => b.asked && b.empty).map((b) => b.f.id))
    expect(asked.filter((id) => ['mainRcdType', 'mainIdn', 'mainDelay', 'mainTime', 'mainRcdKa'].includes(id))).toEqual([])
    expect(asked).toContain('mainRating')
  })
})

describe('the type of the RCDs, and what the devices can break', () => {
  const picks = USUAL.slice(0, 4)
  const says = (rows: Record<string, string>[]) => [...new Set(rows.map((r) => `${r.rcdType} ${r.ka}`))]
  it('is read off the front of them once for all of them, and never taken as read on a report', () => {
    expect(says(usualRows(picks, 'rcbo', 0, true))).toEqual([' '])
    expect(says(usualRows(picks, 'rcbo', 0, true, { rcdType: 'AC', ka: '6' }))).toEqual(['AC 6'])
    expect(says(usualRows(picks, 'rcd', 0, true, { rcdType: 'A' }))).toEqual(['A '])
    // the letter of an RCD is never that of the breaker beside it
    expect(new Set(usualRows(picks, 'rcbo', 0, true, { rcdType: 'A', ka: '6' }).map((r) => r.type))).toEqual(new Set(['B']))
    // where there is none, there is none to say it of, and a rewirable fuse goes by its carrier
    expect(says(usualRows(picks, 'mcb', 0, true, { rcdType: 'A', ka: '10' }))).toEqual(['N/A 10'])
    expect(says(usualRows(picks, 'fuse', 0, true, { rcdType: 'A', ka: '10' }))).toEqual(['N/A '])
    // a new board has what is fitted now, until its presses say otherwise
    expect(says(usualRows(picks, 'rcbo', 0, false))).toEqual([`${FITTED.rcdType} ${FITTED.ka}`])
    expect(says(usualRows(picks, 'rcbo', 0, false, { ka: '10' }))).toEqual([' 10'])
  })
  it('is asked for all of them at once where nobody has said, and then the check has nothing more to ask about it', () => {
    const c = made('eicr:rented', 0, 1)
    c.data.boards = [{ id: 'b', f: { name: 'Consumer unit', phases: '1', zdb: '0.2', ipf: '1.2', polarity: 'Yes' }, circuits: usualRows(picks, 'rcbo', 0, true) }]
    const p = { ...newProject('A made-up job'), certificates: [c] }
    const asks = () => checkCertificate(formOf(c)!, c, p).filter((x) => x.text.includes('type of the RCD')).length
    expect(asks()).toBeGreaterThan(0)
    const list = c.data.boards as BoardSched[]
    const at = forAll(list).slice(0, 2)
    expect(at.map((x) => [x.says, x.n, x.unit])).toEqual([['RCD type', 4, undefined], ['Breaking capacity', 4, 'kA']])
    // nothing goes in until one of them has been pressed
    expect(putForAll(list, 'rcdType')).toEqual(list)
    c.data.boards = putForAll(putForAll(list, 'rcdType', undefined, 'A'), 'ka', undefined, '6')
    expect(says((c.data.boards as BoardSched[])[0].circuits)).toEqual(['A 6'])
    expect(asks()).toBe(0)
    expect(forAll(c.data.boards as BoardSched[]).some((x) => x.id === 'rcdType' || x.id === 'ka')).toBe(false)
  })
})

describe('a board that nobody has drawn', () => {
  const form = pickOf('eicr')!
  const supply = { liveConductors: '1-phase, 2-wire', supplyBs: 'BS 1361', supplyType: '2', supplyRating: '60', ze: '0.21', ipf: '1.8', polaritySupply: 'Yes', mainLocation: 'Meter cupboard', mainBs: 'BS EN 60947-3', mainRating: '100', mainRcdType: 'N/A' }
  const board = (id: string, f: Record<string, string> = {}, circuits = usualRows(USUAL.slice(0, 5), 'rcbo', 0, true)): BoardSched => ({ ...newBoard(supply, id), f: { ...newBoard(supply, id).f, ...f }, circuits })

  it('has what the certificate says of the supply and of the main switch once it is said to be at the origin, and only its surge device is left to ask', () => {
    const b = board('a')
    expect(askNow(b)).toEqual(['suppliedFrom', 'location', 'spdType'])
    const at = fedFrom(b, atOrigin(supply))
    expect(at.f).toEqual({
      name: 'Consumer unit', phases: '1', suppliedFrom: ORIGIN, location: 'Meter cupboard', zdb: '0.21', ipf: '1.8', polarity: 'Yes', phaseSeq: 'N/A',
      ocpdBs: 'BS 1361', ocpdType: '2', ocpdRating: '60', rcdBs: 'N/A', rcdType: 'N/A', rcdRating: 'N/A', rcdIdn: 'N/A',
    })
    expect(boardGaps(at)).toEqual(['spdType'])
    expect(boardGaps(withSpd(at, 'N/A'))).toEqual([])
    expect(withSpd(at, 'N/A').f.spdStatus).toBe('N/A')
    // with one there, what it shows is still to be looked at
    expect(boardGaps(withSpd(withSpd(at, 'N/A'), 'T2'))).toEqual(['spdStatus'])
  })
  it('says nothing over what somebody has written, and a second one is not where the main switch is', () => {
    const b = fedFrom(board('a', { location: 'Hall', zdb: '0.3', ocpdRating: '80' }), atOrigin(supply))
    expect([b.f.location, b.f.zdb, b.f.ocpdRating, b.f.ipf]).toEqual(['Hall', '0.3', '80', '1.8'])
    expect(atOrigin(supply, [fedFrom(board('a'), atOrigin(supply))]).location).toBe('')
  })
  it('has an RCD for the whole of it where the main switch is one', () => {
    const b = fedFrom(board('a'), atOrigin({ ...supply, mainBs: 'BS EN 61008', mainRcdType: 'A', mainRating: '80', mainIdn: '100' }))
    expect([b.f.rcdBs, b.f.rcdType, b.f.rcdRating, b.f.rcdIdn]).toEqual(['BS EN 61008', 'A', '80', '100'])
  })
  it('that is fed from another one has the device of the circuit that feeds it, in the words of a drawn job', () => {
    const [main, far] = [fedFrom(board('a'), atOrigin(supply)), board('b', { name: 'Garage' })]
    const by = byCircuit(main, main.circuits[3])
    const b = fedFrom(far, by)
    expect([b.f.suppliedFrom, b.f.ocpdBs, b.f.ocpdType, b.f.ocpdRating]).toEqual(['Consumer unit circuit 4', 'BS EN 61009', 'B', '32'])
    // nothing of the supply is taken for what is read there
    expect(unsaid(b)).toEqual(['location', 'rcdType', 'spdType'])
    expect(boardGaps(b)).toContain('zdb')
    // pressed by mistake, it goes again with what came with it
    expect(fedFrom(fedFrom(far, atOrigin(supply)), by, atOrigin(supply)).f).toEqual({ ...b.f, location: '', zdb: '', ipf: '', polarity: '', rcdBs: '', rcdType: '', rcdRating: '', rcdIdn: '' })
    expect(follows(b, [main, b], supply)).toEqual(by)
  })
  it('asks for the device that feeds it, and for an RCD, only where neither is known', () => {
    const b = fedFrom(board('a'), atOrigin({}))
    expect(askNow(b)).toEqual(['location', 'ocpdBs', 'ocpdType', 'ocpdRating', 'rcdType', 'spdType'])
    expect(askNow(withRcd(b, 'N/A'))).toEqual(['location', 'ocpdBs', 'ocpdType', 'ocpdRating', 'spdType'])
    expect(askNow(withRcd(withRcd(b, 'N/A'), 'A'))).toEqual(['location', 'ocpdBs', 'ocpdType', 'ocpdRating', 'rcdBs', 'rcdRating', 'rcdIdn', 'spdType'])
  })
  it('stays the same as the supply when that is put right, a letter at a time, unless it was given another', () => {
    let d: Record<string, unknown> = { ...supply, supplyBs: '', boards: [fedFrom(board('a'), atOrigin({ ...supply, supplyBs: '' })), fedFrom(board('b', { ocpdBs: 'BS 88-2' }), atOrigin(supply))] }
    for (const supplyBs of ['B', 'BS', 'BS ', 'BS 88-3', '', 'BS 1361']) {
      const was = { ...d }
      d = { ...d, supplyBs }
      keepInStep(form, was, d)
    }
    expect((d.boards as BoardSched[]).map((b) => b.f.ocpdBs)).toEqual(['BS 1361', 'BS 88-2'])
    const was = { ...d }
    keepInStep(form, was, Object.assign(d, { mainBs: 'BS EN 61008', mainRcdType: 'A', mainIdn: '30' }))
    expect((d.boards as BoardSched[])[0].f).toMatchObject({ rcdBs: 'BS EN 61008', rcdType: 'A', rcdIdn: '30' })
  })
  it('has the Zdb and the Ipf of the supply for as long as those are what it was given, and so do the figures that come from them', () => {
    const form = pickOf('eicr')!
    const ring = putWorked({ no: '1', desc: 'Sockets', r1r2: '0.30' }, 'zs', { v: '0.51', how: '', remark: 'Zs calculated (Zdb + R1+R2)' })
    const at = (id: string, more: Row = {}, row: Row = {}): BoardSched => ({ id, f: { ...fedFrom(board(id), atOrigin(supply)).f, ...more }, circuits: [{ ...ring, ...row }] })
    // one that was begun here, one where another Zdb was read, and one from the job
    let d: Record<string, unknown> = { ...supply, boards: [at('a'), at('b', { zdb: '0.24' }), at('c', {}, { cid: 'c1' })] }
    for (const ze of ['', '0', '0.', '0.1', '0.12']) {
      const was = d
      d = { ...d, ze }
      keepInStep(form, was, d)
    }
    expect(boards(d).map((b) => [b.f.zdb, b.circuits[0].zs])).toEqual([['0.12', '0.42'], ['0.24', '0.51'], ['0.21', '0.51']])
    const was = { ...d }
    keepInStep(form, was, Object.assign(d, { ipf: '2.4' }))
    expect(boards(d).map((b) => b.f.ipf)).toEqual(['2.4', '2.4', '1.8'])
  })
  it('has as many phases as the supply', () => {
    expect(['1-phase, 2-wire', '3-phase, 4-wire', '2-phase, 3-wire', 'Other', ''].map((liveConductors) => newBoard({ liveConductors }, 'a').f.phases)).toEqual(['1', '3', '2', '1', '1'])
  })
  it('is spoken of by the check until it has all been said, on a report of any sort', () => {
    for (const pick of ALL) {
      const c = made(pick, 0, 1, supply)
      c.data.boards = [board('a')]
      const p = { ...newProject('A made-up job'), certificates: [c] }
      const says = () => checkCertificate(formOf(c)!, c, p).filter((x) => x.code === 'board-gaps').map((x) => x.text)
      expect(says()).toEqual(['Consumer unit: no supply source, location, supply device, board RCD, surge device, Zdb, Ipf or supply polarity recorded.'])
      c.data.boards = [withSpd(fedFrom(board('a'), atOrigin(c.data)), 'N/A')]
      expect(says(), pick).toEqual([])
    }
  })
  it('of small work says which one it was and what was read there, and nobody is asked for more', () => {
    const c = made('meiwc-many', 0, 0, {})
    c.data.boards = [board('a')]
    const p = { ...newProject('A made-up job'), certificates: [c] }
    expect(checkCertificate(formOf(c)!, c, p).filter((x) => x.code === 'board-gaps').map((x) => x.text)).toEqual(['Consumer unit: no Zdb, Ipf or supply polarity recorded.'])
    expect(boardGaps(board('a'), false)).toEqual(['zdb', 'ipf', 'polarity'])
  })
  it('is asked how many points each of its circuits serves, and one that is for one thing has one', () => {
    const rows = usualRows(USUAL, 'rcbo', 0, true)
    expect(rows.filter((r) => r.points).map((r) => [r.desc, r.points])).toEqual([['Cooker', '1'], ['Shower', '1'], ['Immersion heater', '1'], ['Car charger', '1']])
  })
})

describe('what is printed for what nobody filled in', () => {
  it('has the one tester against every test, and nothing measured of a rod that is not there', async () => {
    const at = async (c: Certificate) => {
      const all = texts((await pages(c)).at(-1)!)
      const boxes = all.slice(all.indexOf('TEST INSTRUMENTS USED (SERIAL OR ASSET NUMBERS)'), all.indexOf('TESTED BY') - 1).join(' ')
      return /Continuity (.+) Insulation resistance (.+) Earth fault loop impedance (.+) RCD (.+) Earth electrode resistance (.+)$/.exec(boxes)?.slice(1)
    }
    const tester = { instMft: 'Tester 41', instContinuity: '', instInsulation: '', instLoop: '', instRcd: '', instElectrode: '' }
    for (const pick of ALL) {
      expect(await at(made(pick, 6, 1, { ...tester, meansEarthing: 'Distributor\'s facility' })), pick).toEqual(['Tester 41', 'Tester 41', 'Tester 41', 'Tester 41', 'N/A'])
      expect(await at(made(pick, 6, 1, { ...tester, instLoop: 'Tester 7', meansEarthing: 'Installation earth electrode' })), pick).toEqual(['Tester 41', 'Tester 41', 'Tester 7', 'Tester 41', 'Tester 41'])
    }
    // a copy of what another app made says what that one said, and so does one that went out before
    const copy = { ...made('eicr', 6, 1, tester), from: { app: 'Another app', standard: 'BS 7671:2018' } } as Certificate
    expect((await pages(copy)).at(-1)!.all.filter((x) => x.text === 'Tester 41')).toHaveLength(1)
  })
  it('leaves out who lives there and how to ring them where nobody has said, and has them where somebody has', async () => {
    for (const pick of ALL) {
      const first = async (data: Record<string, unknown>) => texts((await pages(made(pick, 6, 1, { clientName: 'Mrs Smith', clientPhone: '', clientEmail: '', occupier: '', ...data })))[0])
      const none = await first({})
      const n = (list: string[], label: string) => list.filter((x) => x === label).length
      // the firm has an email of its own on the same page
      for (const [id, label, v] of [['clientPhone', 'Telephone', '01632 960555'], ['clientEmail', 'Email', 'mrs@smith.example'], ...(pick.startsWith('eicr') ? [['occupier', 'Occupier', 'Mr Jones']] : [])]) {
        const some = await first({ [id]: v })
        expect([n(some, label) - n(none, label), n(some, v), n(none, v)], `${pick} ${label}`).toEqual([1, 1, 0])
      }
    }
  })
})

describe('a figure that was worked out', () => {
  const form = pickOf('eicr')!
  const ring: Row = { no: '1', desc: 'Sockets', bs: 'BS EN 61009', type: 'B', rating: '32', r1: '0.45', rn: '0.45', r2: '0.74' }
  const begun = (more: Row = {}): Record<string, unknown> => ({ ze: '0.21', boards: [{ id: 'b0', f: { name: 'Consumer unit', zdb: '0.21' }, circuits: [{ ...ring, ...more }] }] })
  const line = (d: Record<string, unknown>) => boards(d)[0].circuits[0]
  /** What it comes to once something has been written on the line, or at the board. */
  const after = (was: Record<string, unknown>, to: Row, at: Row = {}): Record<string, unknown> => {
    const d = { ...was, boards: boards(was).map((b) => ({ ...b, f: { ...b.f, ...at }, circuits: b.circuits.map((r) => ({ ...r, ...to })) })) }
    keepInStep(form, was, d)
    return d
  }
  const worked = (d: Record<string, unknown>, col: string): Record<string, unknown> => {
    const next = { ...d, boards: boards(d).map((b) => ({ ...b, circuits: b.circuits.map((r) => putWorked(r, col, workedOut(r, col, b.f)!)) })) }
    keepInStep(form, d, next)
    return next
  }
  const both = worked(worked(begun({ remarks: 'Kitchen and hall' }), 'r1r2'), 'zs')
  const SAYS = { r1r2: 'R1+R2 calculated from the ring, (r1 + r2) ÷ 4', zs: 'Zs calculated (Zdb + R1+R2)' }

  it('says so, and goes with what it was worked out from', () => {
    expect(line(both)).toMatchObject({ r1r2: '0.30', zs: '0.51', remarks: `Kitchen and hall; ${SAYS.r1r2}; ${SAYS.zs}` })
    expect(line(after(both, {}, { zdb: '0.35' }))).toMatchObject({ zs: '0.65', remarks: line(both).remarks })
    expect(line(after(both, { r2: '0.95' }))).toMatchObject({ r1r2: '0.35', zs: '0.56' })
    // a box that is empty for a moment, while another figure is being written in it, changes nothing by itself
    const empty = after(both, {}, { zdb: '' })
    expect(line(empty).zs).toBe('0.51')
    expect(line(after(empty, {}, { zdb: '0.35' })).zs).toBe('0.65')
  })
  it('is no longer said to be one once somebody writes what they read in its place', () => {
    expect(line(after(both, { zs: '0.61' }))).toMatchObject({ zs: '0.61', remarks: `Kitchen and hall; ${SAYS.r1r2}` })
    // what was worked out from it goes on with it
    expect(line(after(both, { r1r2: '0.42' }))).toMatchObject({ r1r2: '0.42', zs: '0.63', remarks: `Kitchen and hall; ${SAYS.zs}` })
    // and what was read stays as it was read, whatever changes beside it
    const read = after(both, { zs: '0.61' })
    expect(line(after(read, {}, { zdb: '0.35' })).zs).toBe('0.61')
  })
  it('is left alone on another line that has come to stand in its place', () => {
    const was = { boards: [{ id: 'b0', f: { zdb: '' }, circuits: [line(both), { ...line(both), no: '2', desc: 'Upstairs', zs: '0.77' }] }] }
    const d = { boards: [{ ...was.boards[0], circuits: [was.boards[0].circuits[1]] }] }
    keepInStep(form, was, d)
    expect(line(d)).toEqual(was.boards[0].circuits[1])
  })
  it('is the same on a certificate that has its one circuit in boxes', () => {
    const mw = pickOf('meiwc')!
    const was = { ze: '0.21', r1r2: '0.30', zs: '0.51', circuitRemarks: SAYS.zs }
    const to = (more: Record<string, unknown>) => {
      const d: Record<string, unknown> = { ...was, ...more }
      keepInStep(mw, was, d)
      return d
    }
    expect(to({ zs: '0.61' })).toMatchObject({ zs: '0.61', circuitRemarks: '' })
    expect(to({ r1r2: '0.40' })).toMatchObject({ zs: '0.61', circuitRemarks: SAYS.zs })
  })
})

describe('what a report asks', () => {
  it.each(REPORTS)('on %s is the same whether the job has been drawn or not: when it was last inspected, and why it is again', (pick) => {
    const form = pickOf(pick)!
    for (const p of [buildDemo(), newProject('A made-up job')]) {
      const c = newCertificate(pick, p, S)
      putUsual(form, c)
      const boxes = quickSteps(form, c, p, S, { was: new Set(), found: [] }).flatMap((x) => x.boxes)
      for (const id of ['reason', 'inspDateFrom', 'extent', 'wiringAge', 'alterations', 'recordsAvailable', 'lastInspection']) expect(boxes.find((b) => b.f.id === id), id).toMatchObject({ asked: true, empty: true, free: false })
    }
    // who lives there is on the old sheet as well: it is one press, and is asked where the job does not say
    const empty = newProject('A made-up job')
    const c = newCertificate(pick, empty, S)
    putUsual(form, c)
    c.data.clientName = 'Mrs J Smith'
    const who = quickSteps(form, c, empty, S, { was: new Set(), found: [] })[0].boxes.find((b) => b.f.id === 'occupier')!
    expect(who).toMatchObject({ asked: true, empty: true, free: false })
    expect(offersFor(who.f, { form, cert: c, p: empty, s: S, today: '2026-12-31', time: '10:00' }).map((x) => x.says)).toEqual(['The client', 'Tenant', 'Nobody at present'])
    // there is always a reason for one, so that the press for all that is left leaves it alone
    expect(mayBeNa(boxesById(form).get('reason')!.f, form)).toBe(false)
  })
})

describe('an extra sheet', () => {
  it.each([['sheet-deviations', { 'tbl:deviations': [{ decl: 'Design', clause: '5.4', detail: 'Made up' }] }], ['sheet-observations', { obs: [{ code: 'C3', text: 'Made up', where: '' }] }], ['sheet-comments', { comments: 'Made up' }]] as const)('%s is not said to be complete with nothing on it', (pick, some) => {
    const form = pickOf(pick)!
    const p = newProject('A made-up job')
    const c = newCertificate(pick, p, S)
    c.data.belongsTo = 'EICR-0007'
    const said = () => checkCertificate(form, c, p).filter((r) => r.section === form.sections[1].id).map((r) => r.text)
    expect(said()).toHaveLength(1)
    Object.assign(c.data, structuredClone(some))
    expect(said()).toEqual([])
  })
  it('of circuits is begun with the ones that are on no certificate yet, where the rest are on one', () => {
    const p = buildDemo()
    expect(beginsWith('sheet-board', p)).toBeUndefined()
    const [first, second] = p.boards
    const on = (id: string) => p.circuits.filter((c) => c.boardId === id).map((c) => c.id)
    p.certificates.push({ ...newCertificate('eicr', p, S), number: 'EICR-0007', status: 'issued', issued: '2026-12-01', covers: on(first.id), whole: false } as Certificate)
    expect(beginsWith('sheet-board', p)).toEqual(on(second.id))
    // no other form is, and what somebody has asked for is what they get
    expect(beginsWith('eicr', p)).toBeUndefined()
    expect(beginsWith('sheet-board', p, on(first.id))).toEqual(on(first.id))
  })
  it('of observations says which item each is against by the number on the report that it goes with, and says none where that is not known', () => {
    const p = newProject('A made-up job')
    const [sheet, report, full] = ['sheet-observations', 'eicr', 'eicr:full'].map((x) => pickOf(x)!)
    const damaged = OBS_LIBRARY.find((x) => x.reg === '416.2.1' && x.code === 'C1')!.item!
    p.certificates.push({ ...newCertificate('eicr', p, S), number: 'EICR-0007' }, { ...newCertificate('eicr:full', p, S), number: 'EICR-0008' })
    const on = (no: string) => itemHere(sheet, { belongsTo: no }, p.certificates, damaged)
    const said = (f: FormDef) => itemLabel(damaged, codedSchedule(f)!.items)
    expect([on('EICR-0007'), on('EICR-0008'), on('EICR-0099'), on('')]).toEqual([said(report), said(full), '', ''])
    expect(new Set([damaged, said(report), said(full)]).size).toBe(3)
    // a report has the list itself, and keeps what the item is kept under
    expect(itemHere(report, {}, p.certificates, damaged)).toBe(damaged)
  })
  it('is offered the number of what it goes with, where that is on the job', () => {
    const p = newProject('A made-up job')
    const s = defaultSettings()
    p.certificates.push({ ...newCertificate('eicr', p, s), number: 'EICR-0007' })
    const form = pickOf('sheet-observations')!
    const c = newCertificate('sheet-observations', p, s)
    expect(offersFor(boxesById(form).get('belongsTo')!.f, { form, cert: c, p, s, today: '2026-12-31', time: '10:00' }).map((x) => x.says)).toEqual(['EICR-0007'])
  })
})

describe('the last press', () => {
  it.each(['eic', 'eic:one', 'eicr', 'eicr:rented'])('of %s never sends it out with nobody’s name to it, unless it is to be signed on paper', (pick) => {
    const c: Certificate = { ...made(pick), status: 'draft', issued: undefined }
    const p = { ...newProject('A made-up job'), certificates: [c] }
    const form = formOf(c)!
    const signs = form.sections.flatMap((x) => (x.kind === 'signatures' ? [x.id] : []))
    const roles = form.sections.flatMap((x) => (x.kind === 'signatures' ? x.roles : []))
    const open = () => lookOver(form, c, p, undefined, { ...S.company, name: 'Carter Electrical' }).open.filter((r) => signs.includes(r.section) || r.level !== 'error')
    const shown = new Set(open().map((r) => r.key))
    expect(beforeIssue(open(), signs, shown, false)).toBe('sign')
    expect(beforeIssue(open(), signs, shown, true)).toBeUndefined()
    // what has come up since it was last looked at comes first, also where it was looked at another day
    if (open().some((r) => !signs.includes(r.section))) expect(beforeIssue(open(), signs, new Set(), false)).toBe('look')
    for (const r of roles) Object.assign(c.data, { [sigKey(r.id, 'signature')]: 'data:image/png;base64,AAAA', [sigKey(r.id, 'date')]: '' })
    // signed with no day beside it, it asks about that
    expect(beforeIssue(open(), signs, shown, false)).toBe('sign')
    for (const r of roles) c.data[sigKey(r.id, 'date')] = '2026-06-01'
    expect(beforeIssue(open(), signs, shown, false)).toBeUndefined()
    // and with no name it goes nowhere, on paper either
    for (const r of roles) Object.assign(c.data, { [sigKey(r.id, 'name')]: '', [sigKey(r.id, 'signature')]: '' })
    expect(beforeIssue(open(), signs, shown, true)).toMatchObject({ stop: { code: 'no-name' } })
  })
})

describe('the place on the quick way', () => {
  beforeAll(() => pretendSmall(true))
  afterAll(() => pretendSmall(false))
  it('is kept on the device for each certificate, so that it is where it was once the app has been closed', () => {
    keepStep('a', { at: 'l:insp', seen: ['who', 'b:supply', 'l:insp'] })
    keepStep('b', { at: 'who', seen: [] })
    expect(stepLeft('a')).toEqual({ at: 'l:insp', seen: ['who', 'b:supply', 'l:insp'] })
    keepStep('a', { at: 'circuits', seen: ['who', 'b:supply', 'l:insp'] })
    expect([stepLeft('a')?.at, stepLeft('b')?.at, stepLeft('c')]).toEqual(['circuits', 'who', undefined])
    // for the last of them, and not for ever
    for (let i = 0; i < MANY; i++) keepStep(`x${i}`, { at: 'who', seen: [] })
    expect(stepLeft('a')).toBeUndefined()
  })
})
