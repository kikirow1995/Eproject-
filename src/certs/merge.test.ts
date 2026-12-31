import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Project } from '../model/types'
import { saveDay } from '../model/worklog'
import { newCertificate } from './autofill'
import { FORM } from './forms'
import { catchUp, planPull } from './merge'
import { rows } from './schema'

const S = defaultSettings()
const used = (p: Project, ...what: string[]) => {
  saveDay(p, { date: '2026-06-02', engineer: 'Sam Carter', hours: 8, people: 1, notes: 'Second fix', holdUps: '', stages: {} })
  p.extras = what.map((text, i) => ({ id: String(i), text, qty: 2, at: 'used', day: '2026-06-02' }))
}
const materials = (c: { data: Record<string, unknown> }) => rows(c.data, 'materials').map((r) => [r.item, r.qty])

describe('the lines of a table that the job adds to', () => {
  it('leave one that was typed by hand as it is, and go under it', () => {
    const p = newProject('8 Orchard Road')
    const c = newCertificate('handover', p, S)
    p.certificates.unshift(c)
    c.data['tbl:materials'] = [{ item: 'Cable clips', qty: '1', notes: 'Box of 100' }]
    used(p, 'Twin socket')
    const plan = planPull(FORM.handover, c, p, S)
    expect(plan.diffs).toEqual([])
    expect(plan.tables.map((t) => [t.key, t.rows.length, t.more])).toEqual([['tbl:materials', 1, true]])
    catchUp(plan, c, FORM.handover, p, S)
    expect(materials(c)).toEqual([
      ['Cable clips', '1'],
      ['Twin socket', '2'],
    ])
  })

  it('take one that says the same as the one they stand for', () => {
    const p = newProject('8 Orchard Road')
    const c = newCertificate('handover', p, S)
    p.certificates.unshift(c)
    c.data['tbl:materials'] = [{ item: 'Twin socket', qty: '', notes: '' }]
    used(p, 'Twin socket')
    catchUp(planPull(FORM.handover, c, p, S), c, FORM.handover, p, S)
    expect(materials(c)).toEqual([['Twin socket', '2']])
  })

  it('use the lines that are there with nothing in them before they add any', () => {
    const p = newProject('8 Orchard Road')
    const c = newCertificate('handover', p, S)
    p.certificates.unshift(c)
    c.data['tbl:materials'] = [
      { item: '', qty: '', notes: '' },
      { item: 'Cable clips', qty: '1', notes: '' },
      { item: '', qty: '', notes: '' },
    ]
    used(p, 'Twin socket', 'Downlight', 'Blank plate')
    catchUp(planPull(FORM.handover, c, p, S), c, FORM.handover, p, S)
    expect(materials(c)).toEqual([
      ['Twin socket', '2'],
      ['Cable clips', '1'],
      ['Downlight', '2'],
      ['Blank plate', '2'],
    ])
  })
})
