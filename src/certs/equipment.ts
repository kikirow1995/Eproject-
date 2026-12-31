// The equipment a certificate is about. What the job knows of it goes on the form: which charge point or which fire alarm
// panel it is, where there are several, and who made it. Once the certificate is issued, what it says goes on the records of
// that equipment: the test, when the next is due, and what was read off the plate. Kept apart from the forms.

import { addTest, correctTest, readOff } from '../model/assets'
import { pointKind } from '../model/catalog'
import { circuitRef, today } from '../model/ops'
import type { Asset, Certificate, Circuit, ID, PatRecord, Placed, Point, Project } from '../model/types'
import { addMonths, nextOfAll } from './due'
import { irText, locationOf, measured } from './gives'
import { certNo } from './numbering'
import { blank, boards, reading, rows, str, tblKey, type FormDef, type Row } from './schema'

// ───────── Which one ─────────

interface Sort {
  /** What one is called. */
  word: string
  kinds: readonly string[]
  category: Asset['category']
  points: readonly string[]
}
const PANEL: Sort = { word: 'panel', kinds: ['fire-panel'], category: 'fire', points: ['fire-panel'] }
/** A fire extinguisher or a fire blanket. One from before the register had kinds for them goes by what it is called, and so does one out of the library. */
export const isExtinguisher = (a: Partial<Pick<Asset, 'name' | 'kind'>>): boolean => a.kind === 'fire-extinguisher' || a.kind === 'fire-blanket' || /extinguisher|fire blanket/i.test(a.name ?? '')
/** The forms that are for one piece of equipment. */
const ONE: Record<string, Sort> = {
  ev: { word: 'charge point', kinds: ['ev-point', 'ev-post'], category: 'ev', points: ['ev', 'ev-post'] },
  'fire-design': PANEL,
  'fire-install': PANEL,
  'fire-commission': PANEL,
  'fire-accept': PANEL,
  'fire-verify': PANEL,
  'fire-service': PANEL,
  'fire-modify': PANEL,
  'fire-devices': PANEL,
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
  const listed = sure.length ? sure : p.assets.filter((a) => a.category === s.category && a.kind !== 'alarm' && !isExtinguisher(a))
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
export function formForAsset(a: Pick<Asset, 'kind' | 'category'> & Partial<Pick<Asset, 'name'>>): string | undefined {
  if (isExtinguisher(a)) return 'extinguishers'
  if (a.kind === 'alarm') return 'fire-domestic'
  return ({ appliance: 'pat', ev: 'ev', fire: 'fire-service', emergency: 'el-periodic', renewables: 'pv' } as Partial<Record<Asset['category'], string>>)[a.category]
}

/** Something on the job that makes electricity or stores it, or the panels themselves. */
interface Unit {
  /** Nothing, where it is only known from another certificate. */
  id: ID
  is: string
  make: string
  serial: string
  /** How many it stands for: none, where that is not known. */
  n: number
  kw?: number
  circuit?: Circuit
}
/** What there is besides an inverter, as a notice to the network operator calls it, by its name on the register. What only goes with one is none of them. */
const UNIT_NAMED: [string, RegExp][] = [['Battery storage', /batter|storage/i], ['Wind', /\bwind/i], ['Hydro', /\bhydro/i], ['Micro-CHP', /\bchp\b/i], ['Fuel cell', /\bfuel cell/i], ['Panels', /panel|module/i], ['', /isolator|meter|optimi[sz]er|rail/i]]

/** The parts of a solar system, as they are drawn and as they are on the register. */
function solarUnits(p: Project): (Unit & { at: Placed })[] {
  const drawn = p.points.filter((x) => x.kind === 'inverter' || x.kind === 'battery')
  const unit = (x: Placed & { id: ID; circuitId?: ID }, is: string, a: Asset | undefined, kw?: number) => ({ id: x.id, at: x, is, make: [a?.make, a?.model].filter(Boolean).join(' '), serial: a?.serial ?? '', n: 1, kw, circuit: p.circuits.find((c) => c.id === x.circuitId) })
  /** One that nobody has named is a "PV inverter or battery" on the register. */
  const named = (a: Asset) => (/inverter/i.test(a.name) ? 'Solar PV' : (UNIT_NAMED.find(([, re]) => re.test(a.name))?.[0] ?? 'Solar PV'))
  return [
    ...drawn.map((x) => unit(x, x.kind === 'battery' ? 'Battery storage' : 'Solar PV', p.assets.find((a) => a.pointId === x.id), x.kw)),
    ...p.assets.filter((a) => a.category === 'renewables' && !drawn.some((x) => x.id === a.pointId)).map((a) => unit(a, named(a), a)),
  ].filter((u) => u.is)
}
/** Each model once, with how many there are of it. */
function models(units: readonly Unit[]): { id: ID; make: string; n: number }[] {
  const by = new Map<string, { id: ID; make: string; n: number }>()
  for (const u of units) if (u.make) by.set(u.make, { id: by.get(u.make)?.id ?? u.id, make: u.make, n: (by.get(u.make)?.n ?? 0) + u.n })
  return [...by.values()]
}
/** The same in the words of the box for them: "2 × Sunmade S3680, Sunmade S5000". */
const inWords = (units: readonly Unit[]): string =>
  models(units)
    .map((x) => (x.n > 1 ? `${x.n} × ${x.make}` : x.make))
    .join(', ')
const tidy = (n: number): string => String(Math.round(n * 100) / 100)
/** "10 × Brightside B430", or the number after it: how many there are, and of what. An x with no space before the figure is part of a name. */
const countOf = (s: string): Pick<Unit, 'n' | 'make'> => {
  const [, before, make, after] = /^(?:(\d+)\s*[×x]\s+)?(.+?)(?:\s+(?:×\s*|x\s+)(\d+))?$/.exec(s) ?? ['', '', s]
  return { n: Number(before || after || 0), make }
}
/** The box that says what each of them is, on the certificates that have boxes for it. */
const BOX_OF = [['Panels', 'pvModules'], ['Solar PV', 'pvInverter'], ['Battery storage', 'pvStorage']] as const
/** The parts, with what only another certificate says of them: what one that is drawn is and puts out, and those that are not drawn at all. */
function asSaid(units: readonly Unit[], said: (box: string) => string): Unit[] {
  const out = BOX_OF.reduce<Unit[]>((all, [is, box]) => {
    const mine = all.filter((u) => u.is === is)
    const { n, make } = countOf(said(box))
    if (!make || mine.some((u) => u.make)) return all
    return mine.length ? all.map((u) => (u.is === is && mine.length === Math.max(n, 1) ? { ...u, make } : u)) : [...all, { id: '', is, make, serial: '', n }]
  }, [...units])
  // what they put out all together is what the one of them does, where there is only one
  const inverters = out.filter((u) => u.is === 'Solar PV')
  return out.map((u) => (u.is === 'Solar PV' && inverters.length === 1 && u.n < 2 ? { ...u, kw: u.kw ?? reading(said('pvAc')) } : u))
}

/**
 * What the job knows of a solar system, for whichever of its certificates this is: what it is made of, where it is, and
 * what other certificates there are for it. What is not drawn is as another certificate of the same work has it, so that it
 * is typed once for all six. Never a reading, nor that anything was looked at. `self`: the one it is for, where that is
 * there already.
 */
export function solarSays(p: Project, form: FormDef, self?: ID): Record<string, unknown> {
  const units = solarUnits(p)
  const of = (is: string) => units.filter((u) => u.is === is)
  const words = (is: string) => inWords(of(is))
  const [inverters, fed] = [of('Solar PV'), p.circuits.filter((c) => c.kind === 'solar')]
  const nameOf = (c: Circuit) => `${p.boards.length > 1 ? `${p.boards.find((b) => b.id === c.boardId)?.name ?? ''} · ` : ''}${circuitRef(p, c)}. ${c.name}`
  const own = p.certificates.find((c) => c.id === self)
  const here = (id: string) => str(own?.data[id]).trim()
  const day = (c: Certificate) => (c.issued ?? c.created).slice(0, 10)
  const since = addMonths(own ? day(own) : today(), -3)
  /** The others that belong to the same work, the last one first: one from years ago says nothing of what was found today. */
  const others = p.certificates.filter((c) => c.id !== self && !c.replacedBy && day(c) >= since).sort((a, b) => day(b).localeCompare(day(a)))
  /** The number of the last one of a sort. */
  const last = (is: (c: Certificate) => boolean) => {
    const c = others.find((x) => x.number && is(x))
    return c ? certNo(c) : ''
  }
  /** What was put in this box on another one for the system. The day that it was commissioned may be years ago, on the inspection of an old one: that is not the day of this work. */
  const said = (id: string): string => str(others.find((c) => /^(pv|sseg)/.test(c.formId) && !blank(c.data[id]) && (id !== 'pvCommissioned' || (isDate(c.data[id]) && c.data[id] >= since)))?.data[id]).trim()
  const fitted = (id: string): string => (/^(n\/?a|no|none|nil|-)$/i.test(said(id)) ? '' : said(id))
  // the one for the rest of the installation is the one with the circuit of the system on it
  const rest = last((c) => (c.formId === 'eic' || c.formId === 'eicr') && boards(c.data).some((b) => b.circuits.some((r) => fed.some((x) => x.id === r.cid))))
  const tested = last((c) => c.formId === 'pv-array')
  /** Somebody has put readings of the strings on this one, and has not said that they are anywhere else. */
  const readHere = blank(own?.data.stringsIn) && rows(own?.data ?? {}, 'strings').some((r) => ['voc', 'isc', 'irPos', 'irNeg'].some((k) => !blank(r[k])))
  const says: Record<string, string> = {
    pvModules: words('Panels'),
    pvInverter: words('Solar PV'),
    pvStorage: words('Battery storage'),
    // only where somebody has put in what it says on the plate of each
    pvAc: inverters.length && inverters.every((u) => u.kw) ? tidy(inverters.reduce((n, u) => n + (u.kw ?? 0), 0)) : '',
    circuitsTested: fed.map(nameOf).join(', '),
    genWhere: [...new Set(units.filter((u) => u.is !== 'Panels').map((u) => locationOf(p, u.at)).filter(Boolean))].join('; '),
    pvType: here('pvType') || (of('Battery storage').length || fitted('pvStorage') ? 'Grid connected; With battery storage' : ''),
    ...(form.id === 'pv' ? { refInspection: rest, refTest: rest, refArrayInspection: last((c) => c.formId === 'pv-inspect'), refArrayTest: tested } : {}),
    stringsIn: tested && (here('stringsIn') || (readHere ? '' : 'In a report of their own')),
  }
  // what is on this one already stands, whatever another says
  for (const id of ['pvRated', 'pvModules', 'pvWhere', 'pvCommissioned']) says[id] ||= here(id) || said(id)
  for (const id of ['pvInverter', 'pvStorage', 'pvAc', 'circuitsTested']) says[id] ||= said(id) && (here(id) || said(id))
  // a list only begins with what another says: from then on it is for whoever fills it in
  const lines = solarLines(p, form, self ? units : asSaid(units, fitted), self)
  return {
    ...Object.fromEntries(form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.flatMap((f) => (says[f.id] ? [[f.id, says[f.id]]] : [])) : []))),
    ...(lines?.rows.length ? { [tblKey(lines.id)]: lines.rows } : {}),
  }
}

/** The lines of its table that the job has something for. One that was typed by hand is left alone, and so is what an earlier certificate says more of. */
function solarLines(p: Project, form: FormDef, units: readonly Unit[], self?: ID): { id: string; rows: Row[] } | undefined {
  const list = form.sections.find((s) => s.kind === 'table')
  if (list?.kind !== 'table' || (!self && p.certificates.some((c) => !c.replacedBy && rows(c.data, list.id).length))) return undefined
  const own = p.certificates.find((c) => c.id === self)
  const there = rows(own?.data ?? {}, list.id)
  /** What the job has nothing for stands as it is on the line. */
  const line = (id: ID, r: Row): Row => {
    const now = id ? there.find((x) => x.rid === id) : undefined
    return { ...Object.fromEntries(list.columns.map((c) => [c.id, r[c.id] || (c.id in r ? now?.[c.id] : '') || ''])), ...(id ? { rid: id } : {}) }
  }
  if (form.id === 'pv-array')
    // which strings there are is for whoever tests them to say: the job knows the inverter they are on
    return { id: list.id, rows: units.filter((u) => u.is === 'Solar PV' && (u.make || u.serial) && (!self || there.some((r) => r.rid === u.id))).map((u) => line(u.id, { inv: u.make, serial: u.serial })) }
  if (form.id === 'pv-handover') {
    const known = [['Panels', 'Solar PV modules'], ['Solar PV', 'Inverter'], ['Battery storage', 'Battery storage']].flatMap(([is, desc]) => models(units.filter((u) => u.is === is)).map((x) => line(x.id, { desc, make: x.make, qty: x.n > (is === 'Panels' ? 1 : 0) ? String(x.n) : '' })))
    if (!known.length || there.length) return { id: list.id, rows: known }
    // each has its place among the lines it begins with, and what has none there goes after them
    const first = (list.starts ?? []).map((s) => known.find((r) => r.desc === s.desc) ?? s)
    return { id: list.id, rows: [...first, ...known.filter((r) => !first.includes(r))] }
  }
  if (form.id === 'sseg' && (!self || (own && (!there.length || there.some((r) => r.rid)))))
    return {
      id: list.id,
      rows: units
        .filter((u) => u.is !== 'Panels')
        .flatMap((u) => Array.from({ length: Math.max(u.n, 1) }, () => u))
        .map((u) => {
          const phase = u.circuit?.phase ?? (p.supply.phases === 1 ? 'L1' : '')
          const kw = (at: string) => (!u.kw ? '' : phase === '3P' ? tidy(u.kw / 3) : phase === at ? tidy(u.kw) : '')
          return line(u.id, { make: u.make, kw1: kw('L1'), kw2: kw('L2'), kw3: kw('L3'), source: u.is })
        }),
    }
  return undefined
}

/** How many detectors, call points and sounders are drawn, as a fire alarm certificate asks for them. */
export function fireDevices(p: Project): string {
  const n = (...kinds: Point['kind'][]) => p.points.filter((x) => kinds.includes(x.kind)).length
  const [heads, points, sounders] = [n('smoke', 'heat', 'co'), n('call-point'), n('sounder')]
  return heads + points ? `${heads} / ${points} / ${sounders}` : ''
}
/** The same of a list of devices that was written by hand, as the box above it puts it. */
export function devicesListed(d: Record<string, unknown>): string {
  const types = rows(d, 'devices').map((r) => str(r.type))
  const n = (is: RegExp) => types.filter((x) => is.test(x)).length
  const [heads, points, sounders] = [n(/detector|aspirating/i), n(/call point/i), n(/sounder|visual alarm/i)]
  return heads + points + sounders ? `${heads} / ${points} / ${sounders}` : ''
}

// ───────── Onto its record ─────────

/** What was said of something. Where nothing was, that is not a no. */
const tickOf = (v: boolean | undefined): string => (v === undefined ? '' : v ? '✓' : '✗')
/** A test on an appliance's record, in the boxes of the certificate. */
export const testCells = (r: PatRecord): Row => ({
  cls: r.cls,
  date: r.date,
  visual: r.visual ? '✓' : '✗',
  polarity: tickOf(r.polarity),
  earth: measured('ohm', r.earthOhm),
  irV: r.irV === undefined ? '' : String(r.irV),
  ir: irText(r.irMOhm),
  leak: r.leakMa === undefined ? '' : String(r.leakMa),
  fuse: r.fuse ?? '',
  works: tickOf(r.works),
  result: r.result === 'pass' ? 'Pass' : 'Fail',
  action: r.did ?? '',
  label: r.label ?? '',
  notes: r.note,
})

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const signedOn = (d: Certificate['data']): string | undefined =>
  Object.entries(d)
    .flatMap(([k, v]) => (k.startsWith('sig:') && k.endsWith(':date') && isDate(v) ? [v] : []))
    .sort()
    .at(-1)

/** One line of a register of appliances, onto the record of the appliance it is for. `visit`: the next visit, where the certificate says: a date of its own comes before that. */
function testOn(a: Asset, r: Row, by: string, visit: string | undefined, tester: string) {
  const last = a.pat[0]
  const own = isDate(r.next) && r.next > r.date ? r.next : undefined
  const next = own ?? visit
  const [earth, ir, irV, leakMa] = [r.earth, r.ir, r.irV, r.leak].map(reading)
  const said = (k: 'polarity' | 'works') => (r[k] === '✓' || r[k] === '✗' ? { [k]: r[k] === '✓' } : {})
  // what the register asks and the certificate does not stays as it was
  const { plug, lead } = a.pat.find((x) => x.date === r.date) ?? {}
  const rec: PatRecord = {
    date: r.date,
    // one with a functional earth is a Class II to its record
    cls: (['I', 'II', 'III'] as const).find((x) => x === str(r.cls).split(' ')[0]) ?? last?.cls ?? 'I',
    visual: r.visual !== '✗',
    ...(earth === undefined ? {} : { earthOhm: earth }),
    ...(ir === undefined ? {} : { irMOhm: ir }),
    ...(irV === undefined ? {} : { irV }),
    ...(leakMa === undefined ? {} : { leakMa }),
    ...(plug === undefined ? {} : { plug }),
    ...(lead === undefined ? {} : { lead }),
    ...said('polarity'),
    ...said('works'),
    ...(blank(r.fuse) ? {} : { fuse: r.fuse.trim() }),
    ...(tester ? { with: tester } : {}),
    ...(blank(r.action) ? {} : { did: r.action.trim() }),
    ...(blank(r.label) ? {} : { label: r.label.trim() }),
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
  if (next && rec.result === 'pass' && a.pat[0]?.date === rec.date && (own || !(known && a.nextDue > rec.date))) a.nextDue = next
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

/** The inverters that a certificate for solar panels is for: the one there is, those that its strings are on, or those that it names. Where it names one of two that are alike, it is not guessed at. */
function invertersOf(p: Project, c: Certificate): Unit[] {
  const all = solarUnits(p).filter((u) => u.is === 'Solar PV')
  if (all.length < 2) return all
  const on = new Set(rows(c.data, 'strings').flatMap((r) => (r.rid ? [r.rid] : [])))
  const named = str(c.data.pvInverter).split(/\s*[,;\n]\s*/).map(countOf)
  return all.filter((u) => on.has(u.id) || (!!u.make && named.some((x) => x.make === u.make && Math.max(x.n, 1) === all.filter((o) => o.make === u.make).length)))
}

/** What was read off its plate, where its record does not say already. */
function offPlate(a: Asset | undefined, plate: { make?: unknown; model?: unknown; serial?: unknown }) {
  // the number that it was given here is not one off its plate
  if (a) for (const k of ['make', 'model', 'serial'] as const) if (blank(a[k]) && !blank(plate[k]) && str(plate[k]).trim() !== a.tag) a[k] = str(plate[k]).trim()
}

/** The same of what kind of thing it is, its lead and the fuse it needs, so that they are there the next time. What is only usual for such a thing gives way to what somebody wrote down of this one. */
function offLead(a: Asset | undefined, r: Row) {
  if (!a) return
  const sort = (['hand-held', 'portable', 'movable', 'stationary', 'fixed', 'IT', 'lead'] as const).find((x) => x.toLowerCase() === str(r.sort).trim().toLowerCase())
  const [m, csa] = /^\s*(\d+(?:\.\d+)?)\s*m?\s*[×x*]\s*(\d+(?:\.\d+)?)/i.exec(r.lead ?? '')?.slice(1).map(Number) ?? []
  const fuse = reading(r.fuseNeeded)
  const was = a.elec
  const cls = was?.cls ?? (['I', 'II', 'III'] as const).find((x) => x === str(r.cls).split(' ')[0]) ?? a.pat[0]?.cls
  if (!cls) return
  if (sort && !was?.sort) a.elec = { cls, ...was, sort }
  const more = { ...(m && csa && !was?.read?.lead ? { lead: { ...was?.lead, m, csa } } : {}), ...(fuse && !was?.read?.fuse ? { fuse } : {}) }
  if (Object.keys(more).length) a.elec = readOff(a.elec ?? { cls }, more)
}

/** Put what a certificate says on the records of the equipment it is about. Gives back which of them it changed. */
export function toRegister(d: Project, c: Certificate): ID[] {
  const x = c.data
  const before = new Map(d.assets.map((a) => [a.id, JSON.stringify(a)]))
  // where each item has a date of its own, the first of them is not that of one that has none
  const next = nextOfAll(c)
  const visit = isDate(x.visitDate) ? x.visitDate : c.issued
  const signed = signedOn(x) ?? c.issued
  const works = x.systemOperational === 'Yes' ? true : x.systemOperational === 'No' ? false : undefined
  const recordOf = (rid: string | undefined) => (rid ? d.assets.find((a) => a.id === rid || a.pointId === rid) : undefined)

  if (c.formId === 'pat')
    for (const r of rows(x, 'items')) {
      const a = recordOf(r.rid) ?? (blank(r.tag) ? undefined : d.assets.find((k) => k.tag === r.tag.trim()))
      // one with no day of its own was tested on the day of the visit
      const date = [r.date, x.visitDate].find(isDate)
      if (a && date && (r.result === 'Pass' || r.result === 'Fail')) testOn(a, { ...r, date }, str(x['sig:engineer:name']).trim(), next, [x.instMake, x.instMft].map((v) => str(v).trim()).filter(Boolean).join(' '))
      offPlate(a, r)
      offLead(a, r)
    }
  if (c.formId === 'extinguishers')
    for (const r of rows(x, 'extinguishers')) {
      const [a, came] = [recordOf(r.rid), r.result === 'Pass' || r.result === 'Fail']
      seenOn(a, { fitted: r.codes === 'Commissioned' ? visit : undefined, on: came ? visit : undefined, next: isDate(r.next) ? r.next : next, ok: came ? r.result === 'Pass' : undefined })
      offPlate(a, r)
    }
  if (c.formId === 'fire-domestic-service') for (const r of rows(x, 'alarms')) if (r.tested === '✓' || r.tested === '✗') seenOn(recordOf(r.rid), { on: visit, next, ok: r.tested === '✓' })
  if (c.formId === 'fire-domestic') for (const r of rows(x, 'alarms')) seenOn(recordOf(r.rid), { fitted: signed, on: r.tested === '✓' ? signed : undefined, next })
  if (c.formId === 'el-completion') for (const r of rows(x, 'luminaires')) seenOn(recordOf(r.rid), { fitted: signed, on: [r.func, r.duration].some((v) => v === '✓' || v === '✗') ? signed : undefined, next })
  if (c.formId === 'el-periodic' || c.formId === 'el-monthly')
    for (const r of rows(x, c.formId === 'el-monthly' ? 'fittings' : 'luminaires')) {
      const marks = [r.func, r.duration, r.normal, r.charge, r.lamp].filter((v) => v === '✓' || v === '✗')
      // one with a day of its own was tested on that, and not on the day of the visit
      if (marks.length) seenOn(recordOf(r.rid), { on: isDate(r.date) ? r.date : visit, next, ok: !marks.includes('✗') })
    }
  // with several there, and nothing to say which, it is not guessed at
  const one = x.of || equipmentFor(d, c.formId).length === 1 ? equipmentAt(d, c.formId, str(x.of) || undefined)?.asset : undefined
  if (c.formId === 'fire-service') seenOn(one, { on: visit, next, ok: works })
  if (c.formId === 'fire-install' || c.formId === 'fire-commission' || c.formId === 'ev') seenOn(one, { fitted: signed, on: c.formId === 'fire-install' ? undefined : signed })
  if (c.formId === 'ev') offPlate(one, { make: x.evMake, model: x.evModel, serial: x.evSerial })
  // the inverter stands for the whole of a solar system on the register: when that was put in, and when it was last looked at. What is handed over with it, and the notice of it, are no inspection
  if (/^(pv|sseg)/.test(c.formId))
    for (const u of invertersOf(d, c)) {
      const a = recordOf(u.id)
      seenOn(a, { fitted: isDate(x.pvCommissioned) ? x.pvCommissioned : undefined, on: c.formId === 'pv-handover' || c.formId === 'sseg' ? undefined : isDate(x.visitDate) ? x.visitDate : signed, next })
      if (c.formId === 'pv-array') offPlate(a, { serial: rows(x, 'strings').find((r) => r.rid === u.id)?.serial })
    }
  // a board on the register was seen to when the installation was
  if (c.formId === 'eicr') {
    const on = [x.inspDateTo, x.inspDateFrom].find(isDate) ?? c.issued
    const seen = new Set((Array.isArray(x.boards) ? (x.boards as { id: ID }[]) : []).map((b) => b.id))
    for (const a of d.assets) if (a.boardId && seen.has(a.boardId)) seenOn(a, { on, next: isDate(x.nextInspectionDate) ? x.nextInspectionDate : undefined })
  }
  return d.assets.filter((a) => before.get(a.id) !== JSON.stringify(a)).map((a) => a.id)
}
