import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { CertTemplate } from '../model/types'
import { newCertificate } from './autofill'
import { FORM, inCut, layoutOf, pickOn, PICKS } from './forms'
import { LAID } from './names'
import { chkKey, askKey, remKey, rows, sayKey, tblKey, type FormDef, type Row, type SectionDef } from './schema'
import { SECOND } from './second'
import { ALL_PARTS, listsAny, newTemplate, partsOf, putTemplate, saysTemplate, templateData, templateSection, templatesFor, upToDate } from './templates'

/** One with a part that comes and goes, a list of what applies, lines that are always the same, and headings over several columns. */
const MADE: FormDef = {
  id: 'made', title: 'Made up', short: 'Made up', prefix: 'M', standard: '', category: 'Safety and site records', description: '',
  sections: [
    { kind: 'fields', id: 'what', title: 'What', fields: [{ id: 'battery', label: 'Battery', type: 'choice', options: ['Yes', 'No'] }, { id: 'kindOf', label: 'Kind of building', type: 'text' }] },
    { kind: 'fields', id: 'cells', title: 'Cells', when: 'kindOf=Shop', fields: [{ id: 'cellsMake', label: 'Make', type: 'text' }] },
    { kind: 'checklist', id: 'took', title: 'Taken into account', pick: true, outcomes: ['✓'], items: [{ no: '1', text: 'Children' }, { no: '2', text: 'Sleeping', asks: 'How many' }, { no: '3', text: 'Other', typed: 'What else' }] },
    { kind: 'checklist', id: 'insp', title: 'Checks', outcomes: ['✓', '✗', 'N/A'], items: [{ no: '1', text: 'Labels' }, { no: '2', text: 'Heads', asks: 'How many were tested' }] },
    { kind: 'table', id: 'finals', title: 'Final circuits', fixed: true, starts: [{ what: 'Lights' }, { what: 'Other', result: 'N/A' }], columns: [{ id: 'what', label: 'Circuit' }, { id: 'result', label: 'Condition', type: 'select', options: ['Good', 'Poor'] }, { id: 'cable', label: 'Cable' }] },
    { kind: 'table', id: 'heads', title: 'Heads', numbered: 'n', groups: [['The head', 3], ['On the day', 2], ['', 1]], columns: [{ id: 'n', label: 'No.' }, { id: 'where', label: 'Where' }, { id: 'serial', label: 'Serial' }, { id: 'tested', label: 'Tested', type: 'tick' }, { id: 'result', label: 'Result' }, { id: 'notes', label: 'Remarks' }] },
  ],
}
const table = (id: string) => MADE.sections.find((s): s is Extract<SectionDef, { kind: 'table' }> => s.id === id && s.kind === 'table')!
const t = (data: Record<string, unknown>): CertTemplate => newTemplate('made', 'T', data)

describe('what goes in a template', () => {
  it('is what applies to the place, with the boxes beside it, and never what was read or remarked', () => {
    const d = {
      [chkKey('took', '2')]: '✓', [askKey('took', '2')]: 'Twelve', [chkKey('took', '3')]: '✓', [sayKey('took', '3')]: 'A kiln', [remKey('took', '2')]: 'Seen on the day',
      [chkKey('insp', '1')]: '✗', [remKey('insp', '1')]: 'None on the panel', [chkKey('insp', '2')]: '✓', [askKey('insp', '2')]: '14',
    }
    // it goes with the wording, and not with the outcomes of an inspection
    expect(partsOf(MADE, { [chkKey('took', '2')]: '✓' })).toMatchObject({ words: true, outcomes: false })
    expect(templateData(MADE, d, { ...ALL_PARTS, outcomes: false })).toEqual({ [chkKey('took', '2')]: '✓', [askKey('took', '2')]: 'Twelve', [chkKey('took', '3')]: '✓', [sayKey('took', '3')]: 'A kiln' })
    const all = templateData(MADE, d, ALL_PARTS)
    expect(all[chkKey('insp', '1')]).toBe('✗')
    expect(Object.keys(all).filter((k) => k.startsWith('rem:') || k === askKey('insp', '2'))).toEqual([])
  })

  it('is only what is in the parts that are on the certificate', () => {
    const d = { kindOf: 'House', cellsMake: 'Acme' }
    expect(templateData(MADE, d, ALL_PARTS)).toEqual({ kindOf: 'House' })
    expect(templateData(MADE, { ...d, kindOf: 'Shop' }, ALL_PARTS)).toEqual({ kindOf: 'Shop', cellsMake: 'Acme' })
  })

  it('is what a list has in it without its results, and nothing where only results were put in', () => {
    const heads = [{ where: 'Hall', serial: '9', tested: '✓', result: 'Pass', notes: 'Dusty' }]
    expect(templateData(MADE, { [tblKey('heads')]: heads }, ALL_PARTS)).toEqual({ [tblKey('heads')]: [{ n: '', where: 'Hall', serial: '', tested: '', result: '', notes: '' }] })
    expect(templateData(MADE, { [tblKey('heads')]: [{ where: '', result: 'Pass' }] }, ALL_PARTS)).toEqual({})
    // the words a form begins with are not anything that was put in it
    const finals = [{ what: 'Lights', result: 'Poor', cable: '' }, { what: 'Other', result: 'N/A', cable: '' }]
    expect(templateData(MADE, { [tblKey('finals')]: finals }, ALL_PARTS)).toEqual({})
    expect(listsAny(MADE, { [tblKey('finals')]: [{ what: 'Lights' }, { what: 'Other', result: 'N/A' }] })).toBe(false)
    expect(listsAny(MADE, { [tblKey('finals')]: finals })).toBe(true)
  })

  it('has the headings over its columns over the ones that are left', () => {
    expect(templateSection(table('heads'))).toMatchObject({ columns: [{ id: 'n' }, { id: 'where' }, { id: 'notes' }], groups: [['The head', 2], ['', 1]] })
  })
})

describe('what a template puts on a certificate', () => {
  it('fills in the lines of a list that always has the same ones, and adds none', () => {
    const tpl = t({ [tblKey('finals')]: [{ what: 'Lights', cable: '1.5' }, { what: 'Outside lights', cable: '2.5' }] })
    const d: Record<string, unknown> = {}
    putTemplate(MADE, d, tpl)
    expect(rows(d, 'finals')).toEqual([{ what: 'Lights', cable: '1.5' }, { what: 'Outside lights', result: 'N/A', cable: '2.5' }])
    const had: Record<string, unknown> = { [tblKey('finals')]: [{ what: 'Lights', result: 'Good', cable: '1.0' }, { what: 'Other', result: 'N/A', cable: '' }] }
    putTemplate(MADE, had, tpl, { parts: ALL_PARTS })
    expect(rows(had, 'finals')).toEqual([{ what: 'Lights', result: 'Good', cable: '1.0' }, { what: 'Outside lights', result: 'N/A', cable: '2.5' }])
    putTemplate(MADE, had, tpl, { parts: ALL_PARTS, over: true })
    expect(rows(had, 'finals')[0]).toMatchObject({ result: 'Good', cable: '1.5' })
  })

  it('leaves a list of what applies alone once somebody has gone through it', () => {
    const tpl = t({ [chkKey('took', '2')]: '✓', [askKey('took', '2')]: 'Twelve' })
    const d: Record<string, unknown> = {}
    putTemplate(MADE, d, tpl)
    expect(d).toEqual({ [chkKey('took', '2')]: '✓', [askKey('took', '2')]: 'Twelve' })
    const had: Record<string, unknown> = { [chkKey('took', '1')]: '✓' }
    putTemplate(MADE, had, tpl)
    expect(had).toEqual({ [chkKey('took', '1')]: '✓' })
    putTemplate(MADE, had, tpl, { over: true })
    expect(had).toEqual({ [chkKey('took', '1')]: '✓', [chkKey('took', '2')]: '✓', [askKey('took', '2')]: 'Twelve' })
  })

  it('puts nothing in a part that is not on it', () => {
    const tpl = t({ kindOf: 'Shop', cellsMake: 'Acme' })
    const house: Record<string, unknown> = { kindOf: 'House' }
    putTemplate(MADE, house, tpl)
    expect(house).toEqual({ kindOf: 'House' })
    const bare: Record<string, unknown> = {}
    putTemplate(MADE, bare, tpl)
    expect(bare).toEqual({ kindOf: 'Shop', cellsMake: 'Acme' })
  })
})

describe('a template and the layouts of its form', () => {
  const old = Object.keys(SECOND).filter((id) => layoutOf({ formId: id, status: 'draft', data: Object.fromEntries(SECOND[id]!.sections.flatMap((s) => (s.kind === 'checklist' ? s.items.map((i) => [chkKey(s.id, i.no), '✓']) : []))) }) === 2)

  it('is on the form of today, with its ticks by the items of the same words, and itself unchanged', () => {
    expect(old.length).toBeGreaterThan(0)
    for (const id of old) {
      const list = SECOND[id]!.sections.find((s): s is Extract<SectionDef, { kind: 'checklist' }> => s.kind === 'checklist' && !FORM[id].sections.some((x) => x.id === s.id))!
      const was = newTemplate(id, 'Old', Object.fromEntries(list.items.filter((i) => !i.head).map((i) => [chkKey(list.id, i.no), '✓'])))
      const as = JSON.stringify(was)
      const now = upToDate(was)
      expect(JSON.stringify(was), id).toBe(as)
      expect(Object.keys(now.data).some((k) => k.startsWith(`chk:${list.id}:`)), id).toBe(false)
      const ticks = Object.keys(now.data).filter((k) => k.startsWith('chk:')).length
      const c = newCertificate(id, newProject('x'), defaultSettings(), { template: was })
      expect(layoutOf(c), id).toBe(LAID)
      if (ticks) expect(saysTemplate(FORM[id], was.data), id).toContain('inspection outcome')
    }
  })

  it('is for one cut of it, is offered before those for another, and starts a certificate of that cut', () => {
    const cuts = PICKS.filter((f) => f.variant)
    expect(cuts.length).toBeGreaterThan(0)
    for (const f of cuts) {
      const data = templateData(f, { variant: f.variant, clientName: 'Pat Lowe', extent: 'All of it' }, ALL_PARTS)
      const made = newTemplate(`${f.id}:${f.variant}`, 'Cut', data)
      expect(pickOn(made)).toBe(`${f.id}:${f.variant}`)
      const plain = newTemplate(f.id, 'Plain')
      expect(templatesFor([plain, made, newTemplate('pat', 'Other')], `${f.id}:${f.variant}`).map((x) => x.name)).toEqual(['Cut', 'Plain'])
      expect(templatesFor([made, plain], f.id).map((x) => x.name)).toEqual(['Plain', 'Cut'])
      expect(upToDate(made).data.variant).toBe(f.variant)
      expect(inCut(made.formId, made.data.variant)).toBe(f)
    }
  })

  it('has no part for a template that nothing could go in, and every part it has can be put on a certificate', () => {
    for (const f of PICKS)
      for (const s of f.sections) {
        const part = templateSection(s)
        if (part?.kind !== 'table') continue
        const whole = part.columns.length
        expect(part.groups?.reduce((n, [, over]) => n + over, 0) ?? 0, `${f.id}.${s.id}`).toBeLessThanOrEqual(whole)
        const row: Row = Object.fromEntries(part.columns.map((c) => [c.id, 'x']))
        const d: Record<string, unknown> = {}
        const at = f.sections.filter((x) => x !== s || !x.when).length === f.sections.length
        putTemplate(f, d, newTemplate(f.id, 'T', { [tblKey(s.id)]: [row] }))
        if (at) expect(rows(d, s.id)[0], `${f.id}.${s.id}`).toMatchObject(row)
      }
  })
})
