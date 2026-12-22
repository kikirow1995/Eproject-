// Fill certificates from the project model, the recorded test results and
// the company settings. Only what someone has entered or confirmed is carried
// across: modelled expectations and the figures a new job starts with never are.

import { CABLE_TYPE, OCPD_TYPE } from '../elec/bs7671'
import { boardDemand, boardZdb, calcAll, incomingRating } from '../elec/calc'
import { findLevel } from '../elec/routes'
import { roomForItem } from '../geom/geom'
import { ASSET_CATEGORY, POINT_KIND } from '../model/catalog'
import { circuitRef, defaultSupply, uid } from '../model/ops'
import type { Asset, Board, Certificate, Circuit, ID, PatRecord, Project, Settings, Supply } from '../model/types'
import { describeCircuits, readingsMark, scheduleBoards, takesCircuits } from './covers'
import { FORM } from './forms'
import { mainBsOf } from './mainDevice'
import { nextNumber } from './numbering'
import { sigKey, tblKey, type BoardSched, type FormDef, type ObsRow, type Row } from './schema'

const num = (v: number | undefined, dp = 2) => (v === undefined || !isFinite(v) ? '' : String(Number(v.toFixed(dp))))
const tick = (v: boolean | undefined) => (v === undefined ? '' : v ? '✓' : '✗')

/**
 * Insulation resistance as it is written on a schedule. Two places below
 * 10 MΩ, so that 0.96 never reads as a pass at 1; ">999" where the reading is
 * at or beyond the top of the instrument's range.
 */
export function irText(v: number | undefined): string {
  if (v === undefined || !isFinite(v)) return ''
  if (v >= 999) return '>999'
  return String(Number(v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)))
}

const WIRING: Record<string, string> = { te: 'A', multi70: 'A', singles70: 'B', singles90: 'B', swa70: 'F', swa90: 'G', multi90: 'O', fp: 'O' }

export function locationOf(p: Project, it: { buildingId: ID; levelId: ID; x: number; y: number; angle: number }): string {
  const loc = findLevel(p, it.buildingId, it.levelId)
  const room = roomForItem(loc?.l, it)?.name
  return [room, loc?.l.name, p.buildings.length > 1 ? loc?.b.name : ''].filter(Boolean).join(', ')
}

// ───────── What has been entered about the supply ─────────

const START = defaultSupply()
const BASICS: (keyof Supply)[] = ['earthing', 'phases', 'u0', 'frequency', 'ze', 'pfc', 'fuseBs', 'fuseType', 'fuseRating', 'tailsCsa', 'earthCsa', 'bondCsa', 'bondOil', 'bondSteel', 'bondOther', 'electrodeType', 'electrodeRa']

/**
 * How much of the supply has been entered, as far as the project can tell.
 * A new job starts with figures for the calculations to run on (Ze 0.35 Ω,
 * Ipf 1.6 kA, a 100 A fuse …). Until something has been changed they are
 * nobody's findings, and Ze and Ipf still at their starting values are never
 * taken as readings. A `confirmed` mark on the supply, where a project carries
 * one, settles it.
 */
export function supplyState(p: Project): { known: boolean; ze: boolean; pfc: boolean } {
  const s = p.supply as Supply & { confirmed?: boolean }
  if (s.confirmed === true) return { known: true, ze: true, pfc: true }
  const same = BASICS.every((k) => s[k] === START[k])
  // no ticks, as a job starts now — or all three, as jobs used to start
  const ticks = [s.polarityConfirmed, s.bondWater, s.bondGas]
  const untouched = same && (ticks.every((t) => !t) || ticks.every(Boolean))
  return { known: !untouched, ze: s.ze !== START.ze, pfc: s.pfc !== START.pfc }
}

/** What the project holds for the supply, whether or not it has been confirmed: offered by the check before issue, to be accepted by hand. */
export function supplyOffer(p: Project): Record<string, unknown> {
  const sup = p.supply
  const tt = sup.earthing === 'TT' || sup.earthing === 'IT'
  return {
    earthing: sup.earthing,
    ze: num(sup.ze),
    ipf: num(sup.pfc),
    supplyBs: sup.fuseBs,
    supplyType: sup.fuseType,
    supplyRating: String(sup.fuseRating),
    polaritySupply: sup.polarityConfirmed ? 'Yes' : '',
    meansEarthing: tt ? 'Installation earth electrode' : "Distributor's facility",
    earthMaterial: 'Copper',
    earthCsa: String(sup.earthCsa),
    bondMaterial: 'Copper',
    bondCsa: String(sup.bondCsa),
    bondWater: sup.bondWater,
    bondGas: sup.bondGas,
    bondOil: sup.bondOil,
    bondSteel: sup.bondSteel,
    bondOther: sup.bondOther,
  }
}

// ───────── Schedules ─────────

/** Outlets, lights and equipment on a circuit: what a schedule means by "points served". Switches and joints are not points. */
const pointsServed = (p: Project, c: Circuit) => p.points.filter((x) => x.circuitId === c.id && !POINT_KIND[x.kind]?.control && x.kind !== 'jb').length

export function circuitRow(p: Project, c: Circuit): Row {
  const r = calcAll(p).get(c.id)
  const t = c.test ?? {}
  const dev = OCPD_TYPE[c.ocpd.type]
  const board = p.boards.find((b) => b.id === c.boardId)
  const ring = c.kind === 'ring'
  // protected by the board's own RCD where the circuit has none of its own
  const viaBoard = !c.rcd && board?.mainType === 'rcd'
  const rcd = c.rcd || viaBoard
  return {
    cid: c.id,
    no: circuitRef(p, c),
    desc: c.name,
    wiring: WIRING[c.cable] ?? 'O',
    method: c.method,
    points: String(pointsServed(p, c) || ''),
    live: String(c.csa),
    cpc: String(c.cpc),
    maxT: r ? String(r.time) : '',
    bs: dev.bs,
    type: dev.curves ? c.ocpd.curve : c.ocpd.type.startsWith('BS88') ? 'gG' : '',
    rating: String(c.ocpd.rating),
    ka: String(c.ocpd.ka),
    maxZs: num(r?.zsMax),
    rcdBs: c.rcd ? (c.ocpd.type === 'RCBO' ? 'BS EN 61009' : 'BS EN 61008') : viaBoard && board ? mainBsOf(board) : 'N/A',
    rcdType: c.rcd ? c.rcdType : viaBoard ? (board?.mainRcdType ?? '') : 'N/A',
    rcdIdn: c.rcd ? String(c.rcdIdn) : viaBoard ? String(board?.mainIdn ?? '') : 'N/A',
    rcdRating: c.rcd ? (c.ocpd.type === 'RCBO' ? String(c.ocpd.rating) : '') : viaBoard ? String(board?.mainRating ?? '') : 'N/A',
    // ring readings belong to ring circuits only; anything left behind on another kind of circuit is not a result
    r1: ring ? num(t.r1) : 'N/A',
    rn: ring ? num(t.rn) : 'N/A',
    r2: ring ? num(t.r2) : 'N/A',
    r1r2: num(t.r1r2),
    r2only: num(t.r2only),
    // the test voltage is a finding too: printed only where it was recorded
    irV: (t.irLL !== undefined || t.irLE !== undefined) && t.irVolts ? String(t.irVolts) : '',
    irLL: irText(t.irLL),
    irLE: irText(t.irLE),
    pol: tick(t.polarity),
    zs: num(t.zs),
    rcdMs: rcd ? num(t.rcdMs, 0) : 'N/A',
    rcdBtn: rcd ? tick(t.rcdButton) : 'N/A',
    afdd: c.afdd ? tick(t.afddButton) : 'N/A',
    remarks: t.remarks ?? '',
  }
}

export function boardSchedule(p: Project, b: Board, scope?: readonly ID[]): BoardSched {
  const z = boardZdb(p, b)
  const st = supplyState(p)
  const only = scope ? new Set(scope) : undefined
  const feeder = p.circuits.find((c) => c.id === b.fedBy)
  const from = feeder ? `${p.boards.find((x) => x.id === feeder.boardId)?.name ?? ''} circuit ${circuitRef(p, feeder)}` : 'Origin'
  const mainIsRcd = b.mainType === 'rcd'
  return {
    id: b.id,
    f: {
      name: b.name,
      location: locationOf(p, b),
      suppliedFrom: from,
      phases: String(b.phases),
      // a reading taken at the board, or the supply's Ze where that has been entered — never a calculated figure
      zdb: z.source === 'measured' || (z.source === 'origin' && st.ze) ? num(z.z) : '',
      ipf: b.ipf !== undefined ? num(b.ipf) : !feeder && st.pfc ? num(p.supply.pfc) : '',
      ocpdBs: feeder ? OCPD_TYPE[feeder.ocpd.type].bs : st.known ? p.supply.fuseBs : '',
      ocpdRating: feeder ? String(feeder.ocpd.rating) : st.known ? String(p.supply.fuseRating) : '',
      rcdBs: mainIsRcd ? mainBsOf(b) : 'N/A',
      rcdType: mainIsRcd ? (b.mainRcdType ?? '') : 'N/A',
      rcdRating: mainIsRcd ? String(b.mainRating) : 'N/A',
      rcdIdn: mainIsRcd ? String(b.mainIdn ?? '') : 'N/A',
      spdType: b.spd ? b.spdType : 'N/A',
      spdStatus: b.spd ? '' : 'N/A',
      polarity: st.known && p.supply.polarityConfirmed ? 'Yes' : '',
      phaseSeq: b.phases === 3 ? '' : 'N/A',
    },
    circuits: p.circuits
      .filter((c) => c.boardId === b.id && (!only || only.has(c.id)))
      .sort((a, c) => a.way - c.way)
      .map((c) => circuitRow(p, c)),
  }
}

/** One schedule for each board that should have one: every board for a whole installation, or only those with the chosen circuits. */
export const schedules = (p: Project, scope?: readonly ID[]): BoardSched[] => scheduleBoards(p, scope).map((b) => boardSchedule(p, b, scope))

export function projectObservations(p: Project): ObsRow[] {
  return p.observations
    .filter((o) => o.code !== 'NOTE' && !o.resolved)
    .map((o) => ({ code: o.code, text: o.text, where: o.where || (o.buildingId && o.levelId && o.x !== undefined ? locationOf(p, { buildingId: o.buildingId, levelId: o.levelId, x: o.x, y: o.y ?? 0, angle: 0 }) : ''), item: '' }))
}

// ───────── Fields ─────────

/** Nominal line voltage of a three-phase supply: 400 V on a 230 V system, never the 398 the sum comes to. */
const lineVolts = (u0: number) => (u0 === 230 ? 400 : u0 === 240 ? 415 : Math.round(u0 * Math.sqrt(3)))

/** Values every form can draw on, keyed by the shared field ids. */
export function commonValues(p: Project, s: Settings, scope?: readonly ID[]): Record<string, unknown> {
  const sup = p.supply
  const st = supplyState(p)
  const offer = supplyOffer(p)
  const known = (k: string) => (st.known ? offer[k] : typeof offer[k] === 'boolean' ? false : '')
  const main = p.boards.find((b) => b.fedBy === 'origin') ?? p.boards[0]
  const three = sup.phases === 3
  const tt = sup.earthing === 'TT' || sup.earthing === 'IT'
  // Offer the estimate only where it sits within the supply; otherwise leave it for the designer to assess.
  const est = main ? boardDemand(p, main.id).diversified : undefined
  const limit = main ? incomingRating(p, main.id) : undefined
  const demand = est !== undefined && (limit === undefined || est <= limit) ? est : undefined
  const address = [p.siteAddress, p.sitePostcode].filter(Boolean).join('\n')
  const prem = p.premises.charAt(0).toUpperCase() + p.premises.slice(1)
  const rcdMain = main?.mainType === 'rcd'
  return {
    clientName: p.client.name,
    clientAddress: [p.client.address, p.client.postcode].filter(Boolean).join('\n'),
    clientPhone: p.client.phone,
    clientEmail: p.client.email,
    siteAddress: address,
    occupier: p.occupier,
    premises: prem,
    earthing: known('earthing'),
    liveConductors: three ? '3-phase, 4-wire' : '1-phase, 2-wire',
    acdc: 'AC',
    u: three ? String(lineVolts(sup.u0)) : String(sup.u0),
    u0: String(sup.u0),
    freq: String(sup.frequency),
    ipf: st.pfc ? num(sup.pfc) : '',
    ze: st.ze ? num(sup.ze) : '',
    supplyBs: known('supplyBs'),
    supplyType: known('supplyType'),
    supplyRating: known('supplyRating'),
    polaritySupply: known('polaritySupply'),
    meansEarthing: known('meansEarthing'),
    electrodeType: tt ? sup.electrodeType : '',
    electrodeRa: tt ? num(sup.electrodeRa, 1) : '',
    maxDemand: demand ? num(demand, 0) : '',
    maxDemandBasis: demand ? 'A (estimated after diversity)' : '',
    earthMaterial: known('earthMaterial'),
    earthCsa: known('earthCsa'),
    bondMaterial: known('bondMaterial'),
    bondCsa: known('bondCsa'),
    bondWater: known('bondWater'),
    bondGas: known('bondGas'),
    bondOil: known('bondOil'),
    bondSteel: known('bondSteel'),
    bondOther: known('bondOther'),
    mainLocation: main ? locationOf(p, main) : '',
    mainBs: main ? mainBsOf(main) : '',
    // single-phase main switches are double-pole; on three-phase it is three or four, and only the board itself says which
    mainPoles: main && main.phases === 1 ? '2' : '',
    mainRating: main ? String(main.mainRating) : '',
    mainVoltage: main ? (main.phases === 3 ? '400' : '230') : '',
    mainIdn: rcdMain ? String(main.mainIdn ?? '') : '',
    mainDelay: rcdMain && main.mainDelay !== undefined ? String(main.mainDelay) : '',
    instMft: s.instruments.mft,
    instContinuity: s.instruments.continuity,
    instInsulation: s.instruments.insulation,
    instLoop: s.instruments.loop,
    instRcd: s.instruments.rcd,
    instElectrode: s.instruments.electrode,
    schedInspections: '1',
    schedTests: String(Math.max(1, scheduleBoards(p, scope).length)),
    jobRef: p.ref,
  }
}

/** Values for a Minor Works certificate from one circuit. */
export function minorWorksValues(p: Project, circuitId: ID): Record<string, unknown> {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return {}
  const b = p.boards.find((x) => x.id === c.boardId)
  const row = circuitRow(p, c)
  const z = boardZdb(p, b)
  const st = supplyState(p)
  const yes = (v: boolean | undefined) => (v === undefined ? '' : v ? 'Yes' : 'No')
  return {
    dbRef: b ? `${b.name} — ${locationOf(p, b)}` : '',
    circuitRef: `${row.no}. ${c.name}`,
    devBs: row.bs,
    devType: row.type,
    devRating: row.rating,
    devKa: row.ka,
    rcdBs: row.rcdBs === 'N/A' ? '' : row.rcdBs,
    rcdType: row.rcdType,
    rcdIdn: row.rcdIdn === 'N/A' ? '' : row.rcdIdn,
    afddFitted: c.afdd ? 'Yes' : 'No',
    spdFitted: b?.spd ? 'Yes' : 'No',
    refMethod: c.method,
    wiringType: `${row.wiring} (${CABLE_TYPE[c.cable].short})`,
    liveCsa: row.live,
    cpcCsa: row.cpc,
    maxZs: row.maxZs,
    r1r2: row.r1r2,
    r2: row.r2only,
    ringR1: row.r1,
    ringRn: row.rn,
    ringR2: row.r2,
    irV: row.irV,
    irLL: row.irLL,
    irLE: row.irLE,
    polarity: yes(c.test?.polarity),
    zs: row.zs,
    rcdMs: row.rcdMs,
    rcdBtn: row.rcdBtn === 'N/A' ? 'N/A' : yes(c.test?.rcdButton),
    afddBtn: c.afdd ? yes(c.test?.afddButton) : 'N/A',
    // a reading at the board, or the supply's Ze where that was entered: a calculated Zdb is not a measurement
    ze: z.source === 'measured' || (z.source === 'origin' && st.ze) ? num(z.z) : '',
  }
}

export function fieldIds(form: FormDef): Set<string> {
  const ids = new Set<string>()
  for (const sec of form.sections) if (sec.kind === 'fields') for (const f of sec.fields) ids.add(f.id)
  return ids
}

/**
 * What one circuit gives a form that names a circuit, in that form's own
 * boxes and nothing else: the same box id means different things on
 * different forms.
 */
export function circuitValues(form: FormDef, p: Project, circuitId: ID): Record<string, unknown> {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return {}
  const b = p.boards.find((x) => x.id === c.boardId)
  const ref = circuitRef(p, c)
  const device = `${c.ocpd.type}${OCPD_TYPE[c.ocpd.type].curves ? ` ${c.ocpd.curve}${c.ocpd.rating}` : ` ${c.ocpd.rating}`} A`
  const vals: Record<string, unknown> =
    form.id === 'meiwc'
      ? minorWorksValues(p, circuitId)
      : form.id === 'ev'
        ? { circuitRef: `${ref}. ${c.name}`, devRating: device, liveCsa: `${CABLE_TYPE[c.cable].short} ${c.csa} mm²` }
        : { circuitRef: `${b ? `${b.name} · ` : ''}${ref}. ${c.name}`, dbRef: b ? `${b.name}, way ${ref} (${device})` : '' }
  const ids = fieldIds(form)
  return Object.fromEntries(Object.entries(vals).filter(([k]) => ids.has(k)))
}

/** The test record that counts as an appliance's last: the latest by date, whatever order they were typed in. */
export function latestPat(a: Pick<Asset, 'pat'>): PatRecord | undefined {
  let last: PatRecord | undefined
  for (const r of a.pat) if (!last || r.date > last.date) last = r
  return last
}

function tableSeeds(form: FormDef, p: Project): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (form.id === 'pat') {
    out[tblKey('items')] = p.assets
      .filter((a) => a.category === 'appliance')
      .map((a) => {
        const last = latestPat(a)
        return { tag: a.tag, desc: [a.name, a.make, a.model].filter(Boolean).join(' '), location: locationOf(p, a), cls: last?.cls ?? '', visual: last ? (last.visual ? '✓' : '✗') : '', earth: num(last?.earthOhm), ir: irText(last?.irMOhm), fuse: '', result: last ? (last.result === 'pass' ? 'Pass' : 'Fail') : '', notes: last?.note ?? '' }
      })
  }
  if (form.id === 'fire-domestic') {
    const kinds: Record<string, string> = { smoke: 'Optical smoke', heat: 'Heat', co: 'Carbon monoxide' }
    out[tblKey('alarms')] = p.points.filter((x) => kinds[x.kind]).map((x) => ({ location: locationOf(p, x), type: kinds[x.kind], make: '', expiry: '', tested: '', linked: '' }))
  }
  if (form.id === 'el-completion' || form.id === 'el-periodic') {
    out[tblKey('luminaires')] = p.points.filter((x) => x.kind === 'emergency-light' || x.kind === 'exit-sign').map((x, i) => ({ ref: `EL${i + 1}`, location: locationOf(p, x), type: x.label || (x.kind === 'exit-sign' ? 'Exit sign' : 'Emergency luminaire'), func: '', duration: '', notes: '' }))
  }
  if (form.id === 'ev') {
    const a = p.assets.find((x) => x.category === 'ev')
    const c = p.circuits.find((x) => x.kind === 'ev')
    if (a) Object.assign(out, { evMake: a.make, evModel: a.model, evSerial: a.serial, evLocation: locationOf(p, a) })
    if (c) Object.assign(out, circuitValues(form, p, c.id))
  }
  if (form.id === 'fire-install' || form.id === 'fire-commission' || form.id === 'fire-service') {
    const a = p.assets.find((x) => x.category === 'fire')
    if (a) Object.assign(out, { panel: [a.make, a.model].filter(Boolean).join(' ') || a.name, panelLocation: locationOf(p, a) })
  }
  return out
}

/**
 * Everything the project can tell a form, for a new certificate or a refresh.
 * `scope` is the circuits the certificate is for; leave it out for the whole
 * installation. No dates are put in: a date is the day something was done,
 * not the day the form was opened.
 */
export function autofill(form: FormDef, p: Project, s: Settings, scope?: readonly ID[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const part = takesCircuits(form.id) ? scope : undefined
  const common = commonValues(p, s, part)
  const ids = fieldIds(form)
  for (const sec of form.sections) {
    if (sec.kind === 'boards') out.boards = schedules(p, part)
    if (sec.kind === 'observations') out.obs = projectObservations(p)
  }
  for (const [k, v] of Object.entries(common)) if (ids.has(k) && v !== '' && v !== undefined && v !== false) out[k] = v
  for (const [k, v] of Object.entries(tableSeeds(form, p))) if (v !== '' && v !== undefined) out[k] = v
  // what the certificate is for, in words, to start the description of the work
  if (form.id === 'eic') {
    out.workType = part ? 'Addition to an existing installation' : 'New installation'
    const text = describeCircuits(p, part, part ? 'New circuits —' : 'New installation —')
    if (text) out.extent = text
  }
  if (form.id === 'eicr' && part) {
    const text = describeCircuits(p, part, 'Limited to —')
    if (text) out.extent = text
  }
  if (form.id === 'meiwc' && part?.length) {
    for (const [k, v] of Object.entries(minorWorksValues(p, part[0]))) if (v !== '' && v !== undefined) out[k] = v
    const text = describeCircuits(p, part, 'Work on —')
    if (text) out.extent = text
  }
  return out
}

/**
 * A new certificate for the job. Its number is one more than anything this
 * job or this device has used; whoever puts it into the project moves the
 * device's count on. Names are offered from Settings, but nothing is signed
 * and nothing is dated.
 */
export function newCertificate(formId: string, p: Project, s: Settings, opts: { scope?: readonly ID[] } = {}): Certificate {
  const form = FORM[formId]
  const now = new Date().toISOString()
  const scope = takesCircuits(formId) && opts.scope ? [...opts.scope] : undefined
  const data = autofill(form, p, s, scope)
  const eng = s.engineers[0]
  if (eng)
    for (const sec of form.sections)
      if (sec.kind === 'signatures')
        for (const r of sec.roles) {
          if (r.id === 'customer' || r.id === 'authoriser' || r.id === 'restored') continue
          data[sigKey(r.id, 'name')] = eng.name
          data[sigKey(r.id, 'position')] = eng.position
        }
  const cert: Certificate = { id: uid(), formId, number: nextNumber(form.prefix, p.certificates, s.certSeq).number, status: 'draft', created: now, updated: now, data }
  if (scope) cert.covers = scope
  if (takesCircuits(formId)) cert.pulled = { at: now, mark: readingsMark(p, scope) }
  return cert
}

export const assetCategoryLabel = (id: keyof typeof ASSET_CATEGORY) => ASSET_CATEGORY[id].label
