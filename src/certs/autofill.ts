// Fill certificates from the project model, the recorded test results and
// the company settings. Only measured values the user has typed are carried
// into test-result columns — modelled expectations never are.

import { CABLE_TYPE, OCPD_TYPE } from '../elec/bs7671'
import { boardDemand, boardZdb, calcAll, incomingRating } from '../elec/calc'
import { findLevel } from '../elec/routes'
import { roomForItem } from '../geom/geom'
import { ASSET_CATEGORY } from '../model/catalog'
import { circuitRef, today, uid } from '../model/ops'
import type { Board, Certificate, Circuit, ID, Project, Settings } from '../model/types'
import { FORM } from './forms'
import { sigKey, tblKey, type BoardSched, type FormDef, type ObsRow, type Row } from './schema'

const num = (v: number | undefined, dp = 2) => (v === undefined || !isFinite(v) ? '' : String(Number(v.toFixed(dp))))
const tick = (v: boolean | undefined) => (v === undefined ? '' : v ? '✓' : '✗')

const WIRING: Record<string, string> = { te: 'A', multi70: 'A', singles70: 'B', singles90: 'B', swa70: 'F', swa90: 'G', multi90: 'O', fp: 'O' }

export function locationOf(p: Project, it: { buildingId: ID; levelId: ID; x: number; y: number; angle: number }): string {
  const loc = findLevel(p, it.buildingId, it.levelId)
  const room = roomForItem(loc?.l, it)?.name
  return [room, loc?.l.name, p.buildings.length > 1 ? loc?.b.name : ''].filter(Boolean).join(', ')
}

export function circuitRow(p: Project, c: Circuit): Row {
  const r = calcAll(p).get(c.id)
  const t = c.test
  const dev = OCPD_TYPE[c.ocpd.type]
  return {
    no: circuitRef(p, c),
    desc: c.name,
    wiring: WIRING[c.cable] ?? 'O',
    method: c.method,
    points: String(p.points.filter((x) => x.circuitId === c.id).length || ''),
    live: String(c.csa),
    cpc: String(c.cpc),
    bs: dev.bs,
    type: dev.curves ? c.ocpd.curve : c.ocpd.type.startsWith('BS88') ? 'gG' : '',
    rating: String(c.ocpd.rating),
    ka: String(c.ocpd.ka),
    maxZs: num(r?.zsMax),
    rcdType: c.rcd ? c.rcdType : '',
    rcdIdn: c.rcd ? String(c.rcdIdn) : '',
    r1: num(t.r1),
    rn: num(t.rn),
    r2: num(t.r2),
    r1r2: num(t.r1r2),
    r2only: num(t.r2only),
    irV: t.irLL !== undefined || t.irLE !== undefined ? String(t.irVolts ?? 500) : '',
    irLL: num(t.irLL, 1),
    irLE: num(t.irLE, 1),
    pol: tick(t.polarity),
    zs: num(t.zs),
    rcdMs: num(t.rcdMs, 0),
    rcdBtn: c.rcd ? tick(t.rcdButton) : '',
    afdd: c.afdd ? tick(t.afddButton) : '',
    remarks: t.remarks ?? '',
  }
}

export function boardSchedule(p: Project, b: Board): BoardSched {
  const z = boardZdb(p, b)
  const feeder = p.circuits.find((c) => c.id === b.fedBy)
  const from = feeder ? `${p.boards.find((x) => x.id === feeder.boardId)?.name ?? ''} circuit ${circuitRef(p, feeder)}` : 'Origin'
  const ipf = b.ipf ?? (b.fedBy === 'origin' ? p.supply.pfc : undefined)
  const mainIsRcd = b.mainType === 'rcd'
  return {
    id: b.id,
    f: {
      name: b.name,
      location: locationOf(p, b),
      suppliedFrom: from,
      phases: String(b.phases),
      zdb: z.source === 'measured' || z.source === 'origin' ? num(z.z) : '',
      ipf: num(ipf),
      ocpdBs: feeder ? OCPD_TYPE[feeder.ocpd.type].bs : p.supply.fuseBs,
      ocpdRating: String(feeder ? feeder.ocpd.rating : p.supply.fuseRating),
      rcdBs: mainIsRcd ? b.mainBs : '',
      rcdType: mainIsRcd ? b.mainRcdType ?? 'A' : 'N/A',
      rcdRating: mainIsRcd ? String(b.mainRating) : '',
      rcdIdn: mainIsRcd ? String(b.mainIdn ?? '') : '',
      spdType: b.spd ? b.spdType : 'N/A',
      spdStatus: b.spd ? '' : 'N/A',
      polarity: p.supply.polarityConfirmed ? 'Yes' : '',
      phaseSeq: b.phases === 3 ? '' : 'N/A',
    },
    circuits: p.circuits
      .filter((c) => c.boardId === b.id)
      .sort((a, c) => a.way - c.way)
      .map((c) => circuitRow(p, c)),
  }
}

export function projectObservations(p: Project): ObsRow[] {
  return p.observations
    .filter((o) => o.code !== 'NOTE' && !o.resolved)
    .map((o) => ({ code: o.code, text: o.text, where: o.where || (o.buildingId && o.levelId && o.x !== undefined ? locationOf(p, { buildingId: o.buildingId, levelId: o.levelId, x: o.x, y: o.y ?? 0, angle: 0 }) : ''), item: '' }))
}

/** Values every form can draw on, keyed by the shared field ids. */
export function commonValues(p: Project, s: Settings): Record<string, unknown> {
  const sup = p.supply
  const main = p.boards.find((b) => b.fedBy === 'origin') ?? p.boards[0]
  const three = sup.phases === 3
  const tt = sup.earthing === 'TT' || sup.earthing === 'IT'
  // Offer the estimate only where it sits within the supply; otherwise leave it for the designer to assess.
  const est = main ? boardDemand(p, main.id).diversified : undefined
  const limit = main ? incomingRating(p, main.id) : undefined
  const demand = est !== undefined && (limit === undefined || est <= limit) ? est : undefined
  const address = [p.siteAddress, p.sitePostcode].filter(Boolean).join('\n')
  const prem = p.premises.charAt(0).toUpperCase() + p.premises.slice(1)
  return {
    clientName: p.client.name,
    clientAddress: [p.client.address, p.client.postcode].filter(Boolean).join('\n'),
    clientPhone: p.client.phone,
    clientEmail: p.client.email,
    siteAddress: address,
    occupier: p.occupier,
    premises: prem,
    earthing: sup.earthing,
    liveConductors: three ? '3-phase, 4-wire' : '1-phase, 2-wire',
    acdc: 'AC',
    u: three ? String(Math.round(sup.u0 * Math.sqrt(3))) : String(sup.u0),
    u0: String(sup.u0),
    freq: String(sup.frequency),
    ipf: num(sup.pfc),
    ze: num(sup.ze),
    supplyBs: sup.fuseBs,
    supplyType: sup.fuseType,
    supplyRating: String(sup.fuseRating),
    polaritySupply: sup.polarityConfirmed ? 'Yes' : '',
    meansEarthing: tt ? 'Installation earth electrode' : "Distributor's facility",
    electrodeType: tt ? sup.electrodeType : '',
    electrodeRa: tt ? num(sup.electrodeRa, 1) : '',
    maxDemand: demand ? num(demand, 0) : '',
    maxDemandBasis: demand ? 'A (estimated after diversity)' : '',
    earthMaterial: 'Copper',
    earthCsa: String(sup.earthCsa),
    bondMaterial: 'Copper',
    bondCsa: String(sup.bondCsa),
    bondWater: sup.bondWater,
    bondGas: sup.bondGas,
    bondOil: sup.bondOil,
    bondSteel: sup.bondSteel,
    bondOther: sup.bondOther,
    mainLocation: main ? locationOf(p, main) : '',
    mainBs: main?.mainBs ?? '',
    mainPoles: main ? (main.phases === 3 ? '4' : '2') : '',
    mainRating: main ? String(main.mainRating) : '',
    mainVoltage: main ? (main.phases === 3 ? '400' : '230') : '',
    mainIdn: main?.mainType === 'rcd' ? String(main.mainIdn ?? '') : '',
    instMft: s.instruments.mft,
    instContinuity: s.instruments.continuity,
    instInsulation: s.instruments.insulation,
    instLoop: s.instruments.loop,
    instRcd: s.instruments.rcd,
    instElectrode: s.instruments.electrode,
    schedInspections: '1',
    schedTests: String(Math.max(1, p.boards.length)),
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
  return {
    dbRef: b ? `${b.name} — ${locationOf(p, b)}` : '',
    circuitRef: `${row.no}. ${c.name}`,
    devBs: row.bs,
    devType: row.type,
    devRating: row.rating,
    devKa: row.ka,
    rcdBs: c.rcd ? (c.ocpd.type === 'RCBO' ? 'BS EN 61009' : 'BS EN 61008') : '',
    rcdType: c.rcd ? c.rcdType : 'N/A',
    rcdIdn: row.rcdIdn,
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
    polarity: c.test.polarity === undefined ? '' : c.test.polarity ? 'Yes' : 'No',
    zs: row.zs,
    rcdMs: row.rcdMs,
    rcdBtn: c.rcd ? (c.test.rcdButton === undefined ? '' : c.test.rcdButton ? 'Yes' : 'No') : 'N/A',
    afddBtn: c.afdd ? (c.test.afddButton === undefined ? '' : c.test.afddButton ? 'Yes' : 'No') : 'N/A',
    ze: num(z.z),
  }
}

function tableSeeds(form: FormDef, p: Project): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (form.id === 'pat') {
    out[tblKey('items')] = p.assets
      .filter((a) => a.category === 'appliance')
      .map((a) => {
        const last = a.pat[0]
        return { tag: a.tag, desc: [a.name, a.make, a.model].filter(Boolean).join(' '), location: locationOf(p, a), cls: last?.cls ?? '', visual: last ? (last.visual ? '✓' : '✗') : '', earth: num(last?.earthOhm), ir: num(last?.irMOhm, 1), fuse: '', result: last ? (last.result === 'pass' ? 'Pass' : 'Fail') : '', notes: last?.note ?? '' }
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
    if (c) Object.assign(out, { circuitRef: `${circuitRef(p, c)}. ${c.name}`, devRating: `${c.ocpd.type} ${c.ocpd.curve}${c.ocpd.rating} A`, liveCsa: `${CABLE_TYPE[c.cable].short} ${c.csa} mm²` })
  }
  if (form.id === 'fire-install' || form.id === 'fire-commission' || form.id === 'fire-service') {
    const a = p.assets.find((x) => x.category === 'fire')
    if (a) Object.assign(out, { panel: [a.make, a.model].filter(Boolean).join(' ') || a.name, panelLocation: locationOf(p, a) })
  }
  return out
}

/** Everything the project can tell a form, for a new certificate or a refresh. */
export function autofill(form: FormDef, p: Project, s: Settings): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const common = commonValues(p, s)
  const ids = new Set<string>()
  for (const sec of form.sections) {
    if (sec.kind === 'fields') for (const f of sec.fields) ids.add(f.id)
    if (sec.kind === 'boards') out.boards = p.boards.map((b) => boardSchedule(p, b))
    if (sec.kind === 'observations') out.obs = projectObservations(p)
  }
  for (const [k, v] of Object.entries(common)) if (ids.has(k) && v !== '' && v !== undefined) out[k] = v
  for (const [k, v] of Object.entries(tableSeeds(form, p))) if (v !== '' && v !== undefined) out[k] = v
  if (form.id === 'eicr') {
    out.inspDateFrom = today()
    out.inspDateTo = today()
  }
  if (form.id === 'meiwc') out.dateCompleted = today()
  return out
}

export function newCertificate(formId: string, p: Project, s: Settings): Certificate {
  const form = FORM[formId]
  const now = new Date().toISOString()
  const data = autofill(form, p, s)
  // The first engineer signs by default; the date is today.
  const eng = s.engineers[0]
  for (const sec of form.sections)
    if (sec.kind === 'signatures')
      for (const r of sec.roles) {
        if (r.id === 'customer' || r.id === 'authoriser' || r.id === 'restored') continue
        if (eng) {
          data[sigKey(r.id, 'name')] = eng.name
          data[sigKey(r.id, 'position')] = eng.position
        }
        data[sigKey(r.id, 'date')] = today()
      }
  return { id: uid(), formId, number: `${form.prefix}-${String(s.certSeq).padStart(4, '0')}`, status: 'draft', created: now, updated: now, data }
}

export const assetCategoryLabel = (id: keyof typeof ASSET_CATEGORY) => ASSET_CATEGORY[id].label
