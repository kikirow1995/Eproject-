// The forms for small work and the records that go with a job, seen from outside them: what the check says of one, what goes
// over to the next, how one is matched with the job, how the quick way goes through it, and how it prints.

import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { defaultSettings } from '../model/store'
import type { Certificate, Photo, Project } from '../model/types'
import { newCertificate, type Start } from './autofill'
import { checkCertificate, lookOver } from './check'
import { coverSummary, listedCircuits } from './covers'
import { EICR } from './formsCircuits'
import { DANGER, HANDOVER, ISOLATION, MEIWC, MEIWC_MANY, REMEDIAL, VISUAL } from './formsMinor'
import { certPhotos, copyCert } from './life'
import { beforeIssue } from './looked'
import { buildPdf } from './pdf'
import { quickSteps } from './quickSteps'
import { chkKey, sigKey, tblKey, type FormDef } from './schema'

const S = defaultSettings()
S.engineers = [{ id: 'sam', name: 'Sam Carter', position: 'Electrician', signature: '' }]
type Data = Record<string, unknown>
const house = (): Project => Object.assign(buildDemo(), { certificates: [] })
const start = (f: FormDef, p: Project, o: Start = {}, data: Data = {}): Certificate => {
  const c = newCertificate(f.id, p, S, o)
  Object.assign(c.data, data)
  return c
}
const issued = (c: Certificate, on = '2026-01-05'): Certificate => ({ ...c, status: 'issued', issued: on })
const KEEP = { details: true, schedule: true, results: false, obs: false }

describe('what the check says of one', () => {
  const said = (f: FormDef, data: Data) => {
    const p = house()
    return checkCertificate(f, start(f, p, {}, data), p)
  }

  it('says what there is to say of a reading beside the readings, and not of the circuit before them', () => {
    const rows = said(MEIWC, { zs: '9', maxZs: '7.28', irLL: '0.2', polarity: 'No', r1r2: '', r2: '', ring: 'Yes', ringR1: 'N/A', afddFitted: 'Yes', afddBtn: 'N/A' })
    const on = (re: RegExp) => rows.filter((r) => re.test(r.text)).map((r) => [r.section, r.field])
    expect(on(/recorded for the circuit/)).toEqual([['readings', 'r1r2']])
    expect(on(/Polarity is recorded/)).toEqual([['readings', 'polarity']])
    expect(on(/Insulation resistance of/)).toEqual([['readings', 'irLL']])
    expect(on(/ring readings are marked/)).toEqual([['readings', 'ringR1']])
    // not every AFDD has a button to press
    expect(on(/AFDD test/)).toEqual([])
    expect(rows.filter((r) => /Zs/.test(r.text) && r.level === 'error').every((r) => r.section === 'readings')).toBe(true)
    expect(said(MEIWC, { r1r2: '0.42', exp: 'r1r2' }).filter((r) => r.code === 'expected').map((r) => [r.section, r.field])).toEqual([['readings', 'r1r2']])
  })

  it('stops one for earthing that is not good enough for the work, whether it is for one piece of work or several', () => {
    for (const f of [MEIWC, MEIWC_MANY]) expect(said(f, { earthingAdequate: 'No' }).filter((r) => r.field === 'earthingAdequate').map((r) => [r.level, r.text]), f.id).toEqual([['error', 'The earthing and bonding are recorded as not adequate for the work.']])
  })

  it('stops one that says nothing of what was done, and only asks about it on a record that certifies nothing', () => {
    const stopped = (f: FormDef, data: Data = {}) => said(f, data).filter((r) => r.level === 'error').map((r) => r.text).join(' ')
    expect(stopped(MEIWC, { extent: '' })).toMatch(/description of the minor works/i)
    expect(stopped(MEIWC_MANY, { [tblKey('works')]: [{}, {}, {}] })).toMatch(/(^|\. )Description of the minor works: nothing entered/)
    expect(stopped(MEIWC_MANY, { [tblKey('works')]: [{ what: 'Socket added' }, {}] })).not.toMatch(/nothing entered/)
    for (const f of [REMEDIAL, HANDOVER]) expect(stopped(f), f.id).not.toMatch(/nothing entered/)
  })

  it('counts the circuits on a report by eye that nothing is said of', () => {
    const lines = (data: Data = {}) => said(VISUAL, data).filter((r) => r.section === 'finals').map((r) => `${r.level} ${r.field} ${r.text}`)
    expect(lines()).toEqual(['warn t-finals:r0:result Final circuits: 10 lines have nothing under “Condition”.'])
    expect(lines({ [tblKey('finals')]: ['Lighting', 'Sockets', 'Cooker'].map((what, i) => ({ what, result: i === 1 ? '' : 'Satisfactory' })) })).toEqual(['warn t-finals:r1:result Final circuits: one line has nothing under “Condition”.'])
  })

  it('does not let a report by eye be satisfactory without a word where something on it is not', () => {
    const wrong = { overall: 'SATISFACTORY', cuCondition: 'Unsatisfactory' }
    const about = (data: Data) => said(VISUAL, data).filter((r) => r.field === 'overall').map((r) => [r.level, r.text])
    expect(about(wrong)).toEqual([['warn', '1 thing is put down as not right, with no observations to say what is wrong. Give each a code, and the result follows from those.']])
    expect(about({ ...wrong, obs: [{ id: 'a', code: 'C3', text: 'No lid on one way', where: 'Hall' }] })).toEqual([])
  })
})

describe('which circuit it is for', () => {
  it('goes by the number and the name that were typed, together or each in its own box', () => {
    const p = house()
    const c = start(MEIWC, p, {}, { circuitNo: '3', circuitRef: 'Lights — ground floor' })
    delete c.covers
    expect(listedCircuits(p, c)).toEqual([p.circuits[2].id])
    Object.assign(c.data, { circuitNo: '9A', circuitRef: 'Pond pump' })
    expect(coverSummary(p, c)).toBe('1 circuit: 9A. Pond pump')
    // one from before has both in the one box
    Object.assign(c.data, { circuitNo: undefined, circuitRef: '3. Lights — ground floor' })
    expect(listedCircuits(p, c)).toEqual([p.circuits[2].id])
  })
})

describe('what goes over to the next', () => {
  it('is never the risks of the last danger, nor the lines of another list of the same name', () => {
    const p = house()
    expect(copyCert(issued(start(DANGER, p, {}, { [chkKey('risks', '1')]: '✓' })), DANGER, KEEP, p, S).data[chkKey('risks', '1')]).toBeUndefined()
    const done = start(REMEDIAL, p, {}, { [tblKey('works')]: [{ rid: 'x', code: 'C2', fault: 'No bonding', done: '✓', how: 'Bonded', date: '2026-01-04', cert: 'MW-1' }] })
    expect(copyCert(issued(done), MEIWC_MANY, KEEP, p, S).data[tblKey('works')]).toBeUndefined()
    // the same one again has its lines
    const works = [{ what: 'One socket added', where: 'Hall', circuit: '2' }]
    expect(copyCert(issued(start(MEIWC_MANY, p, {}, { [tblKey('works')]: works })), MEIWC_MANY, KEEP, p, S).data[tblKey('works')]).toEqual(works)
  })

  it('is when the last full inspection was, on a report by eye', () => {
    const p = buildDemo()
    const eicr = start(EICR, p, {}, { inspDateFrom: '2026-03-02', inspDateTo: '2026-03-03' })
    p.certificates.push({ ...issued(eicr, '2026-03-04'), whole: true })
    const c = start(VISUAL, p)
    expect(c.data.lastInspection).toBe('2026-03-03')
    const again = copyCert(issued(c, '2026-09-05'), VISUAL, KEEP, p, S)
    expect([again.data.lastInspection, again.data.recordsAvailable]).toEqual(['2026-03-03', undefined])
  })
})

describe('the quick way through one', () => {
  it('asks for the whole of the work on a job sheet that is to be continued, with nothing used on it yet', () => {
    const p = house()
    const c = start(HANDOVER, p, {}, { jobDone: 'To be continued', clientName: 'Pat Lowe', siteAddress: '1 High Street' })
    // as it is on the screen: the boxes that were empty when it was opened are asked still
    const asked = ['jobDate', 'jobArrive', 'jobLeave', 'jobDone', 'extent', 'jobRest', 'jobFurther']
    const work = quickSteps(HANDOVER, c, p, S, { was: new Set(asked) }).find((x) => x.parts.includes('work'))
    expect(work?.boxes.filter((b) => b.asked).map((b) => b.f.id)).toEqual(asked)
    expect(work?.tables).toEqual(['materials'])
  })

  it('leaves only the restoration for afterwards on an isolation, and hands it over without that', () => {
    const p = house()
    const procedure = ISOLATION.sections.flatMap((x) => (x.kind === 'checklist' ? x.items.map((i) => [chkKey(x.id, i.no), x.outcomes[0]]) : []))
    const c = start(ISOLATION, p, { of: p.circuits[5].id }, { equipmentWhere: 'Bathroom', extent: 'Shower replaced', isoDate: '2026-01-05', isoTime: '09:00', isoHow: 'Fuses removed', isoOther: 'None', isoComments: 'None', instVoltage: 'V1', instProving: 'P1', ...Object.fromEntries(procedure) })
    // nothing is left under the isolation itself. What is only known once the work is over waits for whoever comes back to it
    const firm = { ...S, company: { ...S.company, name: 'Carter Electrical', address: '1 High Street', registration: '000000' } }
    const found = checkCertificate(ISOLATION, c, p, '2026-01-05', firm.company)
    const left = quickSteps(ISOLATION, c, p, firm, { found }).filter((x) => x.kind !== 'sign' && !x.done)
    expect([left.map((x) => [x.title, x.left]), found.filter((r) => r.section !== 'sign').map((r) => r.text)]).toEqual([[['Restoration', 2]], []])
    // and the supply is still off when it is handed over: whoever isolated it signs, and it goes out
    const first = () => beforeIssue(lookOver(ISOLATION, c, p, '2026-01-05', firm.company).open, ['sign'], new Set(), false)
    expect(first()).toBe('sign')
    for (const [part, v] of [['name', 'Sam Carter'], ['signature', 'data:,'], ['date', '2026-01-05']]) c.data[sigKey('engineer', part)] = v
    expect(first()).toBeUndefined()
  })
})

describe('the print of one', () => {
  /** What is written on each page. */
  const pages = async (c: Certificate, f: FormDef, p: Project) => {
    const doc = await buildPdf(issued(c), f, p, S)
    return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))
  }
  /** The page that has it, from the first. */
  const on = (all: string[][], text: string) => all.findIndex((x) => x.some((t) => t.includes(text)))
  /** Without the marks that a letter of the print has another way of writing. */
  const plain = (s: string) => s.replace(/[^\x20-\x7e]|'/g, '').replace(/\s+/g, ' ')

  it('has somewhere to sign when the supply is turned back on, and nothing for a second signature that nobody gave', async () => {
    const p = house()
    expect(on(await pages(start(ISOLATION, p), ISOLATION, p), 'Re-energised by')).toBeGreaterThan(-1)
    expect(on(await pages(start(MEIWC, p), MEIWC, p), 'Authorised for issue by')).toBe(-1)
  })

  it('never has a sign-off by itself on the last page', async () => {
    const p = house()
    const over: number[] = []
    for (const lines of [0, 3, 5, 7, 9, 12]) {
      const c = start(HANDOVER, p, {}, { [tblKey('materials')]: Array.from({ length: lines }, (_, i) => ({ item: `Item ${i + 1}`, qty: '1' })) })
      const all = await pages(c, HANDOVER, p)
      over.push(all.length)
      expect(on(all, 'Work area left clean and tidy'), `${lines} lines`).toBe(on(all, 'I confirm that the work described above has been carried out.'))
    }
    expect(over).toContain(2)
  })

  it('has each paragraph of its guidance on one page, and the day it was issued in full on the front', async () => {
    const p = house()
    const words = MEIWC.sections.find((s) => s.kind === 'text')!.body
    for (const lines of [0, 4, 8, 12]) {
      const c = start(MEIWC, p, {}, { circuitNo: '14', circuitRef: 'Sockets in the kitchen, the utility room and the garage, with the freezer on a spur of its own', circuitRemarks: 'Tested again after the plaster was dry. '.repeat(lines * 3) })
      const all = await pages(c, MEIWC, p)
      const whole = all.map((x) => plain(x.join(' ')))
      expect(words.filter((w) => !whole.some((x) => x.includes(plain(w)))), `${lines} lines`).toEqual([])
      expect(all[0]).toContain('5 January 2026')
    }
  })

  it('has the photos of a danger on its second page, with those that were taken of it before the notice was begun', async () => {
    const p = house()
    const [o] = p.observations
    const photo = (id: string, on: Photo['on'], more: Partial<Photo> = {}): Photo => ({ id, on, created: '', w: 4, h: 3, ...more })
    p.photos = [photo('a', { t: 'obs', id: o.id }, { caption: 'With the front off' }), photo('b', { t: 'obs', id: o.id }, { private: true }), photo('c', { t: 'job' })]
    const c = start(DANGER, p, { of: o.id }, { dangerWhat: 'Live parts that can be touched', dangerAction: 'Switched off and locked off', dangerNext: 'Fit a new front' })
    const bare = await pages(c, DANGER, p)
    p.photos.push(photo('d', { t: 'cert', id: c.id }))
    const photos = certPhotos(p, c)
    expect(photos).toEqual([{ id: 'a', item: 0, caption: 'With the front off' }, { id: 'd', item: 0, caption: '' }])
    const four = [...photos, { id: 'e', item: 0, caption: '' }, { id: 'f', item: 0, caption: '' }]
    const all = await pages({ ...c, photos: four }, DANGER, p)
    expect([all.length, on(all, 'PHOTOGRAPHS'), on(all, 'WHAT TO DO NOW')]).toEqual([bare.length, 1, 1])
    expect(all[1].filter((x) => /^Photo \d/.test(x))).toEqual(['Photo 1: With the front off', 'Photo 2', 'Photo 3', 'Photo 4'])
    // more than there is room for in one row have a page of their own
    expect(on(await pages({ ...c, photos: [...four, { id: 'g', item: 0, caption: '' }] }, DANGER, p), 'PHOTOGRAPHS')).toBe(bare.length)
  })

  it('names whoever signed under the schedule of a certificate for several works', async () => {
    const p = house()
    const c = start(MEIWC_MANY, p, { scope: p.circuits.slice(0, 2).map((x) => x.id) }, { [sigKey('declarant', 'name')]: 'Alex Fields' })
    const all = await pages(c, MEIWC_MANY, p)
    expect(all.filter((x) => x.includes('Alex Fields'))).toHaveLength(2)
    expect(all.at(-1)).toContain('Alex Fields')
  })
})
