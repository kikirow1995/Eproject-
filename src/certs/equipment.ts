// The equipment a certificate is about. What the job knows of it goes on the form: which charge point or which fire alarm
// panel it is, where there are several, and who made it. Once the certificate is issued, what it says goes on the records of
// that equipment: the test, when the next is due, and what was read off the plate. Kept apart from the forms.

import { addTest, correctTest } from '../model/assets'
import { pointKind } from '../model/catalog'
import type { Asset, Certificate, Circuit, ID, PatRecord, Placed, Point, Project } from '../model/types'
import { irText, measured } from './gives'
import { blank, reading, rows, str, type Row } from './schema'

// ───────── Which one ─────────

interface Sort {
  /** What one is called. */
  word: string
  kinds: readonly string[]
  category: Asset['category']
  points: readonly string[]
}
const PANEL: Sort = { word: 'panel', kinds: ['fire-panel'], category: 'fire', points: ['fire-panel'] }
/** The forms that are for one piece of equipment. */
const ONE: Record<string, Sort> = {
  ev: { word: 'charge point', kinds: ['ev-point', 'ev-post'], category: 'ev', points: ['ev', 'ev-post'] },
  'fire-install': PANEL,
  'fire-commission': PANEL,
  'fire-service': PANEL,
}

export const equipmentWord = (formId: string): string => ONE[formId]?.word ?? 'equipment'

export interface Equipment {
  /** Of what is drawn: or of its record, where it is only on the register. */
  id: ID
  asset?: Asset
  at: Placed & { circuitId?: ID }
  name: string
}

/** What there is on the job that a form like this could be for, whether it is on the register or only drawn. */
export function equipmentFor(p: Project, formId: string): Equipment[] {
  const s = ONE[formId]
  if (!s) return []
  const sure = p.assets.filter((a) => s.kinds.includes(a.kind ?? ''))
  // one from before the kinds were listed is known by its category. An alarm is not the panel it is heard at
  const listed = sure.length ? sure : p.assets.filter((a) => a.category === s.category && a.kind !== 'alarm')
  const has = new Set(listed.map((a) => a.pointId))
  return [
    ...listed.map((a) => ({ id: a.pointId ?? a.id, asset: a, at: a, name: [a.tag, a.name].filter(Boolean).join(' ') })),
    ...p.points.filter((x) => s.points.includes(x.kind) && !has.has(x.id)).map((x) => ({ id: x.id, at: x, name: x.label || pointKind(x.kind).label })),
  ]
}

/** The one it is for: as was said, by itself or by the circuit it is on, and otherwise the first. */
export function equipmentAt(p: Project, formId: string, of?: ID): Equipment | undefined {
  const all = equipmentFor(p, formId)
  return of ? (all.find((e) => e.id === of || e.asset?.id === of) ?? all.find((e) => e.at.circuitId === of)) : all[0]
}

/** The circuit of what a certificate is about: itself, where it was a circuit that was picked. */
export const circuitAt = (p: Project, formId: string, of?: ID): Circuit | undefined => (of ? p.circuits.find((c) => c.id === (equipmentAt(p, formId, of)?.at.circuitId ?? of)) : undefined)

/** Whether a form is about one thing on the job: a piece of equipment, a circuit made safe or a danger found. The others list what there is. */
export const isAboutOne = (formId: string): boolean => !!ONE[formId] || formId === 'isolation' || formId === 'danger'

/** The certificate there is already about the same thing, to go on with: one that is still being filled in, or a notice of a danger, which is told of once. */
export function aboutThis(p: Project, formId: string, of?: ID): Certificate | undefined {
  const same = isAboutOne(formId) && of && [of, equipmentAt(p, formId, of)?.id]
  return p.certificates.find((c) => c.formId === formId && !c.file && !c.replacedBy && (c.status !== 'issued' || formId === 'danger') && (!same || same.includes(str(c.data.of))))
}

/** What is worth filling in about something on the register, by what it is: nothing where there is no form for it. */
export function formForAsset(a: Pick<Asset, 'kind' | 'category'>): string | undefined {
  if (a.kind === 'alarm') return 'fire-domestic'
  return ({ appliance: 'pat', ev: 'ev', fire: 'fire-service', emergency: 'el-periodic', renewables: 'pv' } as Partial<Record<Asset['category'], string>>)[a.category]
}

/** The inverters and batteries of a solar system, as its certificate names them: who made them, which model, how many. */
export function solarSays(p: Project): { pvInverter: string; pvStorage: string } {
  const kindOf = new Map(p.points.map((x) => [x.id, x.kind]))
  const stores = (a: Asset) => kindOf.get(a.pointId ?? '') === 'battery' || /batter|storage/i.test(a.name)
  const words = (list: readonly Asset[]) => {
    const n = new Map<string, number>()
    for (const a of list) {
      const w = [a.make, a.model].filter(Boolean).join(' ')
      if (w) n.set(w, (n.get(w) ?? 0) + 1)
    }
    return [...n].map(([w, i]) => (i > 1 ? `${i} × ${w}` : w)).join(', ')
  }
  const all = p.assets.filter((a) => a.category === 'renewables')
  return { pvInverter: words(all.filter((a) => !stores(a))), pvStorage: words(all.filter(stores)) }
}

/** How many detectors, call points and sounders are drawn, as a fire alarm certificate asks for them. */
export function fireDevices(p: Project): string {
  const n = (...kinds: Point['kind'][]) => p.points.filter((x) => kinds.includes(x.kind)).length
  const [heads, points, sounders] = [n('smoke', 'heat', 'co'), n('call-point'), n('sounder')]
  return heads + points ? `${heads} / ${points} / ${sounders}` : ''
}

// ───────── Onto its record ─────────

/** A test on an appliance's record, in the boxes of the certificate. */
export const testCells = (r: PatRecord): Row => ({
  cls: r.cls,
  date: r.date,
  visual: r.visual ? '✓' : '✗',
  earth: measured('ohm', r.earthOhm),
  ir: irText(r.irMOhm),
  fuse: r.fuse ?? '',
  result: r.result === 'pass' ? 'Pass' : 'Fail',
  notes: r.note,
})

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const signedOn = (d: Certificate['data']): string | undefined =>
  Object.entries(d)
    .flatMap(([k, v]) => (k.startsWith('sig:') && k.endsWith(':date') && isDate(v) ? [v] : []))
    .sort()
    .at(-1)

/** One line of a register of appliances, onto the record of the appliance it is for. `next`: the next visit, where the certificate says. */
function testOn(a: Asset, r: Row, by: string, next: string | undefined) {
  const last = a.pat[0]
  const [earth, ir] = [reading(r.earth), reading(r.ir)]
  const rec: PatRecord = {
    date: r.date,
    cls: (['I', 'II', 'III'] as const).find((x) => x === r.cls) ?? last?.cls ?? 'I',
    visual: r.visual !== '✗',
    ...(earth === undefined ? {} : { earthOhm: earth }),
    ...(ir === undefined ? {} : { irMOhm: ir }),
    ...(blank(r.fuse) ? {} : { fuse: r.fuse.trim() }),
    result: r.result === 'Fail' ? 'fail' : 'pass',
    by,
    note: r.notes ?? '',
  }
  const cells = testCells(rec)
  const alike = (x: PatRecord) => Object.entries(testCells(x)).every(([k, v]) => v.trim() === (cells[k] ?? '').trim())
  // most often it came from there in the first place, with a date of its own for the next
  const known = a.pat.some(alike)
  if (!known) {
    // the time to the next one, as it was from the last: a year where nothing says, and no date is still to come
    const months = next ? 0 : (last?.months ?? (a.nextDue > rec.date ? 0 : 12))
    const there = a.pat.findIndex((x) => x.date === rec.date)
    if (there < 0) addTest(a, rec, months)
    else correctTest(a, there, rec, months)
  }
  if (next && rec.result === 'pass' && a.pat[0]?.date === rec.date && !(known && a.nextDue > rec.date)) a.nextDue = next
}

/** A visit to it, or the day it was put in. */
function seenOn(a: Asset | undefined, o: { on?: string; next?: string; ok?: boolean; fitted?: string }) {
  if (!a) return
  if (o.fitted && !a.installed) a.installed = o.fitted
  if (!o.on || o.on < a.lastService) return
  a.lastService = o.on
  if (o.next) a.nextDue = o.next
  if (o.ok === false) a.condition = 'defective'
  else if (o.ok && a.condition === 'defective') a.condition = 'good'
}

/** Put what a certificate says on the records of the equipment it is about. Gives back which of them it changed. */
export function toRegister(d: Project, c: Certificate): ID[] {
  const x = c.data
  const before = new Map(d.assets.map((a) => [a.id, JSON.stringify(a)]))
  const next = isDate(x.nextVisit) ? x.nextVisit : undefined
  const visit = isDate(x.visitDate) ? x.visitDate : c.issued
  const signed = signedOn(x) ?? c.issued
  const works = x.systemOperational === 'Yes' ? true : x.systemOperational === 'No' ? false : undefined
  const recordOf = (rid: string | undefined) => (rid ? d.assets.find((a) => a.id === rid || a.pointId === rid) : undefined)

  if (c.formId === 'pat')
    for (const r of rows(x, 'items')) {
      const a = recordOf(r.rid) ?? (blank(r.tag) ? undefined : d.assets.find((k) => k.tag === r.tag.trim()))
      if (a && isDate(r.date) && (r.result === 'Pass' || r.result === 'Fail')) testOn(a, r, str(x['sig:engineer:name']).trim(), next)
    }
  if (c.formId === 'fire-domestic') for (const r of rows(x, 'alarms')) seenOn(recordOf(r.rid), { fitted: signed, on: r.tested === '✓' ? signed : undefined })
  if (c.formId === 'el-completion') for (const r of rows(x, 'luminaires')) seenOn(recordOf(r.rid), { fitted: signed, on: r.func ? signed : undefined })
  if (c.formId === 'el-periodic')
    for (const r of rows(x, 'luminaires')) {
      const marks = [r.func, r.duration].filter((v) => v === '✓' || v === '✗')
      if (marks.length) seenOn(recordOf(r.rid), { on: visit, next, ok: !marks.includes('✗') })
    }
  // with several there, and nothing to say which, it is not guessed at
  const one = x.of || equipmentFor(d, c.formId).length === 1 ? equipmentAt(d, c.formId, str(x.of) || undefined)?.asset : undefined
  if (c.formId === 'fire-service') seenOn(one, { on: visit, next, ok: works })
  if (c.formId === 'fire-install' || c.formId === 'fire-commission' || c.formId === 'ev') seenOn(one, { fitted: signed, on: c.formId === 'fire-install' ? undefined : signed })
  if (one && c.formId === 'ev') for (const [k, box] of [['make', 'evMake'], ['model', 'evModel'], ['serial', 'evSerial']] as const) if (!one[k].trim() && !blank(x[box])) one[k] = str(x[box]).trim()
  // a board on the register was seen to when the installation was
  if (c.formId === 'eicr') {
    const on = [x.inspDateTo, x.inspDateFrom].find(isDate) ?? c.issued
    const seen = new Set((Array.isArray(x.boards) ? (x.boards as { id: ID }[]) : []).map((b) => b.id))
    for (const a of d.assets) if (a.boardId && seen.has(a.boardId)) seenOn(a, { on, next: isDate(x.nextInspectionDate) ? x.nextInspectionDate : undefined })
  }
  return d.assets.filter((a) => before.get(a.id) !== JSON.stringify(a)).map((a) => a.id)
}
