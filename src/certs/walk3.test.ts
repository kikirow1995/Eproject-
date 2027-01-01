// The fire alarm certificates, the two for a home and the one for extinguishers, from starting one to what the customer
// is handed.

import { beforeAll, describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { isBusiness } from '../model/party'
import { addAssetOfType } from '../model/site'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { mayBeAbsent, onThisJob } from './absent'
import { newCertificate } from './autofill'
import { differences } from './changes'
import { checkCertificate } from './check'
import { toRegister } from './equipment'
import { formOf, pickId, pickOf, PICKS } from './forms'
import { certLines } from './lines'
import { saysNone } from './parts'
import { buildPdf } from './pdf'
import { takesLetters } from './Presses'
import { alikeOn, asksOn, downs, fillDown, lineWords, more, putAlike } from './quickLines'
import { besideItem, keepInStep, notThere, offersFor, onALine } from './quickOffers'
import { askKey, chkKey, manySaid, remKey, tblKey, type FormDef } from './schema'
import { resultWord } from './standing'
import { offers, type Table } from './tables'
import { ALL_PARTS, newTemplate, putTemplate, templateData } from './templates'

const S = defaultSettings()
const FIRE = ['fire-design', 'fire-install', 'fire-commission', 'fire-accept', 'fire-verify', 'fire-service', 'fire-modify', 'fire-devices', 'fire-domestic', 'fire-domestic-service', 'extinguishers']

const place = () => Object.assign(newProject('A made-up job'), { siteAddress: '14 Example Street, Sampletown', sitePostcode: 'SA1 1AA' })
/** One that is being written, with something on it. */
const made = (pick: string, data: Record<string, unknown> = {}, p = place()): Certificate => {
  const c = newCertificate(pick, p, S)
  return { ...c, data: { ...c.data, ...data } }
}
/** What is written on each of its pages, in order. */
async function pages(c: Certificate, p: Project = place()): Promise<string[][]> {
  const doc = await buildPdf(c, formOf(c)!, p, S)
  return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))
}
const box = (form: FormDef, id: string) => form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((f) => f.id === id)!

beforeAll(() => {
  expect(PICKS.map(pickId)).toEqual(expect.arrayContaining(FIRE))
})

describe('what a list asks about that may not be there', () => {
  it('is asked once, and never two ways', () => {
    const twice = PICKS.flatMap((form) =>
      form.sections.flatMap((s) => {
        if (s.kind !== 'checklist') return []
        const [job, own] = [mayBeAbsent(form, s, {}, place()), notThere(form, s, {})]
        const [nos, names] = [[...job, ...own].flatMap((x) => x.items), [...job, ...own].map((x) => x.what)]
        return new Set(nos).size === nos.length && new Set(names).size === names.length ? [] : [`${pickId(form)} ${s.id}`]
      }),
    )
    expect(twice).toEqual([])
  })
})

describe('alarms with a circuit of their own', () => {
  it('are not said to have none to begin with', () => {
    const form = pickOf('fire-domestic')!
    const ready = (p: Project) => onThisJob(form, p).sections.flatMap((s) => (s.kind === 'checklist' ? s.items.filter((x) => x.usual === 'N/A').map((x) => `${s.id} ${x.no}`) : []))
    expect(ready(place())).toEqual(['commissioning 12', 'instructions 11'])
    const p = buildDemo()
    expect(p.circuits.some((c) => c.kind === 'fire')).toBe(true)
    expect(ready(p)).toEqual(['instructions 11'])
    expect(onThisJob(form, p)).toBe(onThisJob(form, p))
  })
})

describe('what is to be written in beside an item that is ticked', () => {
  const asks = (pick: string, data: Record<string, unknown>) => {
    const c = made(pick, data)
    return checkCertificate(formOf(c)!, c, place()).filter((r) => r.code === 'not-beside').map((r) => [r.text, r.field])
  }
  const tested = { [chkKey('tested', '2.18')]: '✓', [chkKey('tested', '2.19')]: '✓' }
  const visit = { visitType: 'Six-monthly', visitCovers: 'Periodic inspection and test' }
  it('is asked about before it goes out, with the way to it', () => {
    expect(asks('fire-service', { ...visit, ...tested, [chkKey('inspected', '1.20')]: '✓' })).toEqual([
      ['Items inspected: “Action taken” is not filled in beside item 1.20.', askKey('inspected', '1.20')],
      ['Items tested: “This visit” is not filled in beside items 2.18 and 2.19.', askKey('tested', '2.18')],
    ])
    expect(asks('fire-service', { ...visit, ...tested, [askKey('tested', '2.18')]: '25%' })).toEqual([['Items tested: “This visit” is not filled in beside item 2.19.', askKey('tested', '2.19')]])
    expect(asks('fire-design', { [chkKey('limits', '6')]: '✓', [chkKey('limits', '1')]: '✓' })).toEqual([['Limitation of false alarms: “For … minutes” is not filled in beside item 6.', askKey('limits', '6')]])
    expect(asks('fire-modify', { [chkKey('after', '1')]: '✓' })).toEqual([['Testing and drawings: “Which was done” is not filled in beside item 1.', askKey('after', '1')]])
  })
  it('is not asked for where there is none of it, where it was not right, or before it was looked at', () => {
    for (const v of ['', 'N/A', '✗']) expect(asks('fire-service', { ...visit, [chkKey('inspected', '1.20')]: v }), v || 'nothing yet').toEqual([])
  })
})

describe('a box that takes more than one answer', () => {
  it('is written with commas on paper, and only the first of them with a capital', async () => {
    const c = made('fire-service', { fireCategory: 'L2; M', visitType: 'Annual', visitCovers: 'Periodic inspection and test; Inspection and test over a 12-month period' })
    const said = (await pages(c)).flat()
    expect(said).toContain('L2, M')
    expect(said.join(' ')).toContain('Periodic inspection and test, inspection and test over a 12-month period')
    expect(said.join(' ')).not.toMatch(/; (M|Inspection)/)
    expect(manySaid(box(pickOf('fire-domestic')!, 'workIs'), 'New; An alteration')).toBe('New, an alteration')
  })
  it('keeps them apart where one of the answers has a comma of its own', () => {
    const f = box(pickOf('el-completion')!, 'elMode')
    expect(manySaid(f, 'Maintained; Non-maintained luminaires, maintained signs')).toBe('Maintained; non-maintained luminaires, maintained signs')
  })
  it('says what an amendment changed in the same way', () => {
    expect(differences(pickOf('fire-service')!, { fireCategory: 'L2' }, { fireCategory: 'L2; M' })).toEqual(['System category: L2 → L2, M'])
  })
})

describe('the rate of false alarms', () => {
  const after = (was: Record<string, unknown>, now: Record<string, unknown>) => {
    const d = { ...was, ...now }
    keepInStep(pickOf('fire-service')!, was, d)
    return d.falseAlarmRate
  }
  it('goes with how many there were, until somebody says something else', () => {
    expect(after({}, { falseAlarms: '0' })).toBe('0')
    expect(after({ devices: '64 / 9 / 18' }, { falseAlarms: '3' })).toBe('4.7')
    expect(after({ devices: '64 / 9 / 18', falseAlarms: '3', falseAlarmRate: '4.7' }, { falseAlarms: '1' })).toBe('1.6')
    expect(after({ falseAlarms: '0', falseAlarmRate: '0' }, { falseAlarms: 'Not known' })).toBe('')
    expect(after({ falseAlarms: '0', falseAlarmRate: 'Not known' }, { falseAlarms: '1', devices: '50' })).toBe('Not known')
  })
  it('is not worked out from what nobody knows, and does not apply where there are only call points', () => {
    expect(after({}, { falseAlarms: '3' })).toBeUndefined()
    expect(after({ fireCategory: 'M' }, { falseAlarms: '0' })).toBe('Not applicable')
    expect(after({ fireCategory: 'L2; M', devices: '50 / 6' }, { falseAlarms: '1' })).toBe('2')
  })
  it('is not offered as none where there were some', () => {
    const offered = (falseAlarms: string) => {
      const c = made('fire-service', { visitType: 'Annual', falseAlarms })
      return offersFor(box(formOf(c)!, 'falseAlarmRate'), { form: formOf(c)!, cert: c, p: place(), s: S, today: '2027-01-15', time: '09:30' }).map((x) => x.says)
    }
    expect(offered('')).toContain('0')
    expect(offered('0')).toContain('0')
    expect(offered('3')).not.toContain('0')
  })
})

describe('what a fire alarm is designed for', () => {
  const offered = (id: string, fireCategory: string) => {
    const c = made('fire-design', { fireCategory })
    return offersFor(box(formOf(c)!, id), { form: formOf(c)!, cert: c, p: place(), s: S, today: '2027-01-15', time: '09:30' }).map((x) => x.says)
  }
  it('goes by its category', () => {
    expect(offered('objectives', 'L1')).toEqual([expect.stringMatching(/^Protection of life:/)])
    expect(offered('objectives', 'M')).toEqual([expect.stringMatching(/^Protection of life:/)])
    expect(offered('objectives', 'P1')).toEqual([expect.stringMatching(/^Protection of property:/)])
    expect(offered('objectives', 'L2; P1')).toEqual([expect.stringMatching(/^Protection of life and of property:/)])
    expect(offered('objectives', '')).toHaveLength(2)
  })
  it('never covers the whole of the building where the category is for a part of it', () => {
    expect(['L4', 'L3', 'L2', 'L5', 'P2', 'L2; P2'].map((x) => offered('areasProtected', x).length)).toEqual([1, 1, 1, 0, 0, 1])
    for (const x of ['L2', 'L3', 'L4', 'L5', 'P2']) expect(offered('areasProtected', x).join(), x).not.toMatch(/whole/i)
  })
  it('is asked about where a system of any size is not to be left running for a week first', () => {
    const said = (pick: string, data: Record<string, unknown>) => {
      const c = made(pick, data)
      return checkCertificate(formOf(c)!, c, place()).filter((x) => x.code === 'soak').map((x) => x.field)
    }
    const none = 'Not necessary: no more than 50 automatic fire detectors'
    expect(said('fire-design', { devices: '50 / 6 / 12', soakTest: none })).toEqual([])
    expect(said('fire-design', { devices: '51 / 6 / 12', soakTest: none })).toEqual(['soakTest'])
    expect(said('fire-design', { devices: '51 / 6 / 12', soakTest: 'Recommended' })).toEqual([])
    expect(said('fire-commission', { devices: '51 / 6 / 12', soakWeeks: 'N/A' })).toEqual(['soakWeeks'])
    expect(said('fire-commission', { devices: '51 / 6 / 12', soakWeeks: '1' })).toEqual([])
  })
})

describe('the size of a fire alarm and its panel', () => {
  const boxes = ['Number of zones / loops', 'Number of detectors / call points / sounders', 'Control and indicating equipment Make / model']
  it('are on the certificate where they were given, and leave no empty boxes where they were not', async () => {
    for (const pick of FIRE.slice(0, 8)) {
      const none = (await pages(made(pick, { fireCategory: 'L1' }))).flat().join(' ')
      for (const x of boxes) expect(none, `${pick}: ${x}`).not.toContain(x)
      expect(none).toContain('System Category L1')
      const all = (await pages(made(pick, { fireCategory: 'L1', zones: '4', devices: '24 / 6 / 12', panel: 'Example Fire', panelLocation: 'Reception' }))).flat().join(' ')
      for (const x of boxes) expect(all, `${pick}: ${x}`).toContain(x)
      expect(all, pick).toMatch(/Make \/ model Example Fire Location Reception/)
    }
  })
})

describe('an extinguisher that is on the register', () => {
  it('goes by the number it has here where its maker gave it none, and that is never put down as its serial number', () => {
    const p = buildDemo()
    const at = { buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 1, y: 1, h: 1, angle: 0 }
    const [a, b] = [addAssetOfType(p, at, 'fire-extinguisher', { name: 'Foam 6 L' }), addAssetOfType(p, at, 'fire-extinguisher', { name: 'Foam 6 L', serial: 'H 4471' })]
    const c = made('extinguishers', {}, p)
    const list = (c.data['tbl:extinguishers'] as Record<string, string>[]).filter((r) => r.rid === a.id || r.rid === b.id)
    expect(list.map((r) => r.serial)).toEqual([a.tag, 'H 4471'])
    expect(a.tag).toBeTruthy()
    c.data.visitDate = '2027-01-04'
    c.data['tbl:extinguishers'] = list.map((r) => ({ ...r, make: 'Harrow', result: 'Pass' }))
    toRegister(p, c)
    expect([a.serial, a.make, b.serial]).toEqual(['', 'Harrow', 'H 4471'])
  })
})

describe('a fire alarm service in the lists', () => {
  const line = (data: Record<string, unknown>) => {
    const p = place()
    return resultWord(certLines({ ...p, certificates: [made('fire-service', data, p)] })[0])
  }
  it('goes by the words that are on it', () => {
    expect(line({ overall: 'SATISFACTORY', systemOperational: 'Yes' })).toEqual({ label: 'SATISFACTORY', cls: 'ok' })
    expect(line({ overall: 'UNSATISFACTORY', systemOperational: 'Yes' })).toEqual({ label: 'UNSATISFACTORY', cls: 'bad' })
    expect(line({ overall: 'SATISFACTORY', systemOperational: 'Yes', obs: [{ code: 'C2', text: 'A detector is missing' }] })).toEqual({ label: 'UNSATISFACTORY', cls: 'bad' })
  })
  it('says whether it works where that is all that is said, or where it was left not working', () => {
    expect(line({ systemOperational: 'Yes' })).toEqual({ label: 'FULLY OPERATIONAL', cls: 'ok' })
    expect(line({ systemOperational: 'No' })).toEqual({ label: 'NOT FULLY OPERATIONAL', cls: 'bad' })
    expect(line({ overall: 'SATISFACTORY', systemOperational: 'No' })).toEqual({ label: 'NOT FULLY OPERATIONAL', cls: 'bad' })
  })
})

describe('false alarms with no number of detectors beside them', () => {
  const asked = (data: Record<string, unknown>) => {
    const c = made('fire-service', { fireCategory: 'L3', visitType: 'Six-monthly service', falseAlarms: '2', falseAlarmRate: '', devices: '', ...data })
    return checkCertificate(formOf(c)!, c, place()).filter((x) => x.code === 'rate-bare')
  }
  it('are asked about, as their rate cannot be worked out', () => {
    expect(asked({}).map((x) => x.field)).toEqual(['devices'])
    expect(asked({ devices: '24 / 6 / 12', falseAlarmRate: '8.3' })).toEqual([])
    expect(asked({ falseAlarms: '0', falseAlarmRate: '0' })).toEqual([])
    expect(asked({ fireCategory: 'M', falseAlarmRate: 'Not applicable' })).toEqual([])
    expect(asked({ falseAlarmRate: '3' })).toEqual([])
  })
})

describe('a list of devices written by hand', () => {
  const t = pickOf('fire-devices')!.sections.find((x) => x.id === 'devices') as Table
  it('calls each by what it is, and says which zone it is in beside that', () => {
    expect(lineWords(t, { no: '2', zone: '1', type: 'Smoke detector', location: 'Office', comments: '' }, 1)).toMatchObject({ no: '2', title: 'Smoke detector', more: 'Zone 1 · Office' })
    expect(lineWords(t, { no: '3', zone: 'First floor', type: 'Heat detector', location: 'Kitchen', comments: '' }, 2).more).toBe('First floor · Kitchen')
  })
  it('says how many there are and where the panel is, until somebody has put something else', () => {
    const form = pickOf('fire-devices')!
    const line = (type: string, location: string) => ({ no: '', zone: '', type, location, comments: '' })
    const list = [line('Fire alarm panel', 'Reception'), line('Smoke detector', 'Office'), line('Optical beam smoke detector', 'Hall'), line('Manual call point', 'Reception'), line('Sounder and visual alarm device', 'Hall')]
    const after = (was: Record<string, unknown>, to: Record<string, unknown>) => {
      const d = structuredClone(to)
      keepInStep(form, was, d)
      return d
    }
    const once = after({}, { 'tbl:devices': list })
    expect(once).toMatchObject({ devices: '2 / 1 / 1', panelLocation: 'Reception' })
    // one more, and it goes along
    expect(after(once, { ...once, 'tbl:devices': [...list, line('Heat detector', 'Kitchen')] })).toMatchObject({ devices: '3 / 1 / 1' })
    // what somebody wrote stays, and two panels do not say where the panel is
    expect(after({ ...once, devices: '40 / 8 / 12' }, { ...once, devices: '40 / 8 / 12', 'tbl:devices': [...list, line('Heat detector', 'Kitchen')] }).devices).toBe('40 / 8 / 12')
    expect(after(once, { ...once, 'tbl:devices': [...list, line('Fire alarm panel', 'Plant room')] }).panelLocation).toBe('')
  })
  it('has a zone to press for each that there is, and the first few where nobody has said how many', () => {
    expect(onALine('devices', 'zone', {}, { zones: '6' })).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(onALine('devices', 'zone', {}, { zones: '1' })).toHaveLength(4)
    expect(onALine('devices', 'zone', {}, {})).toHaveLength(4)
    expect(onALine('devices', 'zone', {}, { zones: '40' })).toHaveLength(12)
  })
})

describe('what is left to do on a fire alarm', () => {
  const [seven, ten] = ['Drawings still to come', 'Log book to be ordered']
  const crossed = { [chkKey('accepted', '7')]: '✗', [remKey('accepted', '7')]: seven, [chkKey('accepted', '10')]: '✗', [remKey('accepted', '10')]: ten }
  const offered = (pick: string, id: string, data: Record<string, unknown>) => {
    const c = made(pick, data)
    return offersFor(box(formOf(c)!, id), { form: formOf(c)!, cert: c, p: place(), s: S, today: '2027-01-15', time: '09:30' }).map((x) => x.says)
  }
  const said = (pick: string, data: Record<string, unknown>) => {
    const c = made(pick, data)
    return checkCertificate(formOf(c)!, c, place()).filter((x) => x.code === 'none-left' || x.code === 'complies')
  }
  it('is what was crossed, and not nothing then', () => {
    expect(offered('fire-accept', 'outstanding', {})).toEqual(['None'])
    expect(offered('fire-accept', 'outstanding', crossed)).toEqual([`${seven}. ${ten}`])
    expect(offered('fire-verify', 'nonCompliances', { [chkKey('opinion', '1')]: '✗', [remKey('opinion', '1')]: 'No call point at the back door' })).toEqual(['No call point at the back door'])
  })
  it('begins with what was written about it, on the services that have no codes', () => {
    const two = { [chkKey('service', '2')]: '✗', [remKey('service', '2')]: 'The one in the kitchen is from 2014' }
    expect(offered('fire-domestic-service', 'defects', {})).toEqual(['None'])
    // it may have been changed on the day, and then there is nothing left to do
    expect(offered('fire-domestic-service', 'defects', two)).toEqual(['The one in the kitchen is from 2014', 'None'])
    expect(offered('fire-domestic-service', 'defects', { ...two, overall: 'UNSATISFACTORY' })).toEqual(['The one in the kitchen is from 2014'])
    const list = [{ type: 'CO2', location: 'Kitchen', result: 'Fail', codes: 'Basic service', notes: 'corroded at the base' }, { type: 'Foam', location: 'Hall', result: 'Pass', notes: 'Seal replaced' }, { type: 'Water', location: 'Store', result: 'Fail', codes: 'Condemned', notes: '' }]
    expect(offered('extinguishers', 'defects', { 'tbl:extinguishers': list, overall: 'UNSATISFACTORY' })).toEqual(['CO2, Kitchen: corroded at the base. Water, Store: condemned'])
  })
  it('is asked about where it says None all the same, and one press writes it there', () => {
    expect(said('fire-accept', { ...crossed, outstanding: `${seven}. ${ten}` })).toEqual([])
    expect(said('fire-accept', { outstanding: 'None' })).toEqual([])
    const [row] = said('fire-accept', { ...crossed, outstanding: 'None' })
    expect(row.text).toBe('Items 7 and 10 are crossed, and “Work required before the system can be accepted” says None.')
    expect(row.fix?.values).toEqual({ outstanding: `${seven}. ${ten}` })
  })
  it('and an opinion that it complies does not go with something that does not', () => {
    const yes = { [chkKey('opinion', '1')]: '✓', [chkKey('opinion', '2')]: '✓' }
    expect(said('fire-verify', { ...yes, nonCompliances: 'None' })).toEqual([])
    expect(said('fire-verify', { ...yes, nonCompliances: 'No call point at the back door' }).map((x) => x.code)).toEqual(['complies'])
  })
})

describe('what is written in beside an item', () => {
  it('is one of the firms on the certificate where it asks who did it', () => {
    expect(besideItem('Specification prepared by', ['Carter Electrical', 'Mill Lane Estates Ltd', 'Carter Electrical ', ''])).toEqual(['Carter Electrical', 'Mill Lane Estates Ltd'])
    expect(besideItem('Details', ['Carter Electrical'])).toEqual([])
    expect(besideItem('This visit', ['Carter Electrical'])).toEqual(['100%', '50%', '25%'])
  })
})

describe('the tests of the cables of a fire alarm', () => {
  it('may be on a sheet of their own, and nothing is missing then', () => {
    const c = made('fire-install', { resultsTo: 'Sam Carter' })
    const said = checkCertificate(formOf(c)!, c, place())
    expect(said.filter((x) => x.section === 'cables')).toEqual([])
    // but it is asked who has them
    const bare = made('fire-install', {})
    expect(checkCertificate(formOf(bare)!, bare, place()).some((x) => x.field === 'resultsTo')).toBe(true)
  })
  it('the next one is the same cable, with the next number and nothing read on it yet', () => {
    const t = pickOf('fire-install')!.sections.find((x) => x.id === 'cables') as Table
    const first = { circuit: 'Loop 1', cable: 'Fire-resistant, 1.5 mm²', ir: '>999', cont: '1.0', notes: 'Screened' }
    expect(more(t, [first], 1)?.rows[1]).toMatchObject({ circuit: 'Loop 2', cable: 'Fire-resistant, 1.5 mm²', ir: '', cont: '', notes: '' })
  })
  it('were given to whoever commissions it, which is the same firm on most', () => {
    const c = made('fire-install', { clientName: 'Mill Lane Estates Ltd' })
    const offered = (id: string) => offersFor(box(formOf(c)!, id), { form: formOf(c)!, cert: c, p: place(), s: { ...S, company: { ...S.company, name: 'Carter Electrical' } }, today: '2027-01-15', time: '09:30' }).map((x) => x.says)
    expect(offered('resultsTo')).toEqual(['Carter Electrical', 'Mill Lane Estates Ltd'])
    expect(offered('drawingsTo')).toEqual(['Carter Electrical', 'Mill Lane Estates Ltd', 'Supplied by others'])
  })
})

describe('what is offered for the work that was done', () => {
  const offered = (data: Record<string, unknown>) => {
    const c = made('fire-service', { visitType: 'Six-monthly', visitCovers: 'Periodic inspection and test', ...data })
    return offersFor(box(formOf(c)!, 'workDone'), { form: formOf(c)!, cert: c, p: place(), s: S, today: '2027-01-15', time: '09:30' }).map((x) => x.says)
  }
  it('does not say that nothing else was needed where something was found', () => {
    expect(offered({})).toEqual(['Serviced and tested. Nothing else was needed'])
    for (const found of [{ [chkKey('tested', '2.11')]: '✗' }, { obs: [{ code: 'C3', text: 'A detector painted over', where: '', item: '' }] }]) {
      expect(offered(found)[0]).toBe('Serviced and tested')
      expect(offered(found).join()).not.toContain('Nothing else')
    }
    expect(offered({ overall: 'UNSATISFACTORY' }).join()).not.toContain('Nothing else')
    expect(offered({ visitCovers: 'Quarterly inspection of vented batteries' })).toEqual(['Batteries checked. Nothing else was needed'])
    expect(offered({ visitCovers: 'Quarterly inspection of vented batteries', [chkKey('tested', '2.12')]: '✗' }).join()).not.toContain('Nothing else')
  })
})

describe('an alarm at home that has had its day', () => {
  const at = (found: string) => {
    const c = made('fire-domestic-service', { visitDate: '2027-01-15', [tblKey('alarms')]: [{ location: 'Kitchen', type: 'Heat', expiry: '2024', tested: '✓' }], [chkKey('service', '2')]: found })
    const form = formOf(c)!
    return {
      asked: checkCertificate(form, c, place()).some((x) => x.code === 'expired'),
      work: offersFor(box(form, 'workDone'), { form, cert: c, p: place(), s: S, today: '2027-01-15', time: '09:30' }).map((x) => x.says),
    }
  }
  it('is asked about, but not once the item about that is crossed', () => {
    expect(at('✓')).toEqual({ asked: true, work: ['Serviced and tested. Nothing else was needed'] })
    expect(at('✗').asked).toBe(false)
    expect(at('✗').work.join()).not.toContain('Nothing else')
  })
})

describe('what is said where nothing was found', () => {
  const says = (c: Certificate) => saysNone(formOf(c)!, found(c), c)
  const found = (c: Certificate) => formOf(c)!.sections.find((s) => s.kind === 'observations')!
  const NONE = 'No observations recorded.'
  const WELL = 'There are no items adversely affecting the operational performance of the fire detection and alarm system.'
  const called = { visitType: 'Special / call-out', systemOperational: 'Yes' }
  const quarter = { visitType: 'Quarterly', visitCovers: 'Quarterly inspection of vented batteries', [chkKey('batteries', '6.1')]: '✓', systemOperational: 'Yes', overall: 'SATISFACTORY' }

  it('is on the screen what is on the paper', async () => {
    for (const [data, words] of [[called, NONE], [quarter, WELL], [{ ...quarter, [chkKey('batteries', '6.2')]: '✗' }, NONE]] as const) {
      const c = made('fire-service', data)
      expect(says(c)).toBe(words)
      expect((await pages(c)).flat().filter((x) => x === NONE || x === WELL)).toEqual([words])
    }
  })
  it('keeps the meaning of the codes with it, and never sends that over the page by itself', async () => {
    // one more line at a time, so that the foot of the page comes at every place in turn
    for (let n = 0; n < 14; n++) {
      const c = made('fire-service', { ...quarter, workDone: Array.from({ length: n + 1 }, (_, i) => `Cell ${i + 1} topped up`).join('\n') })
      const on = await pages(c)
      const at = (re: RegExp) => on.findIndex((x) => x.some((y) => re.test(y)))
      expect(at(/^C1 Danger present/), `${n + 1} lines`).toBe(at(/^There are no items/))
      expect(on.flat().some((x) => /TO BE TAKEN \(CONTINUED\)/.test(x)), `${n + 1} lines`).toBe(false)
    }
  })
})

describe('the name of it at the top of a page', () => {
  it('is broken between what it is about and which certificate of that it is', async () => {
    for (const pick of FIRE) {
      const halves = pickOf(pick)!.title.toUpperCase().split(' — ')
      expect(halves, pick).toHaveLength(2)
      expect((await pages(made(pick)))[0], pick).toEqual(expect.arrayContaining(halves))
    }
  })
})

describe('a list of alarms, of devices or of extinguishers', () => {
  const on = (pick: string, id: string) => pickOf(pick)!.sections.find((x) => x.id === id) as Table
  const gaps = (pick: string, id: string, rows: Record<string, string>[]) => {
    const c = made(pick, { [tblKey(id)]: rows })
    return checkCertificate(formOf(c)!, c, place()).filter((x) => x.code === 'line-gaps' && x.section === id).map((x) => x.text.replace(/^.*: /, ''))
  }
  it('asks for the day an alarm is to be replaced by, when it is serviced as when it goes up', () => {
    for (const pick of ['fire-domestic', 'fire-domestic-service']) expect(asksOn(on(pick, 'alarms'), [], {}).ask.map((c) => c.id), pick).toEqual(expect.arrayContaining(['location', 'type', 'expiry']))
  })
  it('is looked through for one that does not say what it is, or where', () => {
    const serviced = { codes: 'Basic service', result: 'Pass' }
    expect(gaps('extinguishers', 'extinguishers', [{ type: 'Foam', ...serviced }, { location: 'Kitchen', ...serviced }])).toEqual(['one line has nothing under “Location”.', 'one line has nothing under “Type”.'])
    expect(gaps('fire-devices', 'devices', [{ no: '1', zone: '1' }])).toEqual(['one line has nothing under “Type of device”.', 'one line has nothing under “Location”.'])
    for (const pick of ['fire-domestic', 'fire-domestic-service']) expect(gaps(pick, 'alarms', [{ make: 'A maker', tested: '✓' }]), pick).toEqual(['one line has nothing under “Location”.', 'one line has nothing under “Type”.'])
    expect(gaps('extinguishers', 'extinguishers', [{ location: 'Kitchen', type: 'Foam', ...serviced }])).toEqual([])
  })
  it('has what was done to one put down for the rest, with what they came to', () => {
    const t = on('extinguishers', 'extinguishers')
    const like = (codes: string, result = ''): Record<string, string> => ({ location: 'Office', type: 'Foam', codes, result })
    const all = (rows: Record<string, string>[]) => downs(t, rows).find((x) => x.id === 'all')
    const first = [like('Basic service', 'Pass'), like(''), like('')]
    expect(all(first)).toMatchObject({ says: 'Basic service and Pass', n: 2, cols: ['codes', 'result'] })
    expect(fillDown(t, first, all(first)!.cols).map((r) => [r.codes, r.result])).toEqual([['Basic service', 'Pass'], ['Basic service', 'Pass'], ['Basic service', 'Pass']])
    // where it was two things, which of them it was has to be said. One that did not pass says nothing of the rest
    const two = [like('Basic service', 'Pass'), like('Extended service', 'Pass'), like('')]
    expect(fillDown(t, two, ['codes', 'result'])[2]).toMatchObject({ codes: '', result: 'Pass' })
    expect(fillDown(t, [first[0], like('Condemned', 'Fail'), like('')], ['codes', 'result']).map((r) => r.codes)).toEqual(['Basic service', 'Condemned', 'Basic service'])
    // those the job knows of, with nothing said yet
    expect(alikeOn(t, [like(''), like('')]).map((x) => [x.c.label, x.n])).toEqual([['Work done', 2]])
    expect(putAlike(t, [like(''), like('')], t.columns.find((c) => c.id === 'codes')!, 'Basic service', '2027-01-15').map((r) => r.codes)).toEqual(['Basic service', 'Basic service'])
  })
  it('offers what another extinguisher holds only for one with the same in it', () => {
    const t = on('extinguishers', 'extinguishers')
    const rows = [{ location: 'Office', type: 'Foam', capacity: '6 L' }, { location: 'Store', type: 'CO2', capacity: '2 kg' }]
    const holds = (type: string) => offers(t.columns.find((c) => c.id === 'capacity')!, rows, [], { type })
    expect([holds('Foam'), holds('CO2'), holds('Fire blanket')]).toEqual([['6 L'], ['2 kg'], []])
  })
})

describe('the day each extinguisher is due again', () => {
  const form = pickOf('extinguishers')!
  const t = form.sections.find((x) => x.id === 'extinguishers') as Table
  const each = (d: Record<string, unknown>) => (d[tblKey('extinguishers')] as Record<string, string>[]).map((r) => r.next ?? '')
  const list = (...results: string[]) => results.map((result) => ({ location: 'Office', type: 'Foam', codes: 'Basic service', result }))
  /** What a change makes of it. */
  const after = (was: Record<string, unknown>, to: Record<string, unknown>) => {
    const d = { ...was, ...to }
    keepInStep(form, was, d)
    return d
  }
  it('is that of the rest, for those that passed, until one has another', () => {
    const one = after({ nextInterval: '12 months', visitDate: '2027-01-15', nextVisit: '2028-01-15', [tblKey('extinguishers')]: list('', '', '') }, { [tblKey('extinguishers')]: list('Pass', 'Fail', 'Pass') })
    expect(each(one)).toEqual(['2028-01-15', '', '2028-01-15'])
    // sooner for all of them, but for the one that has been given a day of its own
    const own = { ...one, [tblKey('extinguishers')]: (one[tblKey('extinguishers')] as Record<string, string>[]).map((r, i) => (i === 2 ? { ...r, next: '2027-04-15' } : r)) }
    const sooner = after(own, { nextInterval: '6 months' })
    expect([sooner.nextVisit, ...each(sooner)]).toEqual(['2027-07-15', '2027-07-15', '', '2027-04-15'])
    // and one that did not pass after all has none
    expect(each(after(sooner, { [tblKey('extinguishers')]: (sooner[tblKey('extinguishers')] as Record<string, string>[]).map((r, i) => (i ? r : { ...r, result: 'Fail' })) }))).toEqual(['', '', '2027-04-15'])
    // one that somebody has emptied stays empty
    const bare = { ...sooner, [tblKey('extinguishers')]: (sooner[tblKey('extinguishers')] as Record<string, string>[]).map((r) => ({ ...r, next: '' })) }
    expect(each(after(bare, { comments: 'None' }))).toEqual(['', '', ''])
  })
  it('is not asked for on the next line because the last one has it', () => {
    expect(asksOn(t, [{ location: 'Office', type: 'Foam', make: 'A maker', result: 'Pass', next: '2028-01-15' }], {}).ask.map((c) => c.id)).toEqual(['location', 'make', 'type', 'capacity', 'codes', 'result'])
  })
  it('is on the paper, and what nobody filled in has no column there', async () => {
    const c = made('extinguishers', after({ nextInterval: '12 months', visitDate: '2027-01-15', nextVisit: '2028-01-15', [tblKey('extinguishers')]: list('') }, { [tblKey('extinguishers')]: list('Pass') }))
    const heads = async (more: Record<string, string> = {}) => {
      const on = (await pages({ ...c, data: { ...c.data, [tblKey('extinguishers')]: list('Pass').map((r) => ({ ...r, next: '2028-01-15', ...more })) } })).flat().join(' ')
      return ['Location', 'Make', 'Type', 'Fire', 'Capacity', 'Work done', 'Due date', 'Year', 'Serial', 'Parts fitted'].filter((x) => on.includes(x))
    }
    expect((await pages(c)).flat().filter((x) => x === '15/01/2028').length).toBe(2)
    expect(await heads()).toEqual(['Location', 'Make', 'Type', 'Fire', 'Capacity', 'Work done', 'Due date'])
    expect(await heads({ serial: 'X100', made: '2021', notes: 'New pin' })).toHaveLength(10)
  })
})

describe('a result that says something has to be put right', () => {
  const NEEDED = 'defects'
  it('is not offered “None” for what that is, and is asked about where it says so', () => {
    for (const pick of ['fire-domestic-service', 'extinguishers']) {
      const at = (overall: string, defects = '') => {
        const c = made(pick, { overall, [NEEDED]: defects })
        const form = formOf(c)!
        return {
          offered: offersFor(box(form, NEEDED), { form, cert: c, p: place(), s: S, today: '2027-01-15', time: '09:30' }).map((x) => x.says),
          said: checkCertificate(form, c, place()).filter((x) => x.field === NEEDED || x.field === 'overall').map((x) => x.code),
        }
      }
      expect(at('SATISFACTORY').offered, pick).toEqual(['None'])
      expect(at('UNSATISFACTORY').offered, pick).toEqual([])
      expect(at('SATISFACTORY', 'None').said, pick).toEqual([])
      expect(at('UNSATISFACTORY', 'None').said, pick).toEqual(['bad-none'])
      expect(at('UNSATISFACTORY', 'A new one for the kitchen').said, pick).toEqual([])
    }
  })
})

describe('letters at a desk', () => {
  /** One of the answers to an item, as far as the keys go by it. */
  const answer = (...has: string[]) => ({ getAttribute: (k: string) => (k === 'aria-pressed' ? String(has.includes('on')) : null), hasAttribute: (k: string) => has.includes(k) }) as unknown as Element
  it('choose an answer, but not another one straight after a press with the mouse', () => {
    expect(takesLetters(answer())).toBe(true)
    // come to with the keys, whatever is chosen there
    expect(takesLetters(answer('on'))).toBe(true)
    // crossed with the mouse: what is typed next is what was wrong
    expect(takesLetters(answer('on', 'data-hand'))).toBe(false)
  })
})

describe('who signs for a customer', () => {
  it('is offered by name where the customer is a person, and as the firm that they sign for where it is not', () => {
    expect(['Harlow Lettings Ltd', 'Bright and Co', 'Smith & Co', 'The Bright Company', 'St Mary’s School'].every(isBusiness)).toBe(true)
    expect(['Pat Lowe', 'Mr & Mrs Cole', 'Mr and Mrs Cooper', 'Sam Cotter', ''].some(isBusiness)).toBe(false)
  })
})

describe('that nothing else was needed', () => {
  const said = (pick: string, data: Record<string, unknown>) => {
    const c = made(pick, { visitType: 'Six-monthly', visitCovers: 'Periodic inspection and test', workDone: 'Serviced and tested. Nothing else was needed', ...data })
    return checkCertificate(formOf(c)!, c, place()).filter((x) => x.code === 'nothing-else')
  }
  it('is asked about where something is crossed or written up, and one press leaves it out', () => {
    for (const [pick, sec, no] of [['fire-service', 'tested', '2.11'], ['fire-domestic-service', 'service', '2']]) {
      expect(said(pick, {}), pick).toEqual([])
      expect(said(pick, { [chkKey(sec, no)]: '✓' }), pick).toEqual([])
      const [row] = said(pick, { [chkKey(sec, no)]: '✗' })
      expect(row.text, pick).toBe(`Item ${no} is crossed, and the work done says that nothing else was needed.`)
      expect(row.fix?.values, pick).toEqual({ workDone: 'Serviced and tested' })
      expect(said(pick, { [chkKey(sec, no)]: '✗', workDone: 'Serviced and tested, and the standby batteries replaced' }), pick).toEqual([])
    }
    expect(said('fire-service', { obs: [{ code: 'C3', text: 'Zone plan is faded', where: '', item: '' }] }).map((x) => x.text)).toEqual(['An observation is written down, and the work done says that nothing else was needed.'])
    expect(said('fire-domestic-service', { 'tbl:alarms': [{ location: 'Hall', type: 'Heat', tested: '✗' }] }).map((x) => x.text)).toEqual(['Something on the list is crossed, and the work done says that nothing else was needed.'])
  })
})

describe('a template of a fire alarm certificate', () => {
  it('has what is the same on the next job, and not the size, the place or the condition of the one it was made from', () => {
    const one = { zones: '4', devices: '64 / 9 / 18', panelLocation: 'Reception', propertyAge: '30 years', generalCondition: 'Good, with no sign of damage or wear', workDone: 'Serviced and tested. Nothing else was needed' }
    const same = { fireCategory: 'L2; M', panel: 'Example Fire' }
    for (const pick of FIRE.slice(0, 8)) {
      const form = pickOf(pick)!
      const data = { ...made(pick).data, ...same, ...one, visitType: 'Six-monthly', nextInterval: '6 months' }
      const kept = templateData(form, data, ALL_PARTS)
      expect(kept, pick).toMatchObject(same)
      expect(Object.keys(one).filter((k) => k in kept), pick).toEqual([])
      // one that was saved with them before does not put them on another building
      const next: Record<string, unknown> = {}
      putTemplate(form, next, { ...newTemplate(pick, 'Offices', { ...same, ...one }) })
      expect(next, pick).toMatchObject(same)
      expect(Object.keys(one).filter((k) => k in next), pick).toEqual([])
    }
    expect(templateData(pickOf('fire-service')!, { visitType: 'Six-monthly', visitCovers: 'Periodic inspection and test', nextInterval: '6 months' }, ALL_PARTS)).toMatchObject({ visitType: 'Six-monthly', nextInterval: '6 months' })
  })
})

describe('one that is printed to be filled in by hand', () => {
  const blank = (pick: string, data: Record<string, unknown> = {}) => made(pick, { clientName: 'Pat Lowe', ...data })
  const lists = (c: Certificate) => formOf(c)!.sections.filter((x) => x.kind === 'checklist').map((x) => x.title.toUpperCase())
  it('has the lists for every kind of visit, and the box for the next one, as nobody has said yet which it is', async () => {
    const c = blank('fire-service')
    const words = (await pages(c)).flat()
    expect(lists(c).length).toBe(7)
    expect(lists(c).filter((x) => !words.includes(x))).toEqual([])
    expect(words).toContain('Next service due by')
    // there is room to write in what an item asks for, and no dash in the way of it
    const asked = words.filter((x) => x.startsWith('This visit: ')).map((x) => x.slice('This visit: '.length))
    expect([asked.length, asked.every((x) => x.length > 5)]).toEqual([2, true])
  })
  it('has only those of the visit once that has been said', async () => {
    const c = blank('fire-service', { visitType: 'Quarterly', visitCovers: 'Quarterly inspection of vented batteries' })
    const words = (await pages(c)).flat()
    expect(lists(c).filter((x) => words.includes(x)).length).toBe(1)
  })
  it('has no box that is only there with something in it', async () => {
    // who signs is asked for under the signature, and not once more in a box
    expect((await pages(blank('risk'))).flat().filter((x) => x === 'Assessed by').length).toBe(1)
  })
  it('has lines down to the foot of the page for what there is a lot of, and the rest on the next', async () => {
    for (const pick of ['fire-devices', 'extinguishers']) expect((await pages(blank(pick))).length, pick).toBe(2)
  })
})
