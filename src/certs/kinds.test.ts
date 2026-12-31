import { describe, expect, it } from 'vitest'
import type { CertLine } from '../model/types'
import { FORMS, pickId, pickName, PICKS } from './forms'
import { CERT_KINDS, certKind, kindOfForm, kindsOn, lineCut, lineTitle, saysAll, sideOf } from './kinds'
import { FORM_NAME, OTHER } from './names'

const line = (formId: string, more: Partial<CertLine> = {}): CertLine => ({ id: formId, formId, no: '', status: 'issued', updated: '2026-12-01', ...more }) as CertLine

describe('the drawers certificates are kept in', () => {
  it('has a drawer for every form there is, and only one', () => {
    const all = CERT_KINDS.flatMap((k) => k.forms)
    expect(new Set(all).size).toBe(all.length)
    expect([...all].sort()).toEqual([...new Set([...FORMS.map((f) => f.id), ...Object.keys(FORM_NAME), OTHER])].sort())
  })

  it('puts the forms for one sort of work together, and keeps the others apart', () => {
    expect(['fire-install', 'fire-commission', 'fire-service', 'fire-domestic'].map(kindOfForm)).toEqual(['fire', 'fire', 'fire', 'fire'])
    expect(new Set(['eicr', 'eic', 'meiwc', 'remedial', 'ev', 'pv', 'pat'].map(kindOfForm)).size).toBe(7)
    // one from a newer copy of the app still has somewhere to go
    expect(certKind(kindOfForm('not-made-yet')).id).toBe('other')
  })

  it('knows when the drawer does not say enough', () => {
    expect([saysAll('eicr'), saysAll('fire-service'), saysAll(OTHER)]).toEqual([true, false, false])
  })

  it('gives each kind on a job once, in the order of the drawers, without the ones replaced', () => {
    expect(kindsOn({ certs: [line('fire-service'), line('eicr'), line('fire-install'), line('pat', { old: true })] })).toEqual(['eicr', 'fire'])
    expect(kindsOn({})).toEqual([])
  })
})

describe('what a certificate goes by in a list', () => {
  it('says nothing twice', () => {
    expect(lineTitle(line('eicr', { no: 'EICR-0013' }))).toEqual({ what: 'EICR-0013', no: '' })
    expect(lineTitle(line('meiwc', { no: 'MW-0003' }))).toEqual({ what: 'Minor Works', no: 'MW-0003' })
    expect(lineTitle(line('eicr'))).toEqual({ what: 'EICR', no: '' })
  })

  it('says which cut of a report it is, in the words the cut goes by when it is chosen', () => {
    const cuts = PICKS.filter((f) => pickId(f) !== f.id).map((f) => [pickName(f), lineCut({ formId: f.id, variant: pickId(f).split(':')[1] })])
    expect(cuts).toEqual([
      // who signs for it is not worth a word in a list
      ['EIC, one signature', ''],
      ['EICR, private rented', 'Private rented'],
      ['EICR, any installation', 'Any installation'],
    ])
    expect([lineCut(line('eicr')), lineCut(line('pat', { variant: 'rented' }))]).toEqual(['', ''])
  })

  it('uses what was said of one from outside', () => {
    expect(lineTitle(line(OTHER, { file: 'Gas safety record', no: '88' }))).toEqual({ what: 'Gas safety record', no: '88' })
  })
})

describe('what a job is', () => {
  it('is a build unless there is nothing to draw', () => {
    expect(sideOf({})).toBe('build')
    expect(sideOf({ only: 'certs' })).toBe('certs')
    expect(sideOf({ only: 'paper' })).toBe('paper')
  })

  it('stops being only a quote once it has a certificate', () => {
    expect(sideOf({ only: 'paper', counts: { certificates: 1 } })).toBe('certs')
  })
})
