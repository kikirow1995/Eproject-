// Every reading that there is at one thing, in words: what was measured at an accessory, along a cable, at a board or on a piece of
// equipment, and on the circuit that it is on. What has not been measured is there as what it should be, for somebody to test against.

import { dayWriter } from '../model/basics'
import { saidOf } from '../model/supply'
import type { About, CircuitTest, PointTest, Project, ReadingKey } from '../model/types'
import { IR_MIN_MOHM, readingText, type ReadingKind } from './bs7671'
import { calcAll } from './calc'
import { AT_POINT, expectations, isExpected, legRows, over, pointBad, testSteps } from './readings'

export interface ReadingAt {
  /** What it goes by in a scene. One of its circuit's starts with "c:". */
  key: string
  label: string
  /** All of it, as it is written beside the thing: "Zs 0.62 Ω". */
  say: string
  bad?: boolean
  /** Not measured: what it should be. */
  should?: boolean
}

const UNIT: Record<ReadingKind, string> = { ohm: 'Ω', ir: 'MΩ', ms: 'ms' }
const day = dayWriter({ day: 'numeric', month: 'short', year: 'numeric' })
const said = (kind: ReadingKind, v: number) => `${readingText(kind, v)} ${UNIT[kind]}`
type Read = Partial<Record<ReadingKey, number>> & Pick<CircuitTest, 'marks' | 'expected'>

/** One reading: as it was measured, as what was written down in its place, or as what it should be. */
function one(key: string, label: string, kind: ReadingKind, t: Read | undefined, k: ReadingKey, o: { bad?: boolean; should?: number } = {}): ReadingAt[] {
  const v = t && !isExpected(t, k) ? t[k] : undefined
  if (v !== undefined) return [{ key, label, say: `${label} ${said(kind, v)}`, ...(o.bad ? { bad: true } : {}) }]
  const mark = t?.marks?.[k]
  if (mark) return [{ key, label, say: `${label} ${mark}` }]
  return o.should !== undefined && Number.isFinite(o.should) ? [{ key, label, say: `${label} should be ${said(kind, o.should)}`, should: true }] : []
}

/** What has been read of a whole circuit. */
function ofCircuit(p: Project, id: string | undefined, called: boolean): ReadingAt[] {
  const r = id ? calcAll(p).get(id) : undefined
  if (!r) return []
  const before = called ? `${r.circuit.name || 'Circuit'}: ` : ''
  return testSteps(r).flatMap((s): ReadingAt[] => {
    if (s.kind === 'tick') {
      const v = r.circuit.test[s.key as 'polarity']
      return v === undefined ? [] : [{ key: `c:${s.key}`, label: s.label, say: `${before}${s.label} ${v ? 'right' : 'wrong'}`, ...(v ? {} : { bad: true }) }]
    }
    return one(`c:${s.key}`, s.label, s.kind, r.circuit.test, s.key as ReadingKey, { bad: s.bad, should: s.expected }).map((x) => ({ ...x, say: before + x.say }))
  })
}

/** The readings of one thing that has been tapped, those that were taken at it first. */
export function readingsAt(p: Project, on: About): ReadingAt[] {
  if (on.t === 'circuit') return ofCircuit(p, on.id, false)
  if (on.t === 'point') {
    const pt = p.points.find((x) => x.id === on.id)
    if (!pt) return []
    const r = pt.circuitId ? calcAll(p).get(pt.circuitId) : undefined
    const e = r && expectations(p, r).get(`p:${pt.id}`)
    const t: PointTest = pt.test
    const round = r?.circuit.kind === 'ring'
    return [
      ...AT_POINT.flatMap(({ key, label }) => (round || (key !== 'ringLN' && key !== 'ringLE') ? one(key, label, 'ohm', t, key, { bad: !!r && pointBad(r, key, t[key], e), should: e?.connected ? e[key] : undefined }) : [])),
      ...(t.polarity === undefined ? [] : [{ key: 'polarity', label: 'Polarity', say: `Polarity ${t.polarity ? 'right' : 'wrong'}`, ...(t.polarity ? {} : { bad: true }) }]),
      ...ofCircuit(p, pt.circuitId, true),
    ]
  }
  if (on.t === 'cable') {
    const c = p.cables.find((x) => x.id === on.id)
    const r = c && calcAll(p).get(c.circuitId)
    const row = r && legRows(p, r).find((x) => x.cable.id === on.id)
    if (!c) return []
    const t = c.test
    const bad = (v: number | undefined, x: number | undefined) => !!r && x !== undefined && over(r, v, x)
    const ohm = (key: 'r1' | 'rn' | 'r2', label: string): ReadingAt[] => one(key, label, 'ohm', t, key, { bad: bad(t?.[key], row?.[key]), should: row?.[key] })
    return [
      ...(c.measured === undefined ? [] : [{ key: 'measured', label: 'R1+R2', say: `R1+R2 of this cable ${said('ohm', c.measured)}`, ...(bad(c.measured, row?.r1r2) ? { bad: true } : {}) }]),
      ...ohm('r1', 'Line, r1'),
      ...ohm('rn', 'Neutral, rn'),
      ...ohm('r2', 'Earth, r2'),
      ...(t?.ir === undefined ? [] : [{ key: 'ir', label: 'Insulation', say: `Insulation ${said('ir', t.ir)}`, ...(t.ir < IR_MIN_MOHM ? { bad: true } : {}) }]),
      ...ofCircuit(p, c.circuitId, true),
    ]
  }
  if (on.t === 'board') {
    const b = p.boards.find((x) => x.id === on.id)
    if (!b) return []
    const s = p.supply
    const first = !p.circuits.some((c) => c.id === b.fedBy)
    const num = (key: string, label: string, v: number | undefined, unit: string): ReadingAt[] => (v === undefined ? [] : [{ key, label, say: `${label} ${v} ${unit}` }])
    return [...(first && saidOf(s, 'ze') ? num('ze', 'Ze', s.ze, 'Ω') : []), ...num('zdb', 'Zdb', b.zdb, 'Ω'), ...num('ipf', 'Ipf', b.ipf ?? (first && saidOf(s, 'pfc') ? s.pfc : undefined), 'kA')]
  }
  if (on.t === 'asset') {
    const a = p.assets.find((x) => x.id === on.id)
    if (a?.pointId) return readingsAt(p, { t: 'point', id: a.pointId })
    if (a?.boardId) return readingsAt(p, { t: 'board', id: a.boardId })
    const x = a?.pat.reduce<(typeof a.pat)[number] | undefined>((last, y) => (last && last.date > y.date ? last : y), undefined)
    if (!a || !x) return []
    const num = (key: string, label: string, v: number | undefined, unit: string): ReadingAt[] => (v === undefined ? [] : [{ key, label, say: `${label} ${v} ${unit}` }])
    return [
      { key: 'pat', label: 'PAT test', say: `PAT ${x.result === 'pass' ? 'passed' : 'failed'}${x.date ? ` ${day(new Date(`${x.date.slice(0, 10)}T12:00`))}` : ''}`, ...(x.result === 'fail' ? { bad: true } : {}) },
      ...num('patEarth', 'Earth', x.earthOhm, 'Ω'),
      ...num('patIr', 'Insulation', x.irMOhm, 'MΩ'),
      ...num('patLeak', 'Leakage', x.leakMa, 'mA'),
      ...(x.fuse && x.fuse !== 'N/A' ? [{ key: 'patFuse', label: 'Fuse', say: `Fuse ${/a$/i.test(x.fuse) ? x.fuse : `${x.fuse} A`}` }] : []),
    ]
  }
  return []
}
