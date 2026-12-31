// The numbers of the lines that a certificate has from what is drawn: no two alike, and none of them changed by what is drawn later.

import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { addAsset } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Placed, Point, Project } from '../model/types'
import { newCertificate } from './autofill'
import { FORM } from './forms'
import { planPull } from './merge'
import { rows } from './schema'

const S = defaultSettings()
const at = (p: Project, x: number): Placed => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y: 1, h: 1, angle: 0 })

describe('a list that is filled in from the drawings', () => {
  it.each([
    ['fire-devices', 'devices', 'no', 'smoke', 'Smoke detector', 'fire', '', 3],
    ['el-completion', 'luminaires', 'ref', 'emergency-light', 'Emergency luminaire', 'emergency', 'EL', 3],
    ['el-periodic', 'luminaires', 'ref', 'emergency-light', 'Emergency luminaire', 'emergency', 'EL', 3],
  ] as const)('gives no number of %s twice when one more is drawn', (id, list, col, kind, name, category, as, next) => {
    const p = buildDemo()
    Object.assign(p, { assets: [], certificates: [], observations: [] })
    p.points = p.points.filter((x) => !/^(smoke|heat|co|call-point|sounder|fire-panel|emergency|exit)/.test(x.kind))
    const draw = (id: string, x: number) => p.points.push({ id, kind, label: '', ...at(p, x) } as Point)
    draw('one', 1)
    // the ones that are only on the register go after what is drawn
    addAsset(p, at(p, 5), name, category, category === 'fire' ? { kind: 'alarm', tag: '' } : { tag: '' })
    const c = newCertificate(id, p, S)
    p.certificates.push(c)
    expect(rows(c.data, list).map((r) => r[col])).toEqual([`${as}1`, `${as}2`])
    draw('two', 3)
    const plan = planPull(FORM[id], c, p, S)
    expect(plan.tables.map((t) => t.rows.map((r) => r[col]))).toEqual([[`${as}${next}`]])
    expect(plan.diffs.filter((d) => d.at.kind === 'line')).toEqual([])
    expect(rows(newCertificate(id, p, S).data, list).map((r) => r[col])).toEqual([1, 2, 3].map((n) => `${as}${n}`))
  })
})
