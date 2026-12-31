import { describe, expect, it } from 'vitest'
import type { Certificate, Project, Settings } from '../model/types'
import { buildDemo } from '../model/demo'
import { newCertificate } from './autofill'
import { checkCertificate } from './check'
import { itemsAcross } from './cuts'
import { formOf, pickOf, pickOn, PICKS } from './forms'
import { changeForm, copyCert } from './life'
import { chkKey, CODED, CODED_FULL, observations, sayKey, type FormDef, type ObsRow, type SectionDef } from './schema'
import { newTemplate, putTemplate } from './templates'

const S: Settings = {
  company: { name: 'A Company', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '' },
  engineers: [],
  instruments: { mft: '', continuity: '', insulation: '', loop: '', rcd: '', electrode: '' },
  theme: 'dark',
  certSeq: 1,
  welcomed: false,
}
const pick = (id: string): FormDef => pickOf(id)!
const listOf = (f: FormDef) => f.sections.find((s): s is Extract<SectionDef, { kind: 'checklist' }> => s.kind === 'checklist' && s.outcomes.includes('C1'))!
const items = (f: FormDef) => listOf(f).items.filter((x) => !x.head)
const words = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const [EICR, RENTED, FULL] = ['eicr', 'eicr:rented', 'eicr:full'].map(pick)

const job = (): Project => ({ ...buildDemo(), certificates: [] })
/** A certificate with every item of its list answered, turned into another cut. */
function turned(from: string, to: string, more: Record<string, unknown> = {}): { c: Certificate; p: Project } {
  const p = job()
  const c = newCertificate(from, p, S)
  const list = listOf(pick(from))
  for (const x of items(pick(from))) c.data[chkKey(list.id, x.no)] = x.no === '4.4' ? 'C2' : '✓'
  Object.assign(c.data, more)
  p.certificates = [c]
  changeForm(p, c.id, newCertificate(to, p, S), formOf(c)!, pick(to))
  return { c: p.certificates[0], p }
}
const outcomes = (c: Certificate) => Object.fromEntries(Object.entries(c.data).filter(([k, v]) => k.startsWith('chk:') && v))

describe('an inspection that goes from one condition report to the other', () => {
  it('has what each item came to, where the same item is on both', () => {
    for (const [from, to] of [['eicr', 'eicr:full'], ['eicr:rented', 'eicr:full'], ['eicr:full', 'eicr'], ['eicr:full', 'eicr:rented']]) {
      const { c } = turned(from, to)
      const [was, now] = [new Map(items(pick(from)).map((x) => [x.no, words(x.text)])), new Map(items(pick(to)).map((x) => [x.no, words(x.text)]))]
      const both = [...was].filter(([no, says]) => now.get(no) === says).map(([no]) => no)
      expect(both.length, `${from} to ${to}`).toBeGreaterThan(40)
      expect(outcomes(c), `${from} to ${to}`).toEqual(Object.fromEntries(both.map((no) => [chkKey(listOf(pick(to)).id, no), no === '4.4' ? 'C2' : '✓'])))
      expect(pickOn(c)).toBe(to)
    }
  })
  it('keeps the whole of it where the two have the one list', () => {
    for (const [from, to] of [['eicr', 'eicr:rented'], ['eicr:rented', 'eicr']]) expect(Object.keys(outcomes(turned(from, to).c)).length, to).toBe(items(EICR).length)
  })
  it('says nothing of an item by its number alone, or by its words alone', () => {
    const [short, long] = [new Map(items(EICR).map((x) => [x.no, x.text])), new Map(items(FULL).map((x) => [x.no, x.text]))]
    // the circuits are marked up on the one, and the diagrams are there on the other
    expect(words(short.get('4.9')!)).not.toBe(words(long.get('4.9')!))
    expect(outcomes(turned('eicr', 'eicr:full').c)[chkKey(CODED_FULL, '4.9')]).toBeUndefined()
    // how a board is fixed, and how what is on a wall is
    expect(words(long.get('4.2')!)).toBe(words(long.get('9.5')!))
    expect(outcomes(turned('eicr', 'eicr:full').c)[chkKey(CODED_FULL, '9.5')]).toBeUndefined()
    const onto: Record<string, unknown> = {}
    itemsAcross({ [chkKey(CODED_FULL, '9.5')]: 'C2' }, FULL, EICR, onto)
    expect(onto).toEqual({})
  })
  it('takes the items that were added, with what was written in them', () => {
    const { c } = turned('eicr', 'eicr:full', { [`extra:${CODED}`]: [{ no: 'X1', text: 'Outside lights' }], [chkKey(CODED, 'X1')]: 'C3', [sayKey(CODED, 'X1')]: 'By the gate' })
    expect([c.data[`extra:${CODED_FULL}`], c.data[chkKey(CODED_FULL, 'X1')], c.data[sayKey(CODED_FULL, 'X1')]]).toEqual([[{ no: 'X1', text: 'Outside lights' }], 'C3', 'By the gate'])
    expect(Object.keys(c.data).filter((k) => k.includes(`:${CODED}:`) || k === `extra:${CODED}`)).toEqual([])
  })
  it('keeps every observation, and asks which item again where that number is another item or is none', () => {
    const obs: ObsRow[] = [
      { code: 'C2', text: 'Cover broken', where: 'Hall', item: '4.4' },
      { code: 'C3', text: 'Two circuits marked wrong', where: 'Hall', item: '4.9' },
      { code: 'FI', text: 'A generator that nobody knows of', where: 'Yard', item: '2.1' },
      { code: 'C3', text: 'Not against anything', where: '', item: '' },
      { code: 'C3', text: 'Loose', where: 'Gate', item: 'X1' },
    ]
    const { c, p } = turned('eicr', 'eicr:full', { obs, [`extra:${CODED}`]: [{ no: 'X1', text: 'Outside lights' }], [chkKey(CODED, 'X1')]: 'C3' })
    expect(observations(c.data).map((o) => [o.text, o.code, o.item])).toEqual([['Cover broken', 'C2', '4.4'], ['Two circuits marked wrong', 'C3', ''], ['A generator that nobody knows of', 'FI', ''], ['Not against anything', 'C3', ''], ['Loose', 'C3', 'X1']])
    // nothing says that an item was found to be what it was not
    expect(checkCertificate(FULL, c, p).filter((x) => x.code === 'obs-code' || x.code === 'code-no-obs')).toEqual([])
    expect(checkCertificate(FULL, c, p).filter((x) => x.code === 'obs-loose')).toHaveLength(1)
    const same = turned('eicr', 'eicr:rented', { obs })
    expect(observations(same.c.data).map((o) => o.item)).toEqual(['4.4', '4.9', '2.1', '', 'X1'])
  })
  it('has no number of a list that the other form has not', () => {
    const obs: ObsRow[] = [{ code: 'C2', text: 'Cover broken', where: 'Hall', item: '4.4' }]
    const at = (to: string) => {
      const p = job()
      const c = newCertificate('eicr', p, S)
      c.data.obs = obs
      p.certificates = [c]
      changeForm(p, c.id, newCertificate(to, p, S), formOf(c)!, pick(to))
      return observations(p.certificates[0].data).map((o) => [o.text, o.item])
    }
    expect(at('visual')).toEqual([['Cover broken', '']])
    // a sheet of them goes with a condition report on paper, and that has the item
    expect(at('sheet-observations')).toEqual([['Cover broken', '4.4']])
  })
  it('is there as well when a new one starts from an earlier one in the other cut, if what was found is wanted', () => {
    const p = job()
    const c = newCertificate('eicr', p, S)
    Object.assign(c.data, { [chkKey(CODED, '4.4')]: 'C2', [chkKey(CODED, '4.9')]: 'C3', obs: [{ code: 'C2', text: 'Cover broken', where: 'Hall', item: '4.4' }, { code: 'C3', text: 'Marked wrong', where: 'Hall', item: '4.9' }] })
    const all = { details: true, schedule: true, results: true, obs: true }
    const next = copyCert({ ...c, status: 'issued', issued: '2026-01-05' }, FULL, all, p, S, undefined, EICR)
    expect(outcomes(next)).toEqual({ [chkKey(CODED_FULL, '4.4')]: 'C2' })
    expect(observations(next.data).map((o) => o.item)).toEqual(['4.4', ''])
    expect(outcomes(copyCert({ ...c, status: 'issued', issued: '2026-01-05' }, FULL, { ...all, obs: false }, p, S, undefined, EICR))).toEqual({})
    // the one it was copied from is as it was
    expect(observations(c.data).map((o) => o.item)).toEqual(['4.4', '4.9'])
  })
  it('is there from a template for the other cut', () => {
    const t = newTemplate('eicr:rented', 'Lettings', { extent: 'All of the flat', [chkKey(CODED, '4.4')]: '✓', [chkKey(CODED, '4.9')]: '✓', obs: [{ code: 'C3', text: 'No label', where: '', item: '4.9' }] })
    const on = (to: string) => {
      const d: Record<string, unknown> = {}
      putTemplate(pick(to), d, t)
      return [d.extent, Object.keys(d).filter((k) => k.startsWith('chk:')), observations(d).map((o) => o.item)]
    }
    expect(on('eicr:full')).toEqual(['All of the flat', [chkKey(CODED_FULL, '4.4')], ['']])
    for (const same of ['eicr', 'eicr:rented']) expect(on(same), same).toEqual(['All of the flat', [chkKey(CODED, '4.4'), chkKey(CODED, '4.9')], ['4.9']])
    // the template is as it was
    expect([observations(t.data)[0].item, t.data[chkKey(CODED_FULL, '4.4')]]).toEqual(['4.9', undefined])
  })
  it('does nothing to a form that is only in the one cut', () => {
    for (const f of PICKS.filter((x) => x.id !== 'eicr')) {
      const onto: Record<string, unknown> = {}
      itemsAcross({ [chkKey(CODED, '4.4')]: 'C2', 'chk:checks:1': '✓' }, f, f, onto)
      expect(onto, f.id).toEqual({})
    }
    expect(RENTED.sections.some((s) => s.id === CODED)).toBe(true)
  })
})
