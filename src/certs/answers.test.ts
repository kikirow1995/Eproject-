import { describe, expect, it } from 'vitest'
import { FORM } from './forms'
import { isFact, isPressed, mayBeToday, needsRow, onOneLine, pickMany, standing, toneOf, withUnit } from './answers'
import { groupsOf } from './groups'
import { manyOf, type FieldDef } from './schema'

const box = (id: string, form = 'eic'): FieldDef => FORM[form].sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((f) => f.id === id)!

describe('the colour of an answer', () => {
  it('is green for what is right, red for what is not, and grey where it says neither', () => {
    expect(['Yes', '✓', 'Pass', 'SATISFACTORY'].map((o) => toneOf(o))).toEqual(['', '', '', ''])
    expect(['No', '✗', 'Fail', 'UNSATISFACTORY', 'C1', 'C2'].map((o) => toneOf(o))).toEqual(['c2', 'c2', 'c2', 'c2', 'c2', 'c2'])
    expect(['C3', 'FI'].map((o) => toneOf(o))).toEqual(['c3', 'c3'])
    expect(['N/A', 'LIM', 'N/V', 'Not apparent'].map((o) => toneOf(o))).toEqual(['na', 'na', 'na', 'na'])
  })
  it('says nothing of right or wrong where there is none', () => {
    expect(toneOf('Copper')).toBe('cx-any')
    expect(toneOf('No', isFact(box('otherSources')))).toBe('cx-any')
    expect(toneOf('No', isFact({ label: 'AFDD fitted' }))).toBe('cx-any')
    expect(toneOf('No', isFact(box('polaritySupply')))).toBe('c2')
  })
})

describe('answers to press', () => {
  it('are there for a few short ones, and a list for the rest', () => {
    expect(isPressed(box('acdc'))).toBe(true)
    expect(isPressed(box('mainPoles'))).toBe(true)
    expect(isPressed(box('zeHow'))).toBe(true)
    expect(isPressed(box('earthing'))).toBe(false)
    expect(isPressed(box('meansEarthing'))).toBe(false)
    expect(isPressed({ type: 'select', options: ['', 'Yes', 'No'] })).toBe(true)
    expect(isPressed({ type: 'text' })).toBe(false)
  })
  it('take the whole width of a phone where half of it is not enough', () => {
    expect(needsRow(box('polaritySupply'))).toBe(false)
    expect(needsRow(box('zeHow'))).toBe(true)
    expect(needsRow(box('ze'))).toBe(false)
    // so that the one chosen from a list can be read to its end
    expect(needsRow({ type: 'select', options: ['', 'Self-contained', 'Central battery', 'Central power supply', 'Mixed'] })).toBe(true)
    expect(needsRow({ type: 'select', options: ['', '1-phase, 2-wire', '1-phase, 3-wire', '3-phase, 3-wire', '3-phase, 4-wire', 'Other'] })).toBe(false)
  })
})

describe('the boxes of a group on the screen', () => {
  const of = (sec: string, name: string, form = 'eic') => {
    const s = FORM[form].sections.find((x) => x.id === sec)!
    return groupsOf(FORM[form], s, s.kind === 'fields' ? s.fields : []).find((g) => (g.name ?? '') === name)!.boxes
  }
  it('share a line of a phone two by two where they are short, and none has half of one to itself', () => {
    const boxes = of('supply', 'Supply parameters')
    expect(boxes.map((b) => b.f.id)).toEqual(['u', 'u0', 'freq', 'ipf', 'ze', 'zeHow'])
    expect(standing(boxes)).toEqual(['cx-half', 'cx-half', 'cx-half', 'cx-half', '', 'cx-row'])
    // a name of more than two lines over it is too much for half
    expect(standing([boxes[0], { ...boxes[1], says: 'Rated residual operating current IΔn of the main switch' }])).toEqual(['', ''])
  })
  it('have at least half of a wide line where words have one to themselves', () => {
    const [u] = of('supply', 'Supply parameters')
    const word = { f: { id: 'x', label: 'Weather', type: 'text', w: 3 } satisfies FieldDef, says: 'Weather', w: 3 }
    expect(standing([word])).toEqual(['cx-alone'])
    expect(standing([u])).toEqual([''])
    expect(standing([word, { ...word, w: 12 }, word, word])).toEqual(['cx-half cx-alone', 'cx-half', 'cx-half', 'cx-half'])
  })
})

describe('what is in a box, with its unit', () => {
  it('has it after a figure, and not after a word or where it was written with one', () => {
    expect([withUnit('100', 'A'), withUnit('>999', 'MΩ'), withUnit('0.35', 'Ω')]).toEqual(['100 A', '>999 MΩ', '0.35 Ω'])
    expect([withUnit('N/A', 'A'), withUnit('LIM', 'Ω'), withUnit('', 'A'), withUnit('230')]).toEqual(['N/A', 'LIM', '', '230'])
    expect([withUnit('1', 'years'), withUnit('12', 'years'), withUnit('1', 'Ω'), withUnit('0.1', 'weeks')]).toEqual(['1 year', '12 years', '1 Ω', '0.1 weeks'])
    expect([withUnit('60 kVA', 'A'), withUnit('16mm²', 'mm²'), withUnit('3500 kWh/year', 'kWh/year')]).toEqual(['60 kVA', '16mm²', '3500 kWh/year'])
  })
})

describe('what was written on several lines', () => {
  it('stands on one with its words apart, in a box that has only one', () => {
    expect(onOneLine('Behind the bar\nby the hatch \r\n\r\n top shelf')).toBe('Behind the bar by the hatch top shelf')
    expect([onOneLine('16 mm²  copper'), onOneLine('')]).toEqual(['16 mm²  copper', ''])
  })
})

describe('more than one answer', () => {
  const kinds = ['L1', 'L2', 'M', 'P1']
  it('is kept in the order of the form, whichever was pressed first', () => {
    expect(pickMany(pickMany('', 'P1', kinds), 'L1', kinds)).toBe('L1; P1')
    expect(pickMany('L1; P1', 'L1', kinds)).toBe('P1')
  })
  it('keeps what an older one says that is not among them', () => {
    expect(pickMany('L1/P1', 'M', kinds)).toBe('M; L1/P1')
    expect(manyOf(pickMany('M; L1/P1', 'L1/P1', kinds))).toEqual(['M'])
  })
  it('has nothing beside a None', () => {
    expect(pickMany('L1; M', 'None', [...kinds, 'None'])).toBe('None')
    expect(pickMany('None', 'L1', [...kinds, 'None'])).toBe('L1')
  })
})

describe('today', () => {
  it('is offered for a day that something is done, and not for one that is to come or is long past', () => {
    expect(mayBeToday({ id: 'visitDate', label: 'Date of the visit' })).toBe(true)
    expect(mayBeToday({ id: 'lastInspection', label: 'Date of last inspection' })).toBe(false)
    expect(mayBeToday({ id: 'nextInspectionDate', label: 'To be inspected again' })).toBe(false)
    expect(mayBeToday({ id: 'expiry', label: 'Replace by' })).toBe(false)
  })
})
