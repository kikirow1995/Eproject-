// What somebody who reads other people's certificates for a living would send back: figures that do not go together from one
// page to the next, and boxes that went out empty with nobody asked about them.

import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { addBoard, addCircuit, newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { newCertificate } from './autofill'
import { draftsFollow, followCert } from './both'
import { checkCertificate, lookOver } from './check'
import { crosses } from './cuts'
import { nextDue } from './due'
import { formOf, pickId, pickOf, PICKS } from './forms'
import { frontOf } from './front'
import { boardSays, circuitRow } from './gives'
import { copyCert } from './life'
import { LAID } from './names'
import { isUnwritten } from './parts'
import { buildPdf } from './pdf'
import { keepInStep } from './quickOffers'
import { beenTo, putUsual, quickSteps } from './quickSteps'
import { boards, type Row } from './schema'

const S = defaultSettings()
type Data = Record<string, unknown>

/** The example house, with a unit of its own for a car charger straight off the supply, beside the one that was there. */
function twoAtTheSupply(): { p: Project; charger: string } {
  const p = buildDemo()
  const { buildingId, levelId } = p.boards[0]
  const unit = addBoard(p, { buildingId, levelId, x: 1, y: 1, angle: 0, h: 1.5 }, { name: 'Charger unit', kind: 'consumer-unit', ways: 2, mainRating: 40, mainPoles: 2 })
  return { p, charger: addCircuit(p, unit.id, 'ev', { name: 'Second charge point' }).id }
}

/** What is written on each of its pages. */
async function wordsOf(c: Certificate, p: Project): Promise<string[][]> {
  const doc = await buildPdf(c, formOf(c)!, p, S)
  const pages = (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => (x ?? []).join('\n'))
  return pages.map((x) => [...x.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))
}

describe('the main switch on a certificate for some of the circuits', () => {
  const { p, charger } = twoAtTheSupply()
  const on = (scope?: string[], pick = 'eic') => newCertificate(pick, p, S, { scope })
  const named = (name: string) => p.circuits.find((c) => c.name === name)!.id

  it('is the one that they are behind, and not the first in the house', () => {
    expect(p.boards.filter((b) => b.fedBy === 'origin').map((b) => b.mainRating)).toEqual([100, 40])
    for (const pick of ['eic', 'eicr']) {
      expect(on([charger], pick).data).toMatchObject({ mainRating: '40', mainPoles: '2' })
      // for all of them, and for some of those on the first, or on one that is fed from it, it is as it was
      for (const scope of [undefined, [named('Cooker')], [named('Garage lights')], [charger, named('Cooker')]]) expect(on(scope, pick).data.mainRating, String(scope)).toBe('100')
    }
    expect(on([charger]).data.mainLocation).not.toBe(on().data.mainLocation)
  })
  it('stays that one when it is changed on the job, or on the certificate', () => {
    const c = on([charger])
    const job = produce(p, (d) => void (d.certificates = [c]))
    const now = draftsFollow(produce(job, (d) => void (d.boards.at(-1)!.mainRating = 63)), job)
    expect(now.certificates[0].data.mainRating).toBe('63')
    // the first one is another switch, and nothing to do with it
    expect(draftsFollow(produce(job, (d) => void (d.boards[0].mainRating = 80)), job).certificates[0].data.mainRating).toBe('40')
    const typed = produce(job, (d) => {
      const [mine] = d.certificates
      mine.gave = ['mainRating']
      const before = { ...mine.data }
      mine.data.mainRating = '32'
      followCert(d, before, mine)
    })
    expect(typed.boards.filter((b) => b.fedBy === 'origin').map((b) => b.mainRating)).toEqual([100, 32])
  })
})

describe('a box that would go out empty', () => {
  const p = buildDemo()
  /** What is asked about in these, in the words of the check. */
  const asked = (pick: string, data: Data = {}): string[] => {
    const c = newCertificate(pick, p, S)
    return checkCertificate(pickOf(pick)!, { ...c, data: { ...c.data, ...data } }, p).map((r) => r.text)
  }
  const about = (list: string[], words: RegExp) => list.filter((x) => words.test(x))

  it('is asked about on an installation certificate: what was there before, the demand, the poles and whether the earthing was verified', () => {
    const old = /Comments on the existing installation/
    expect(about(asked('eic', { workType: 'Addition to an existing installation' }), old)).toHaveLength(1)
    expect(about(asked('eic', { workType: 'New installation' }), old)).toEqual([])
    const rest = /Maximum demand|number of poles|verified/
    const none = { maxDemand: '', mainPoles: '', earthVerified: '', bondVerified: '' }
    for (const pick of ['eic', 'eic:one', 'eicr', 'eicr:full']) {
      expect(about(asked(pick, none), rest), pick).toEqual(['Nothing entered for “Maximum demand (load)”.', 'It is not said whether the connections of the earthing conductor and main bonding were verified.', 'Nothing entered for “Main switch: number of poles”.'])
      expect(about(asked(pick, { ...none, earthVerified: 'Yes' }), rest)).toContain('It is not said whether the connection of the main bonding was verified.')
      expect(about(asked(pick, { maxDemand: '60', mainPoles: '2', earthVerified: 'Yes', bondVerified: 'N/A' }), rest), pick).toEqual([])
    }
  })
  it('is asked about on a report: what is known of the installation, what could not be done, and why the next date', () => {
    expect(asked('eicr')).toEqual(expect.arrayContaining(['Nothing says how old the wiring is, whether it has been altered or whether there are records.', 'Nothing entered for “Operational limitations including the reasons”.', 'Nothing entered for “For the following reasons”.']))
    expect(asked('eicr', { wiringAge: '20', recordsAvailable: 'No' })).toContain('Nothing says whether it has been altered.')
    // who agreed to a limitation is only asked where there is one
    const who = /“Agreed with”/
    expect([undefined, 'None', 'No access to the loft'].map((v) => about(asked('eicr', { agreedLimitations: v }), who).length)).toEqual([0, 0, 1])
  })
  it('is asked about once where nothing says what any of it was tested with', () => {
    const tested = /^Nothing says what it was tested with/
    const none = Object.fromEntries(['instMft', 'instContinuity', 'instInsulation', 'instLoop', 'instRcd', 'instElectrode'].map((k) => [k, '']))
    for (const pick of ['eic', 'eicr', 'meiwc', 'meiwc-many', 'sheet-board']) {
      expect(about(asked(pick, none), tested), pick).toHaveLength(1)
      expect(about(asked(pick, { ...none, instMft: 'A-1001' }), tested), pick).toEqual([])
    }
    for (const pick of ['isolation', 'ev', 'visual']) expect(about(asked(pick), tested), pick).toEqual([])
  })
  it('is asked about for the one circuit of a Minor Works as it is for a line of a schedule', () => {
    const read = { r1r2: '0.3', irLL: '200', irLE: '200', polarity: 'Yes', zs: '0.6', rcdIdn: '30', rcdType: 'A' }
    expect(asked('meiwc', { ...read, ring: 'Yes', spdFitted: 'Yes' })).toContain('No ring continuity (r1, rn, r2), RCD disconnection time, RCD test button or SPD status recorded for the circuit.')
    expect(about(asked('meiwc', { ...read, ring: 'No', spdFitted: 'No', rcdMs: '22', rcdBtn: 'Yes' }), /recorded for the circuit/)).toEqual([])
  })
  it('is asked about where whoever signs says that a number is given', () => {
    const works = [{ code: 'C2', item: '5.12', fault: 'No RCD', done: '✓', how: 'Consumer unit replaced', date: '2026-12-01', cert: '' }, { code: 'C2', item: '4.1', fault: 'Cracked', done: '✓', how: 'Front changed', date: '2026-12-01', cert: 'MW-0004' }, { code: 'FI', item: '3.6', fault: 'Bonding', done: '', how: '', date: '', cert: '' }]
    const form = pickOf('remedial')!
    const c = newCertificate('remedial', p, S)
    c.data['tbl:works'] = works
    const one = checkCertificate(form, c, p).find((r) => r.code === 'no-cert')!
    expect(one.text).toBe('One line that is done has no certificate number. An addition, an alteration or a new consumer unit needs a certificate of its own.')
    // and that it needed none is an answer as well
    Object.assign(c.data, one.fix!.values)
    expect((c.data['tbl:works'] as Row[]).map((r) => r.cert)).toEqual(['N/A', 'MW-0004', ''])
    expect(checkCertificate(form, c, p).some((r) => r.code === 'no-cert')).toBe(false)

    const item = /Item 10 says that a certificate was issued/
    expect([{ 'chk:checks:10': '✓' }, { 'chk:checks:10': '✓', evCert: 'EIC-0007' }, { 'chk:checks:10': '✗' }].map((d) => about(asked('ev', d), item).length)).toEqual([1, 0, 0])
  })
  it('is asked about where it is the address of whoever it is for, but not on what is written at the board', () => {
    const address = (pick: string) => about(asked(pick, { clientName: 'Sam Carter', clientAddress: '' }), /“(Client address|Address|Their address|Customer address)”/).length
    expect(['eic', 'eic:one', 'eicr', 'meiwc', 'meiwc-many', 'visual', 'ev', 'remedial', 'pat', 'fire-install'].map(address)).toEqual(Array(10).fill(1))
    expect(['danger', 'isolation', 'risk', 'handover'].map(address)).toEqual([0, 0, 0, 0])
    expect(about(asked('meiwc', { clientAddress: '2 Mill Lane' }), /Client address/)).toEqual([])
  })
  it('is asked about where a charge point is not described', () => {
    expect(asked('ev', { evMake: '', evModel: '', evSerial: '', evRating: '' })).toContain('No make, model, serial number or rating is given for the charge point.')
    expect(about(asked('ev', { evMake: 'Example EV', evModel: '7 kW', evSerial: 'EV1', evRating: '7.4 kW (32 A)' }), /for the charge point/)).toEqual([])
  })
})

describe('an extra sheet', () => {
  /** What is said of what it goes with. */
  const said = (pick: string, goes: Partial<Certificate>, data: Data = {}) => {
    const p = buildDemo()
    const report = { ...newCertificate('eicr', p, S), number: 'EICR-0007', ...goes }
    report.data.overall = 'SATISFACTORY'
    p.certificates = [report]
    const c = newCertificate(pick, p, S)
    const { open, know } = lookOver(pickOf(pick)!, { ...c, data: { ...c.data, belongsTo: 'EICR-0007', ...data } }, p)
    return [...open, ...know].filter((r) => r.code.startsWith('goes')).map((r) => `${r.level}: ${r.text}`)
  }
  const c2 = { obs: [{ code: 'C2', text: 'No RCD protection for the sockets', where: 'Hall', item: '' }] }

  it('is not wanted while what it goes with is still being written, as nothing on it is counted there', () => {
    const says = 'EICR-0007 is still being written, so this can go on it instead.'
    for (const pick of ['sheet-board', 'sheet-observations']) expect(said(pick, {}), pick).toEqual([`warn: ${says} What is on a sheet of its own is not counted there.`])
    for (const pick of ['sheet-comments', 'sheet-deviations']) expect(said(pick, {}), pick).toEqual([`info: ${says}`])
    expect(said('sheet-board', {}, { belongsTo: 'EICR-0099' })).toEqual([])
  })
  it('says what the one that went out without it goes on saying', () => {
    const out = { status: 'issued', issued: '2026-12-01', laid: LAID } as const
    expect(said('sheet-board', out)).toEqual(['info: EICR-0007 has gone out, and counts its schedules without this one. An amendment of it can have the board on it.'])
    expect(said('sheet-observations', out, c2)).toEqual(['warn: EICR-0007 says that the installation is satisfactory, and with a C2 it is not.'])
    expect(said('sheet-observations', out, { obs: [{ ...c2.obs[0], code: 'C3' }] })).toEqual([])
  })
})

describe('a form that is printed to be filled in by hand', () => {
  /** A job that nothing has been drawn on, so that the job has nothing to say but where it is. */
  const place = () => Object.assign(newProject('A made-up job'), { siteAddress: '14 Example Street, Sampletown', sitePostcode: 'SA1 1AA' })
  const begun = (pick: string, data: Data = {}, usual = false): Certificate => {
    const c = newCertificate(pick, place(), S)
    if (usual) putUsual(pickOf(pick)!, c)
    return { ...c, data: { ...c.data, clientName: 'Pat Lowe', ...data } }
  }
  const printed = async (c: Certificate) => {
    const pages = await wordsOf(c, place())
    return { words: pages.flat(), first: pages[0], last: pages.at(-1)!, pages: pages.length }
  }
  const NOTHING = /^(Nothing recorded|None used|None listed|No schedule recorded on this certificate|No observations recorded|None|No circuits recorded)\.$/

  it('is every one, for as long as there is nothing on it but who and where it is for and the usual answers', () => {
    for (const usual of [false, true]) expect(PICKS.map((f) => [f, begun(pickId(f), {}, usual)] as const).filter(([f, c]) => !isUnwritten(f, c)).map(([f]) => pickId(f)), String(usual)).toEqual([])
    const f = pickOf('handover')!
    expect([{ extent: 'Two sockets changed' }, { 'tbl:materials': [{ item: 'Socket' }] }, { 'chk:handover:1': '✓' }].map((d) => isUnwritten(f, begun('handover', d)))).toEqual([false, false, false])
    expect(isUnwritten(f, { ...begun('handover'), status: 'issued', laid: LAID })).toBe(false)
    // and one with the boards of the job on it, whose readings were left off for a new visit
    const again = newCertificate('eicr', buildDemo(), S, { afresh: true })
    expect([boards(again.data).length > 0, isUnwritten(pickOf('eicr')!, again)]).toEqual([true, true])
    again.data.boards = boards(again.data).map((b) => ({ ...b, circuits: b.circuits.map((r) => ({ ...r, zs: '0.4' })) }))
    expect(isUnwritten(pickOf('eicr')!, again)).toBe(false)
  })
  it('has lines and boxes to write on, and does not say that there was nothing', async () => {
    for (const [pick, has] of [['meiwc-many', 'What was done'], ['handover', 'Qty'], ['remedial', 'What was found'], ['sheet-board', 'Circuit description'], ['sheet-observations', 'Observation'], ['eicr', 'Circuit description']]) {
      const { words } = await printed(begun(pick))
      expect(words.filter((x) => NOTHING.test(x)), pick).toEqual([])
      expect(words, pick).toContain(has)
    }
    // the sheet for a board is one page, as it is with a board on it; nothing is counted on the front; and there is a box for what is often left out
    expect((await printed(begun('sheet-board'))).pages).toBe(1)
    const { words, first, last } = await printed(begun('eicr'))
    expect([first.includes('FI'), words.includes('Occupier'), words.includes('Telephone')]).toEqual([false, true, true])
    // whoever looked signs under the list of what was looked at as well
    expect(words.filter((x) => x === 'Inspected by').length).toBe(1)
    // what it is tested with goes on the schedule and is asked for once, and the schedule comes last, as on one that is filled in
    expect([words.join(' ').match(/Multifunction tester/g)?.length, last.join(' ').includes('Multifunction tester'), last.includes('Circuit description')]).toEqual([1, true, true])
  })
  it('says so once somebody has written on it, and when it goes out', async () => {
    // nobody has said that nothing was used, only that nothing is on the list
    expect((await printed(begun('handover', { extent: 'Consumer unit replaced' }))).words).toContain('None listed.')
    expect((await printed({ ...begun('handover'), status: 'issued', laid: LAID })).words).toContain('None listed.')
  })
})

describe('a part with many boxes', () => {
  it('is not begun at the foot of a page for one row of them', async () => {
    const p = buildDemo()
    const began: number[] = []
    for (let lines = 5; lines <= 11; lines++) {
      const c: Certificate = { ...newCertificate('eicr', p, S), status: 'issued', laid: LAID }
      c.data.generalCondition = Array(lines).fill('In good order.').join('\n')
      const pages = await wordsOf(c, p)
      const at = pages.findIndex((x) => x.some((w) => /^PARTICULARS OF THE INSTALLATION/.test(w)))
      began.push(at + 1)
      // the first line says what the earthing is, and this is in the one under that
      expect(pages[at].join(' '), `${lines} lines`).toContain('Maximum demand (load)')
    }
    // it is at the foot of one page, or at the head of the next
    expect(new Set(began)).toEqual(new Set([2, 3]))
  })
})

describe('the bar of what has been gone through', () => {
  it('is whole for what was looked at on its own the first time, and goes in with another once it is filled in', () => {
    const p = buildDemo()
    const s = produce(S, (x) => void Object.assign(x.company, { name: 'Carter Electrical', address: '2 Mill Lane' }))
    const c = newCertificate('isolation', p, s)
    const steps = () => quickSteps(pickOf('isolation')!, c, p, s)
    // the job says who and where, so that it opens at what is isolated
    const [who, what] = steps()
    expect([who.id, who.done, what.id, what.done]).toEqual(['who', true, 'b:what', false])
    const seen = [what.id]
    for (const b of what.boxes) c.data[b.f.id] = b.f.options?.[0] ?? (b.f.type === 'date' ? '2026-12-31' : 'Kitchen sockets')
    const now = steps()
    expect(now.some((x) => x.id === what.id)).toBe(false)
    // the first of them has something in it to be looked at, and that has been
    expect([now[0].id, now[0].parts.includes('what'), now[0].done, now[0].look, beenTo(now, seen).has('who')]).toEqual(['who', true, true, true, true])
    expect([...beenTo(steps(), ['l:steps', 'look'])]).toEqual(['l:steps', 'look'])
  })
})

describe('a new one from another, on another form', () => {
  const circuit = { dbRef: 'DB2', dbWhere: 'Garage', circuitNo: '3', circuitRef: 'Garage sockets', liveCsa: '2.5', cpcCsa: '1.5', devBs: 'BS EN 61009', devType: 'B', devRating: '32', ring: 'No' }
  const read = { r1r2: '0.41', irLL: '200', irLE: '200', polarity: 'Yes', zs: '0.76', ze: '0.35' }
  const only = { details: true, schedule: true, results: false, obs: false }
  const from = (pick: string, to: string, data: Data, carry = only) => {
    const p = buildDemo()
    Object.assign(p, { circuits: [], boards: [] })
    const [src, form] = [newCertificate(pick, p, S), pickOf(to)!]
    Object.assign(src.data, data)
    return copyCert({ ...src, status: 'issued', issued: '2026-11-02' }, form, carry, p, S, newCertificate(to, p, S), pickOf(pick)).data
  }
  it('has the circuit of a Minor Works as a line of its schedule, and what was read on it only where that was asked for', () => {
    for (const to of ['eic', 'eicr', 'eicr:full']) {
      const [b, ...more] = boards(from('meiwc', to, { ...circuit, ...read }))
      expect([more.length, b.f.name, b.f.location, b.f.zdb ?? ''], to).toEqual([0, 'DB2', 'Garage', ''])
      expect(b.circuits.map(({ no, desc, live, type, rating, r1, r1r2, zs, pol }) => ({ no, desc, live, type, rating, r1, r1r2, zs, pol })), to).toEqual([{ no: '3', desc: 'Garage sockets', live: '2.5', type: 'B', rating: '32', r1: 'N/A', r1r2: '', zs: '', pol: '' }])
      const [all] = boards(from('meiwc', to, { ...circuit, ...read }, { ...only, results: true }))
      expect([all.f.zdb, all.circuits.map(({ r1r2, irLL, zs, pol }) => ({ r1r2, irLL, zs, pol }))], to).toEqual(['0.35', [{ r1r2: '0.41', irLL: '200', zs: '0.76', pol: '✓' }]])
    }
    // with neither asked for, nothing of the circuit comes with who it was for
    expect(from('meiwc', 'eicr', { ...circuit, ...read }, { ...only, schedule: false }).boards ?? []).toEqual([])
  })
  it('has the one circuit of a schedule in the boxes of a Minor Works', () => {
    expect([['meiwc', 'eicr'], ['eic', 'meiwc'], ['meiwc', 'meiwc'], ['eic', 'eicr'], ['ev', 'eic']].map(([was, form]) => crosses(pickOf(was)!, pickOf(form)!))).toEqual([true, true, false, false, false])
    const line = from('meiwc', 'eic', { ...circuit, ...read }, { ...only, results: true })
    expect(from('eic', 'meiwc', { boards: line.boards })).toMatchObject({ dbRef: 'DB2', circuitRef: 'Garage sockets', devRating: '32' })
    expect(from('eic', 'meiwc', { boards: line.boards }).zs ?? '').toBe('')
    expect(from('eic', 'meiwc', { boards: line.boards }, { ...only, results: true })).toMatchObject({ zs: '0.76', ze: '0.35', polarity: 'Yes' })
  })
})

describe('when an installation is next to be inspected', () => {
  const eic = (more: Partial<Certificate>, tested = '2026-12-11'): Certificate => ({ ...newCertificate('eic', buildDemo(), S), status: 'issued', laid: LAID, issued: '2027-01-20', firstIssued: '2027-01-20', ...more, data: { nextInspection: '10 years', 'sig:design:date': '2026-11-02', 'sig:inspection:date': tested } })

  it('is no longer after it was tested than the certificate says, however late that went out', () => {
    expect(nextDue(eic({}))).toBe('2036-12-11')
    expect(frontOf(eic({})).facts).toContainEqual(['Next inspection by', '11 December 2036'])
    // one that stands in for another is signed again, and goes by the day of the first
    expect(nextDue(eic({ rev: 1, issued: '2028-03-01' }, '2028-03-01'))).toBe('2037-01-20')
  })
  it('is what it was on one that has gone out already', () => {
    for (const laid of [undefined, 2] as const) expect(nextDue(eic({ laid }))).toBe('2037-01-20')
  })
})

describe('what supplies a board', () => {
  it('has the same type at the head of its schedule as on the circuit that it is fed by', () => {
    const p = buildDemo()
    const garage = p.boards.find((b) => b.fedBy !== 'origin')!
    const feeder = p.circuits.find((c) => c.id === garage.fedBy)!
    const both = () => [circuitRow(p, feeder).type, boardSays(p, garage).ocpdType]
    expect(both()).toEqual(['B', 'B'])
    for (const type of ['BS88-2', 'BS88-3'] as const) {
      feeder.ocpd = { ...feeder.ocpd, type }
      expect(both(), type).toEqual(['gG', 'gG'])
    }
    // the oldest have none, and the head of a board says so in words
    feeder.ocpd = { ...feeder.ocpd, type: 'BS3036' }
    expect(both()).toEqual(['', 'N/A'])
  })
})

describe('a figure that was worked out from another one', () => {
  const SAYS = { r1r2: 'R1+R2 calculated from the ring, (r1 + r2) ÷ 4', zs: 'Zs calculated (Zdb + R1+R2)' }
  const form = pickOf('eicr')!
  const ring: Row = { no: '1', desc: 'Kitchen sockets', r1: '0.45', rn: '0.45', r2: '0.75', r1r2: '0.30', zs: '0.51', remarks: `Kitchen and hall; ${SAYS.r1r2}; ${SAYS.zs}` }
  const was: Data = { boards: [{ id: 'b0', f: { zdb: '0.21' }, circuits: [ring] }] }
  /** The line after something is written on it, or at its board. */
  const after = (to: Row, at: Row = {}): Row => {
    const d: Data = { boards: boards(was).map((b) => ({ ...b, f: { ...b.f, ...at }, circuits: b.circuits.map((r) => ({ ...r, ...to })) })) }
    keepInStep(form, was, d)
    return boards(d)[0].circuits[0]
  }

  it('goes when that turns out not to have been measured, with what the remarks said of it', () => {
    for (const mark of ['LIM', 'N/A', '>1999']) {
      expect(after({}, { zdb: mark }), mark).toMatchObject({ r1r2: '0.30', zs: '', remarks: `Kitchen and hall; ${SAYS.r1r2}` })
      expect(after({ r1r2: mark }), mark).toMatchObject({ r1r2: mark, zs: '', remarks: 'Kitchen and hall' })
      // one leads to the other
      expect(after({ r2: mark }), mark).toMatchObject({ r1r2: '', zs: '', remarks: 'Kitchen and hall' })
    }
    // one that was read stays as it was read, whatever is said beside it
    const read = { ...ring, zs: '0.49', remarks: '' }
    const d: Data = { boards: [{ id: 'b0', f: { zdb: 'LIM' }, circuits: [read] }] }
    keepInStep(form, { boards: [{ id: 'b0', f: { zdb: '0.21' }, circuits: [{ ...read }] }] }, d)
    expect(boards(d)[0].circuits[0].zs).toBe('0.49')
  })
  it('stays while another figure is being written in the box, letter by letter', () => {
    for (const typed of ['', '0', '0.', 'L', 'LI']) expect(after({}, { zdb: typed }).zs, typed).toMatch(/^0\.[35]/)
  })
  it('goes from a certificate that has its one circuit in boxes as well', () => {
    const mw = pickOf('meiwc')!
    const before: Data = { ze: '0.21', r1r2: '0.30', zs: '0.51', circuitRemarks: SAYS.zs }
    const d: Data = { ...before, ze: 'LIM' }
    keepInStep(mw, before, d)
    expect([d.zs, d.circuitRemarks]).toEqual(['', ''])
  })
})
