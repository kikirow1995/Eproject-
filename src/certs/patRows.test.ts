import { describe, expect, it } from 'vitest'
import { addTest, readOff } from '../model/assets'
import { assetFrom, loadShelf, shelfNow, type LibThing, type ModelSpec } from '../model/library'
import { addAsset, newProject, today } from '../model/ops'
import { missTest } from '../model/patround'
import { addDays } from '../model/quote'
import { defaultSettings } from '../model/store'
import type { PatRecord } from '../model/types'
import { newCertificate } from './autofill'
import { FORM } from './forms'
import { patDay, patRows } from './patRows'
import type { ColumnDef, FormDef } from './schema'

const at = (p: ReturnType<typeof newProject>) => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 1, y: 1, h: 0, angle: 0 })
const tested = (more: Partial<PatRecord> = {}): PatRecord => ({ date: today(), cls: 'I', visual: true, result: 'pass', by: 'Alex Carter', note: '', ...more })
/** The same form with a box for everything that is known of an appliance and its test. */
const full: FormDef = {
  ...FORM.pat,
  sections: FORM.pat.sections.map((s) =>
    s.kind === 'table' && s.id === 'items'
      ? { ...s, columns: ['tag', 'desc', 'make', 'model', 'serial', 'location', 'sort', 'cls', 'lead', 'fuseNeeded', 'fuse', 'visual', 'polarity', 'earth', 'irV', 'ir', 'leak', 'works', 'result', 'action', 'date', 'next', 'label', 'notes'].map((id): ColumnDef => ({ id, label: id, ...(id === 'result' ? { options: ['Pass', 'Fail', 'Not tested'] } : {}) })) }
      : s,
  ),
}
/** And with a box for next to nothing: a form of before, or somebody's own. */
const SHORT = ['tag', 'desc', 'cls', 'visual', 'earth', 'ir', 'fuse', 'result', 'date', 'notes']
const short: FormDef = {
  ...FORM.pat,
  sections: FORM.pat.sections.map((s) => (s.kind === 'table' && s.id === 'items' ? { ...s, columns: s.columns.filter((c) => SHORT.includes(c.id)).map((c) => (c.id === 'result' ? { ...c, options: ['Pass', 'Fail'] } : c)) } : s)),
}
const office = () => {
  const p = newProject('Office')
  const kettle = addAsset(p, at(p), 'Kettle', 'appliance', { tag: 'APP-001', make: 'Swan', model: 'K1', serial: '0042' })
  const lead = addAsset(p, at(p), 'Extension lead', 'appliance', { tag: 'APP-002' })
  addAsset(p, at(p), 'Office chair', 'other', { tag: 'OCH-001', plain: true })
  return { p, kettle, lead }
}

describe('what a round gives to its certificate', () => {
  it('is a line for each appliance and none for a chair, with the results of this visit only', () => {
    const { p, kettle, lead } = office()
    addTest(kettle, tested({ earthOhm: 0.08, irMOhm: 299, fuse: '13' }), 12)
    addTest(lead, tested({ date: '2020-01-01', cls: 'II' }))
    const rows = patRows(p, short)
    expect(rows.map((r) => r.tag)).toEqual(['APP-001', 'APP-002'])
    expect(rows[0]).toMatchObject({ rid: kettle.id, desc: 'Kettle Swan K1', cls: 'I', visual: '✓', earth: '0.08', fuse: '13', result: 'Pass', date: today(), notes: '' })
    // what it was last time is known, and is not a result of today
    expect(rows[1]).toMatchObject({ cls: 'II', visual: '', earth: '', result: '', date: '' })
    // only what the form has a box for
    for (const form of [short, FORM.pat, full]) {
      const cols = form.sections.flatMap((s) => (s.kind === 'table' && s.id === 'items' ? s.columns.map((c) => c.id) : []))
      for (const r of patRows(p, form)) expect(Object.keys(r).filter((k) => k !== 'rid').sort()).toEqual([...cols].sort())
    }
  })

  it('gives the certificate the day that they were tested, and the last of them where it went on over several', () => {
    const { p, kettle, lead } = office()
    const begun = () => newCertificate('pat', p, defaultSettings()).data.visitDate
    expect(patDay(patRows(p, full))).toBe('')
    expect(begun()).toBeUndefined()
    const before = addDays(today(), -2)
    addTest(kettle, tested({ date: before }), 12)
    expect([patDay(patRows(p, full)), begun()]).toEqual([before, before])
    addTest(lead, tested(), 12)
    expect([patDay(patRows(p, full)), begun()]).toEqual([today(), today()])
  })

  it('has everything that was read and seen where the form has room for it, and what was done about it', () => {
    const { p, kettle, lead } = office()
    kettle.elec = { cls: 'I', fuse: 13, sort: 'portable', lead: { m: 1.2, csa: 0.75 }, read: { fuse: true, lead: true } }
    addTest(kettle, tested({ earthOhm: 0.12, irMOhm: 299, irV: 500, leakMa: 0.2, fuse: '13', polarity: true, works: true, label: 'L-7', did: 'Fuse changed', note: 'It had a 3 A one in' }), 12)
    missTest(lead, 'In use')
    const [a, b] = patRows(p, full)
    expect(a).toMatchObject({ desc: 'Kettle', make: 'Swan', model: 'K1', serial: '0042', sort: 'Portable', lead: '1.2 × 0.75', fuseNeeded: '13', polarity: '✓', irV: '500', leak: '0.2', works: '✓', label: 'L-7', action: 'Fuse changed', notes: 'It had a 3 A one in', next: kettle.nextDue })
    expect(b).toMatchObject({ sort: 'Lead', result: 'Not tested', action: 'In use', date: '', notes: '' })
    // the same on a form with no box for either
    const [c, d] = patRows(p, short)
    expect(c.notes).toBe('Fuse changed. It had a 3 A one in')
    expect([d.result, d.notes]).toEqual(['', 'Not tested: in use'])
  })

  it('has nothing on it of what is only usual for such a thing, until somebody has seen that it is so', async () => {
    await loadShelf()
    const { p } = office()
    const t = shelfNow().get('kettle') as LibThing & { spec: ModelSpec }
    const { name, category, ...rest } = assetFrom(t)
    const a = addAsset(p, at(p), name, category, { ...rest, tag: 'APP-003' })
    expect(a.elec).toMatchObject({ cls: 'I', fuse: 13 })
    // what sort of thing it is needs no plate to tell
    expect(patRows(p, full)[2]).toMatchObject({ tag: 'APP-003', sort: 'Portable', cls: '', lead: '', fuseNeeded: '', result: '' })
    a.elec = readOff(a.elec, { cls: 'I', fuse: 13 })
    expect(patRows(p, full)[2]).toMatchObject({ cls: 'I', fuseNeeded: '13', result: '' })
  })
})
