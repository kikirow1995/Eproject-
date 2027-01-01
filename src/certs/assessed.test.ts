// What somebody whose work is reading other people's certificates would send back: figures that do not go together, a date that
// is not the first one, a limit that is nowhere to be found. Fire, extinguishers, emergency lighting, solar and PAT testing.

import { describe, expect, it } from 'vitest'
import { addAsset, newProject } from '../model/ops'
import { defaultSettings, useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { fmtDate } from '../ui/kit'
import { goesTo, markSent } from './actions'
import { newCertificate } from './autofill'
import { lookOver } from './check'
import { nextDue } from './due'
import { toRegister } from './equipment'
import { formOf, pickOf } from './forms'
import { coverText, frontOf, tellBy } from './front'
import { certLines } from './lines'
import { LAID } from './names'
import { buildPdf } from './pdf'
import { attention, toNotify } from './register'
import { chkKey, counted, remKey, rows, sigKey, tblKey, type Row } from './schema'
import { sentTo } from './sending'

const S = defaultSettings()
const place = () => Object.assign(newProject('A made-up job'), { siteAddress: '14 Example Street, Sampletown', sitePostcode: 'SA1 1AA' })
const made = (pick: string, data: Record<string, unknown> = {}, p = place()): Certificate => {
  const c = newCertificate(pick, p, S)
  return { ...c, data: { ...c.data, ...data } }
}
/** What is on each page, line by line as it is printed. */
async function pages(c: Certificate, p = place()): Promise<string[][]> {
  const doc = await buildPdf(c, formOf(c)!, p, S)
  return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))
}
const says = async (c: Certificate) => (await pages(c)).flat().join(' ')

describe('PAT testing', () => {
  const kettle: Row = { tag: '001', desc: 'Kettle', location: 'Kitchen', cls: 'I', visual: '✓', earth: '0.08', ir: '>299', works: '✓', result: 'Pass' }

  it('is due again when the first of its items is, and each goes on the register with its own date', () => {
    const p = place()
    const [level] = p.buildings[0].levels
    const at = { buildingId: p.buildings[0].id, levelId: level.id, x: 1, y: 1, h: 1, angle: 0 }
    const [a, b] = ['Kettle', 'Water boiler'].map((name, i) => addAsset(p, at, name, 'appliance', { tag: `A${i + 1}` }))
    const c = made('pat', { visitDate: '2026-12-29', nextInterval: '12 months', nextVisit: '2027-12-29' }, p)
    const line = (by: Record<string, Row>) => ({ ...c, data: { ...c.data, [tblKey('items')]: rows(c.data, 'items').map((r) => ({ ...r, result: 'Pass', date: '2026-12-29', ...by[r.tag] })) } })
    expect(nextDue(line({}))).toBe('2027-12-29')
    const early = line({ A2: { next: '2027-06-29' } })
    expect(frontOf(early).facts.at(-1)).toEqual(['Next test by', '29 June 2027'])
    // the others are not due with it
    toRegister(p, { ...early, status: 'issued', issued: '2026-12-31' })
    expect([a.nextDue, b.nextDue]).toEqual(['2027-12-29', '2027-06-29'])
    // a later one is not the first, one that failed is not used until it has passed, and a date before the test is a slip
    for (const own of [{ next: '2028-06-29' }, { next: '2027-06-29', result: 'Fail' }, { next: '2026-06-29' }] as Row[]) expect(nextDue(line({ A2: own })), JSON.stringify(own)).toBe('2027-12-29')
  })

  it('counts what was not tested, whether it is on the list or beside it', () => {
    const left: Row[] = [{ desc: 'Hand dryer', why: 'No access' }, { rid: 'a1', desc: '' }]
    const n = (untested: Row[]) => counted('patLeft', { [tblKey('items')]: [kettle, { desc: 'Server', result: 'Not tested' }], [tblKey('untested')]: untested })
    expect([n([]), n(left)]).toEqual(['1', '2'])
  })

  it('says what the RCD in a lead is held to where there is one, and sends nobody to a box that is not there', async () => {
    const plain = await says(made('pat', { [tblKey('items')]: [kettle] }))
    const lead = await says(made('pat', { [tblKey('items')]: [kettle, { ...kettle, tag: '002', desc: 'Lead with an RCD', sort: 'Lead', rcdMs: '22' }] }))
    expect([plain, lead].map((x) => /300 ms at most, or 200 ms for one made to BS 7071/.test(x))).toEqual([false, true])
    // what the insulation was tested at is on the first page only where somebody has said it
    expect(plain).not.toMatch(/voltage of its own|Insulation tested at/)
    expect(await says(made('pat', { instIr: '500 V DC', [tblKey('items')]: [kettle] }))).toContain('Insulation tested at, unless the list says otherwise')
  })
})

describe('emergency lighting', () => {
  const light = (n: number, x: Row = {}): Row => ({ ref: `EL${n}`, location: 'Hall', type: 'Bulkhead', ...x })
  const good: Row = { normal: '✓', charge: '✓', lamp: '✓' }

  it('gives the date of the next inspection after the test of a whole year, as a short test is due every month before that', () => {
    const c = made('el-periodic', { visitDate: '2026-12-29', testType: 'Annual full duration', nextInterval: '1 year' })
    expect(frontOf(c).facts.at(-1)).toEqual(['Next inspection by', '29 December 2027'])
    expect(coverText({ ...c, status: 'issued', issued: '2026-12-31', laid: LAID }, place(), 'certificate', 'Carter Electrical')).toContain('It should next be inspected by 29 December 2027.')
  })

  it('counts "not more than a year" from the day that it was signed for, and not from the day that it was sent', () => {
    const signed = { [sigKey('verify', 'date')]: '2026-12-01', [sigKey('design', 'date')]: '2026-11-02', [sigKey('customer', 'date')]: '2026-12-20', nextInterval: '1 year' }
    const out = (x: Partial<Certificate>): string | undefined => nextDue({ ...made('el-completion', signed), status: 'issued', issued: '2026-12-31', firstIssued: '2026-12-31', ...x })
    expect([out({ laid: 3 }), out({ laid: LAID })]).toEqual(['2027-12-01', '2027-12-01'])
    // one that went out before that was so says what it said then
    expect([out({}), out({ laid: 2 })]).toEqual(['2027-12-31', '2027-12-31'])
  })

  it('asks about more than a year to the next one, though a completion certificate has no day to count it from', () => {
    const p = place()
    const said = (nextInterval: string) => lookOver(pickOf('el-small')!, made('el-small', { nextInterval }, p), p).know.filter((r) => r.code === 'next').map((r) => r.text)
    expect(['5 years', '1 year', '12 months', ''].map(said)).toEqual([['The next test is 5 years away. Twelve months is the usual most.'], [], [], []])
  })

  it('does not count one that could not be got at among those tested', () => {
    const front = (list: Row[]) => frontOf(made('el-monthly', { visitDate: '2026-12-29', [tblKey('fittings')]: list })).facts
    expect(front([light(1, good), light(2, { ...good, lamp: '✗' }), light(3, { lamp: 'LIM', notes: 'Locked' })])).toContainEqual(['Fittings tested', '2'])
    expect(front([light(1), light(2)]).map(([label]) => label)).toEqual(['Tested'])
  })

  it('parts what LIM stands for from the words before it', async () => {
    const words = await says(made('el-monthly', { [tblKey('fittings')]: [light(1, good), light(2, { lamp: 'LIM' })] }))
    expect(words).toContain('Lamp emergency state: lit on battery · LIM: it could not be')
  })

  it('does not part a list of a few lines over two pages, wherever it falls', async () => {
    // the more there is to say of the place, the further down the page the list begins
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const c = made('el-periodic', { extent: Array.from({ length: n }, (_, i) => `Part ${i + 1} of the building`).join('\n'), [chkKey('checks', '1')]: '✗', [remKey('checks', '1')]: 'No log book' })
      expect((await says(c)).match(/INSPECTION \(CONTINUED\)/), String(n)).toBeNull()
    }
  })
})

describe('solar', () => {
  const NGED = 'National Grid Electricity Distribution'
  const known = (pick: string, data: Record<string, unknown>, p = place()) => {
    const all = lookOver(pickOf(pick)!, made(pick, data, p), p)
    return (code: string) => [...all.open, ...all.know].filter((r) => r.code === code)
  }

  it('brings the network operator with a supply number that the job has', () => {
    const p = place()
    const to = (mpan: string) => newCertificate('sseg', Object.assign(p, { supply: { ...p.supply, mpan } }), S).data.dno
    expect(['21 0001 2345 678', '15 0001 2345 678', '21 0001'].map(to)).toEqual([NGED, 'Northern Powergrid', ''])
  })

  it('says so when a notice goes to the operator of another area', () => {
    const at = (mpan: string, dno: string) => known('sseg', { mpan, dno })('area')
    const [r] = at('2100012345678', 'Northern Powergrid')
    expect(r.text).toBe(`The supply number begins with 21, which is ${NGED}’s, and this goes to Northern Powergrid.`)
    expect(r.fix?.values).toEqual({ dno: NGED })
    expect(at('2400012345678', NGED)[0].text).toContain('begins with 24, which is that of an independent network operator, and')
    expect([at('2100012345678', NGED), at('', NGED), at('2100', NGED), at('2100012345678', '')]).toEqual([[], [], [], []])
  })

  it('holds the energy of a year against the figures that it is worked out from', () => {
    const mcs = { pvRated: '5.04', pvKk: '890', pvShade: '0.8', pvYieldBy: 'The MCS method' }
    const [r] = known('pv-handover', { ...mcs, pvYield: '4200' })('yield')
    expect(r.text).toBe('5.04 kWp × 890 × 0.8 comes to 3588 kWh in a year, and 4200 is down.')
    expect(r.fix?.values).toEqual({ pvYield: '3588' })
    for (const right of [{ pvYield: '3588' }, { pvYield: '3,590' }, { pvYield: '4200', pvYieldBy: 'Design software' }, { pvYield: '4200', pvKk: '' }]) expect(known('pv-handover', { ...mcs, ...right })('yield'), JSON.stringify(right)).toEqual([])
    expect(known('pv-handover', { pvYield: '3588', pvSelf: '5000' })('self')[0].text).toBe('The system makes 3588 kWh in a year, and 5000 of it is down as used on site.')
  })

  it('holds a cross against the signature for a new system, whatever is written beside it', () => {
    const at = (pvVerify: string) => known('pv', { pvVerify, comments: 'Labels are on order', [chkKey('checks', '11')]: '✗', [tblKey('strings')]: [{ string: '1', pol: '✗' }] })
    const fresh = at('Initial verification')
    expect(fresh('crossed')[0].text).toMatch(/item 11 is crossed, and whoever signs says that the work is in accordance with BS 7671\.$/)
    expect(fresh('failed-bare')).toHaveLength(1)
    // whoever looks at one years later signs for what was found
    const later = at('Periodic verification')
    expect([later('crossed'), later('failed-bare')]).toEqual([[], []])
  })

  it('does not call itself a test report where the strings are not on it, and says what is read of them where they are', async () => {
    const strings = { [tblKey('strings')]: [{ string: '1', voc: '452', isc: '9.8', pol: '✓' }] }
    expect(await says(made('pv', { stringsIn: 'None, with micro-inverters', ...strings }))).not.toMatch(/ARRAY TEST REPORT/)
    expect(await says(made('pv', { stringsIn: 'On this certificate', ...strings }))).toMatch(/PV ARRAY TEST REPORT Voc: open-circuit voltage\. Isc: short-circuit current\./)
  })

  it('leaves nothing that parts two things at the end of a line of the firm’s details', async () => {
    const co = { ...S.company, name: 'Carter Electrical', phone: '01632 960111', email: 'enquiries.and.bookings@carter-electrical.example', website: 'carter-electrical.example' }
    const lines = Array.from({ length: 20 }, () => ({ state: 'New', source: 'Solar PV', kw1: '1' }))
    const doc = await buildPdf(made('sseg', { gUnder: 'G98', [tblKey('sources')]: lines }), pickOf('sseg')!, place(), { ...S, company: co })
    const second = [...(doc.internal.pages as unknown as string[][])[2].join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1])
    expect(second.filter((l) => /@|carter-electrical\.example$/.test(l))).toEqual(['01632 960111 · enquiries.and.bookings@carter-electrical.example', 'carter-electrical.example'])
  })

  it('keeps everybody that it was sent to, and says how long there is while the network operator has not had it', async () => {
    const p = place()
    const c: Certificate = { ...made('sseg', { gUnder: 'G98', dno: NGED, clientName: 'P Lowe', pvCommissioned: '2026-12-29' }, p), status: 'issued', issued: '2026-12-29', laid: LAID }
    p.certificates = [c]
    useStore.setState({ project: p, save: async () => {} })
    const now = () => useStore.getState().project!.certificates[0]
    const says = () => [tellBy(now()), toNotify(now()), certLines(useStore.getState().project!)[0].notify, attention(p, now(), '2027-01-26').filter((x) => /network/.test(x))]
    const left = ['2027-01-25', true, true, ['The network operator has not been sent it yet, and the last day for it was 25 January 2027']]
    expect(says()).toEqual(left)
    // the client having it is not the operator having it, who is still the next to have it
    await markSent(now(), p, { name: 'P Lowe', email: '' }, '')
    expect([says(), goesTo(now(), p)[0].name]).toEqual([left, NGED])
    await markSent(now(), p, { name: NGED, email: '' }, '')
    await markSent(now(), p, { name: 'P Lowe', email: '' }, '')
    expect(says()).toEqual([undefined, false, undefined, []])
    const day = fmtDate(now().sent!.at)
    expect(sentTo(now())).toBe(`to P Lowe, ${day}; to ${NGED}, ${day}`)
    // and its line in the lists has all of them, as it has itself
    expect([certLines(useStore.getState().project!)[0].sent, goesTo(now(), p)[0].name]).toEqual([{ at: now().sent!.at, to: 'P Lowe', before: [{ at: now().sent!.at, to: NGED }] }, 'P Lowe'])
    // in Northern Ireland there are 30 days, and one that was on an older form was never kept track of
    const by = (x: Partial<Certificate>, data = {}) => tellBy({ ...c, ...x, data: { ...c.data, ...data } })
    expect([by({}, { gUnder: 'G98/NI' }), by({}, { gUnder: 'G83/2' }), by({ laid: 2 }), by({ laid: undefined }), by({ status: 'draft' }), by({ replacedBy: 'x' })]).toEqual(['2027-01-28', undefined, undefined, undefined, undefined, undefined])
  })
})

describe('a form that is to be filled in by hand', () => {
  it('has a list with too many columns for an upright page on its side, as it is once there is something in it', async () => {
    for (const [pick, title] of [['pat', 'EQUIPMENT INSPECTED AND TESTED'], ['pv-array', 'ARRAY TEST RESULTS']]) {
      const c = made(pick)
      const doc = await buildPdf(c, formOf(c)!, place(), S)
      const { mediaBox } = doc.getPageInfo(doc.getNumberOfPages()).pageContext as unknown as { mediaBox: { topRightX: number; topRightY: number } }
      expect(mediaBox.topRightX, pick).toBeGreaterThan(mediaBox.topRightY)
      expect((await pages(c)).at(-1), pick).toContain(title)
    }
  })
  it('has room to say what is asked beside a line that nobody has ticked yet', async () => {
    const on = await says(made('fire-design'))
    for (const asks of ['Details', 'What they are']) expect(on).toMatch(new RegExp(`${asks}: \\S{6}`))
    // once it is filled in, one that was left without a tick has nothing beside it that was left out
    expect(await says(made('fire-design', { extent: 'The whole of the ground floor' }))).not.toMatch(/Details:|What they are:/)
  })
  it('has lines for the lights down to the foot of the page, and none of them over it', async () => {
    const on = await pages(made('el-monthly'))
    expect(on.flat()).toContain('LUMINAIRES AND SIGNS TESTED')
    expect(on.flat()).not.toContain('LUMINAIRES AND SIGNS TESTED (CONTINUED)')
  })
})

describe('fire alarms and extinguishers', () => {
  /** What is said of one box or list, whether it has to be seen to or only known. */
  const said = (pick: string, data: Record<string, unknown>, codes: RegExp) => {
    const x = lookOver(pickOf(pick)!, made(pick, data), place())
    return [...x.open, ...x.know].filter((r) => codes.test(r.code)).map((r) => `${r.level}: ${r.text}`)
  }

  it('says what each code asks for by the numbers of the observations, and not by those of the items beside them', async () => {
    const obs = [{ code: 'C2', text: 'The panel shows no fault when a detector is taken off', where: '', item: '2.6' }]
    for (const pick of ['fire-service', 'eicr', 'sheet-observations']) {
      const on = await says(made(pick, { obs }))
      expect(on, pick).toMatch(/Code What it means Observation numbers C1 .* C2 Potentially dangerous\. Urgent remedial action required 1 C3/)
      expect(on, pick).not.toMatch(/(required|recommended|advised) for items|Item numbers/)
    }
    // one that has been out since before keeps the words that it went out with
    const old = { ...made('eicr', { obs }), status: 'issued' as const, issued: '2026-01-05', laid: 2 as const }
    expect(await says(old)).toContain('Urgent remedial action required for items')
  })

  it('says that the occupier was given each of the written instructions', async () => {
    const on = await says(made('fire-domestic', { [chkKey('instructions', '1')]: '✓' }))
    expect(on).toMatch(/WRITTEN USER INSTRUCTIONS (.{0,80} )?Description Given\s+Description Given/)
  })

  it('names no part of a clause that nobody could look up', async () => {
    for (const pick of ['fire-design', 'fire-commission', 'fire-modify']) expect(await says(made(pick)), pick).not.toMatch(/33\.5|37\.4|45\.3|46\.1/)
    expect(await says(made('fire-modify'))).toMatch(/either recommissioned in accordance with BS 5839-1:2025, Clause 45, or tested in accordance with Clause 46/)
  })

  it('holds a cross against the signature that says it complies but for what is written down, though there is a note beside it', () => {
    const of = { 'fire-install': 'checks', 'fire-modify': 'after', 'fire-domestic': 'checks', 'el-small': 'compliance' }
    for (const [pick, list] of Object.entries(of)) {
      const crossed = { [chkKey(list, '2')]: '✗', [remKey(list, '2')]: 'The drawings are to follow' }
      const row = said(pick, crossed, /^crossed$/)
      expect(row, pick).toHaveLength(1)
      expect(row[0], pick).toMatch(/^warn: .*crossed, and no (variation|deviation) is written down\. Whoever signs says that it complies but for those\.$/)
      const written = pick === 'el-small' ? { [tblKey('deviations')]: [{ decl: 'Design', clause: '6.7', detail: 'The drawings are to follow' }] } : { variations: 'The drawings are to follow' }
      expect(said(pick, { ...crossed, ...written }, /^crossed$/), pick).toEqual([])
    }
    // on these it may stand in the box for what is recommended, which asks for a variation as well
    expect(said('el-small', { [chkKey('compliance', '2')]: '✗', defects: 'One more luminaire at the top of the stairs' }, /^crossed$/)).toEqual([])
    // what is still to be done on a system that is being commissioned has a box of its own
    expect(said('fire-commission', { [chkKey('checks', '3')]: '✗', [remKey('checks', '3')]: 'Too quiet in the store', outstanding: 'One more sounder in the store' }, /^crossed$/)).toEqual([])
  })

  it('says so where a system is signed for as accepted with work still to do before it can be', () => {
    const says = ['warn: There is work down to be done before the system can be accepted, and it is signed as accepted.']
    const left = { outstanding: 'As-fitted drawings to be handed over' }
    const signed = { [sigKey('customer', 'signature')]: 'data:image/png;base64,AAAA' }
    expect([{ ...left, ...signed }, left, { ...signed, outstanding: 'None' }].map((d) => said('fire-accept', d, /^accepted$/))).toEqual([says, [], []])
  })

  it('does not let a visit that found something say that there was nothing to report', () => {
    const obs = [{ code: 'C3', text: 'The zone plan is out of date', where: '', item: '1.17' }]
    const row = (d: Record<string, unknown>) => said('fire-service', { visitType: 'Six-monthly', visitCovers: 'Periodic inspection and test', ...d }, /^reported$/)
    expect(row({ obs, defectsReported: 'N/A' })).toEqual(['warn: An observation is written down, and “Outstanding defects reported to the responsible person” says N/A.'])
    expect([row({ obs, defectsReported: 'Yes' }), row({ defectsReported: 'N/A' })]).toEqual([[], []])
  })

  it('holds the figures over a list of devices against the list', () => {
    const list = ['Smoke detector', 'Heat detector', 'Manual call point', 'Sounder / beacon', 'Fire alarm panel'].map((type, i) => ({ no: String(i + 1), type, location: 'Hall' }))
    const row = (devices: string) => said('fire-devices', { devices, [tblKey('devices')]: list }, /^count$/)
    expect(row('24 / 6 / 12')).toEqual(['info: Detectors, call points and sounders are down as 24 / 6 / 12, and the list has 2 / 1 / 1.'])
    expect([row('2 / 1 / 1'), row('Two of each')]).toEqual([[], []])
  })
})
