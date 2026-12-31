import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Checklist } from './Checklist'
import { FORM } from './forms'
import { addItem, chosen, describeItem, halves, inParts, itemsOf, leftIn, outcomeKey, outcomesOf, record, recordRest, removeItem, restDone, restSays, type List } from './lists'
import { chkKey, observations, remKey, type CheckItem, type SectionDef } from './schema'

const list = (more: Partial<List> = {}): List => ({
  kind: 'checklist',
  id: 'c',
  title: 'Checks',
  outcomes: ['✓', '✗', 'N/A'],
  items: [
    { no: '1', text: 'Supplies', head: true },
    { no: '1.1', text: 'Mains supply labelled' },
    { no: '1.2', text: 'Battery big enough' },
    { no: '~1', text: 'Only where there is one.', head: true, note: true },
    { no: '1.3', text: 'Central battery ventilated', usual: 'N/A' },
    { no: '2', text: 'Cables', head: true },
    { no: '2.1', text: 'Cables held up' },
  ],
  ...more,
})
const coded = FORM.eicr.sections.find((s): s is Extract<SectionDef, { kind: 'checklist' }> => s.id === 'insp')!
const at = (sec: List, no: string): CheckItem => sec.items.find((x) => x.no === no)!

describe('what an item came to', () => {
  it('goes against the item, and off it again', () => {
    const d: Record<string, unknown> = {}
    record(d, list(), at(list(), '1.1'), '✗', true)
    expect(d).toEqual({ [chkKey('c', '1.1')]: '✗' })
    record(d, list(), at(list(), '1.1'), '', true)
    expect(leftIn(list(), d)).toHaveLength(4)
  })

  it('makes an observation of an item that is given a code, and says the same on both', () => {
    const d: Record<string, unknown> = {}
    record(d, coded, at(coded, '4.3'), 'C2', true)
    expect(observations(d)).toEqual([{ code: 'C2', text: at(coded, '4.3').text, where: '', item: '4.3' }])
    record(d, coded, at(coded, '4.3'), 'C3', true)
    expect(observations(d).map((o) => o.code)).toEqual(['C3'])
    // nothing had been said on it, so it goes when the item turns out to be right
    record(d, coded, at(coded, '4.3'), '✓', true)
    expect(observations(d)).toEqual([])
    expect(d[chkKey('insp', '4.3')]).toBe('✓')
  })

  it('keeps an observation that has been written up, though the item no longer has a code', () => {
    const d: Record<string, unknown> = {}
    record(d, coded, at(coded, '4.3'), 'C2', true)
    d.obs = observations(d).map((o) => ({ ...o, text: 'Cover missing in the garage' }))
    record(d, coded, at(coded, '4.3'), '✓', true)
    expect(observations(d)).toHaveLength(1)
  })

  it('makes none where the form has nowhere for it', () => {
    const d: Record<string, unknown> = {}
    record(d, coded, at(coded, '4.3'), 'C2', false)
    expect(d.obs).toBeUndefined()
  })

  it('can be a cross where the list is coded and the item says so', () => {
    expect(outcomesOf(coded, { no: 'x', text: '', cross: true })).toContain('✗')
    expect(outcomesOf(coded, { no: 'x', text: '' })).not.toContain('✗')
    expect(outcomesOf(list(), { no: 'x', text: '', cross: true })).toEqual(['✓', '✗', 'N/A'])
  })
})

describe('the rest of a list at one press', () => {
  it('gives each one what it nearly always comes to, and says so before and after', () => {
    const sec = list()
    const d: Record<string, unknown> = { [chkKey('c', '1.1')]: '✗' }
    const left = leftIn(sec, d)
    expect(left.map((x) => x.no)).toEqual(['1.2', '1.3', '2.1'])
    expect(restSays(sec, left)).toBe('Rest ✓, 1 of them N/A')
    expect(restSays(sec, left, true)).toBe('Rest ✓, 1 N/A')
    expect(restDone(sec, left)).toBe('2 items marked ✓, 1 N/A')
    recordRest(d, sec, left)
    expect(['1.1', '1.2', '1.3', '2.1'].map((no) => d[chkKey('c', no)])).toEqual(['✗', '✓', 'N/A', '✓'])
  })

  it('puts one thing on all of them where that is asked for, and leaves what is there', () => {
    const sec = list()
    const d: Record<string, unknown> = { [chkKey('c', '1.1')]: '✓' }
    recordRest(d, sec, itemsOf(sec, d), 'N/A')
    expect(['1.1', '1.2', '1.3', '2.1'].map((no) => d[chkKey('c', no)])).toEqual(['✓', 'N/A', 'N/A', 'N/A'])
    expect(restDone(sec, [at(sec, '1.2')], 'N/A')).toBe('1 item marked N/A')
  })

  it('says it as the list does', () => {
    expect(restSays(list({ outcomes: ['Yes', 'No'] }), [at(list(), '1.1')])).toBe('Rest Yes')
    expect(restSays(list(), [at(list(), '1.3')])).toBe('Rest N/A')
  })

  it('has nothing left on a list of what applies', () => {
    const sec = list({ pick: true, outcomes: ['✓'] })
    expect(leftIn(sec, {})).toEqual([])
    expect(chosen(sec, { [chkKey('c', '1.2')]: '✓' }).map((x) => x.no)).toEqual(['1.2'])
  })
})

describe('a list in its parts', () => {
  it('has each heading with what is under it, and no words between them', () => {
    expect(inParts(list().items).map((x) => [x.head?.no, x.items.map((i) => i.no)])).toEqual([['1', ['1.1', '1.2', '1.3']], ['2', ['2.1']]])
  })
  it('keeps a part that is one item out of the one before it', () => {
    const parts = inParts(coded.items)
    expect(parts.find((x) => x.items.some((i) => i.as === '2.0'))?.head).toBeUndefined()
    expect(parts.flatMap((x) => x.items)).toHaveLength(coded.items.filter((x) => !x.head).length)
  })
})

describe('a list as two beside each other', () => {
  const nos = (x: CheckItem[]) => x.map((i) => i.no)
  it('is cut in the middle', () => {
    const [a, b] = halves(['1', '2', '3', '4', '5'].map((no) => ({ no, text: '' })))
    expect([nos(a), nos(b)]).toEqual([['1', '2', '3'], ['4', '5']])
  })
  it('never leaves a heading behind', () => {
    const [a, b] = halves([{ no: '1', text: '' }, { no: '2', text: '' }, { no: 'h', text: '', head: true }, { no: '3', text: '' }, { no: '4', text: '' }])
    expect([nos(a), nos(b)]).toEqual([['1', '2', 'h', '3'], ['4']])
    expect(halves([{ no: 'h', text: '', head: true }, { no: '1', text: '' }]).map(nos)).toEqual([['h', '1'], []])
  })
})

describe('a key pressed on an item', () => {
  it('stands for what is on the list, and for nothing that is not', () => {
    expect(['y', '/', '1', '2', '3', 'f', 'n', 'l', 'v', 'x'].map((k) => outcomeKey(k, coded.outcomes))).toEqual(['✓', '✓', 'C1', 'C2', 'C3', 'FI', 'N/A', 'LIM', 'N/V', undefined])
    expect(['1', 'x', 'n', '2'].map((k) => outcomeKey(k, ['✓', '✗', 'N/A']))).toEqual(['✓', '✗', 'N/A', undefined])
    expect(['y', 'x', '1'].map((k) => outcomeKey(k, ['Yes', 'No']))).toEqual(['Yes', 'No', 'Yes'])
    expect(outcomeKey('Backspace', ['✓'])).toBe('')
    expect(outcomeKey('Tab', ['✓'])).toBeUndefined()
  })
})

describe('an item of your own', () => {
  it('counts once it says something, and takes all that was said of it along when it goes', () => {
    const sec = list()
    const d: Record<string, unknown> = {}
    // told which it is, whoever added it can put the keyboard in its box
    expect([addItem(d, sec), addItem(d, sec)]).toEqual(['X1', 'X2'])
    expect(itemsOf(sec, d)).toHaveLength(4)
    describeItem(d, sec, 'X2', 'Key safe by the door')
    expect(itemsOf(sec, d).at(-1)).toEqual({ no: 'X2', text: 'Key safe by the door' })
    d[chkKey('c', 'X2')] = '✗'
    d[remKey('c', 'X2')] = 'No key in it'
    removeItem(d, sec, { no: 'X2', text: 'Key safe by the door' }, true)
    expect(Object.keys(d)).toEqual(['extra:c'])
    expect((d['extra:c'] as unknown[]).length).toBe(1)
  })
  it('takes its observation along, unless that has words of its own', () => {
    const d: Record<string, unknown> = {}
    addItem(d, coded)
    describeItem(d, coded, 'X1', 'Shed supply')
    const own = { no: 'X1', text: 'Shed supply' }
    record(d, coded, own, 'C2', true)
    removeItem(d, coded, own, true)
    expect(observations(d)).toEqual([])
    addItem(d, coded)
    describeItem(d, coded, 'X1', 'Shed supply')
    record(d, coded, own, 'C2', true)
    d.obs = observations(d).map((o) => ({ ...o, text: 'The cable to the shed is not buried' }))
    removeItem(d, coded, own, true)
    expect(observations(d)).toEqual([{ code: 'C2', text: 'The cable to the shed is not buried', where: '', item: '' }])
  })
})

describe('a schedule on the screen', () => {
  const drawn = (more: { copy?: boolean; locked?: boolean }) => renderToStaticMarkup(createElement(Checklist, { form: FORM.eic, sec: list(), data: {}, set: () => {}, hasObs: false, locked: false, ...more }))
  it('says how much of it is still to be recorded, and fills in the rest with one press', () => {
    expect(drawn({})).toContain('4 of 4 still to record')
    expect(drawn({})).toContain('Rest N/A')
    expect(drawn({ locked: true })).not.toContain('still to record')
  })
  it('does neither on a copy, whose original was left as it is', () => {
    const html = drawn({ copy: true })
    for (const x of ['still to record', 'items recorded', 'Rest N/A', 'the rest']) expect(html).not.toContain(x)
    // what was read wrong can still be put right, item by item
    expect(html).toContain('Mains supply labelled')
    expect(html.match(/<button/g)!.length).toBeGreaterThan(4)
  })
})
