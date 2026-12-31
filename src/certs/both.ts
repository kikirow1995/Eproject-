// What a certificate and its job both say: who and where, the supply, the main switch, and what was found. It is typed once,
// on whichever of them is open. Where the job has nothing it takes what is typed on a certificate, and when the job changes,
// the certificates still being written that said the same go with it. One that says something else on purpose is left as it
// is, and one that has been issued is never touched. No forms are loaded for any of this.

import { produce } from 'immer'
import { reworkZs } from '../elec/readings'
import { splitAddress } from '../model/address'
import { certObservations } from '../model/notes'
import { addObservation } from '../model/ops'
import { setPremises } from '../model/site'
import { anySaid, boardSaid, saidOf, say, startOf, unsaid, unsay } from '../model/supply'
import type { Board, Certificate, Circuit, Earthing, ID, Observation, Project, Supply, SupplyBox } from '../model/types'
import { movedOn, readingsMark, takesCircuits } from './covers'
import { boardSays, circuitRow, circuitWords, jobSays, jobSums, mainBoard, minorWorksValues, obsRow, supplyOffer, zeAt } from './gives'
import { jobName } from './jobs'
import { mainBsOf } from './mainDevice'
import { FORM_NAME, isSheet } from './names'
import { blank, boards, isAdded, isCode, isExpectedIn, keepCode, markExpected, observations, str, type BoardSched, type ObsRow, type Row } from './schema'

// ───────── The boxes ─────────

interface Box {
  /** Which forms have it. (A test checks these against the forms.) */
  on: string
  /** What it is called where the job says something else. */
  label: string
  unit?: string
  /** What is written on the certificate, as the job would keep it. Nothing: it is not something the job can hold, such as N/A. */
  read?: (v: string) => unknown
  /** Put it on the job. False: there is not enough of it yet. Left out: the job gives this one, and never takes it. */
  put?: (p: Project, v: never, c: Certificate) => boolean | void
  /** Take it off the job again. */
  off?: (p: Project, c: Certificate) => void
  /** Whether the job has anything of its own there, where what a new job starts with is given as well. */
  has?: (p: Project, c: Certificate) => boolean
  /** Boxes that go on the job together. */
  with?: readonly string[]
}

const FULL = 'eic eicr'
/** Everything that has a client on it: all of them but a risk assessment. An extra sheet has only their name. */
const CLIENTS = Object.keys(FORM_NAME).filter((id) => id !== 'risk' && !isSheet(id)).join(' ')
const SHEETS = Object.keys(FORM_NAME).filter(isSheet).join(' ')
const BONDED = `${FULL} meiwc meiwc-many`
/** What a report by eye has of the origin as well. */
const SEEN = `${FULL} visual`
const NETWORK = 'ev pv sseg'

const words = (v: string) => (/^n\/?a$/i.test(v) ? undefined : v)
/** A figure, with its unit or without. */
export function figure(v: unknown): number | undefined {
  const m = /^(\d+(?:[.,]\d*)?|[.,]\d+)\s*(?:mm²|mm2|Ω|ohms?|kA|A|V|Hz|ms|mA)?$/i.exec(str(v).trim())
  return m ? Number(m[1].replace(',', '.')) : undefined
}
const above = (v: string) => (figure(v) ? figure(v) : undefined)
const yesNo = (v: string) => (v === 'Yes' ? true : v === 'No' ? false : undefined)

/** Three of the ticks were on to start with in jobs from long ago. Before anything else is said about such a supply, they are taken off. */
function fromNothing(s: Supply): void {
  if (!anySaid(s)) Object.assign(s, { polarityConfirmed: false, bondWater: false, bondGas: false })
}

/** A box of the supply that has a starting figure. */
const found = (k: SupplyBox, on: string, label: string, read: Box['read'], put: (s: Supply, v: never) => void, more: Partial<Box> = {}): Box => ({
  on,
  label,
  read,
  put: (p, v) => {
    fromNothing(p.supply)
    put(p.supply, v)
    say(p.supply, k)
    if (k === 'ze' || k === 'earthing') reworkZs(p)
  },
  off: (p) => {
    unsay(p.supply, k)
    if (k === 'ze' || k === 'earthing') reworkZs(p)
  },
  ...more,
})
const tick = (k: 'polarityConfirmed' | 'earthChecked' | 'bondChecked' | 'bondWater' | 'bondGas' | 'bondOil' | 'bondSteel', on: string, label: string): Box => ({
  on,
  label,
  read: yesNo,
  put: (p, v: boolean) => {
    fromNothing(p.supply)
    p.supply[k] = v
  },
  off: (p) => void (p.supply[k] = false),
})

const FUSE = ['supplyBs', 'supplyType', 'supplyRating']
/** The supplier's fuse is one thing with three boxes: the job is told once its standard and its rating are both there, and never fills in one from the other. */
const fuse = (label: string, unit?: string): Box => ({
  on: `${SEEN} ev`,
  label,
  unit,
  read: words,
  with: FUSE,
  put: (p, _v, c) => {
    const [bs, type, rating] = [str(c.data.supplyBs).trim(), str(c.data.supplyType).trim(), figure(c.data.supplyRating)]
    if (!bs || !words(bs) || !rating) return false
    fromNothing(p.supply)
    Object.assign(p.supply, { fuseBs: bs, fuseType: words(type) ?? '', fuseRating: rating })
    say(p.supply, 'fuse')
  },
  off: (p) => unsay(p.supply, 'fuse'),
})

const DEVICE: [RegExp, Board['mainType']][] = [[/6100[89]/, 'rcd'], [/60947-3/, 'switch'], [/60947-2/, 'mccb'], [/60898|3871/, 'mcb'], [/\b(88|1361|3036)\b/, 'fuse']]
const MAIN = ['mainBs', 'mainPoles', 'mainRating', 'mainFuse', 'mainIdn', 'mainDelay']
const mainSaid = (p: Project, c: Certificate) => {
  const b = mainBoard(p, c.covers)
  return !!b && boardSaid(b)
}
/**
 * The main switch of the board. While nobody has said what is on it, the board is told only once the certificate has the
 * standard and the rating, and says whether there is surge protection: all of that is taken as said together.
 */
const main = (label: string, unit: string | undefined, put: (b: Board, v: string) => void): Box => ({
  on: FULL,
  label,
  unit,
  read: words,
  has: mainSaid,
  put: (p, v: string, c) => {
    const b = mainBoard(p, c.covers)
    if (!b) return false
    if (boardSaid(b)) return put(b, v)
    const f = boards(c.data).find((x) => x.id === b.id)?.f
    const spd = f?.spdType?.trim()
    if (blank(c.data.mainBs) || !figure(c.data.mainRating) || !spd) return false
    for (const id of MAIN) {
      const x = str(c.data[id]).trim()
      if (x && words(x)) PUT_MAIN[id](b, x)
    }
    b.spd = spd !== 'N/A'
    if (b.spd) b.spdType = spd
    if (f?.spdStatus === 'Operational') b.spdOk = true
    b.said = true
  },
})
const PUT_MAIN: Record<string, (b: Board, v: string) => void> = {
  mainBs: (b, v) => {
    b.mainType = DEVICE.find(([re]) => re.test(v))?.[1] ?? b.mainType
    b.mainBs = v
  },
  mainPoles: (b, v) => void (b.mainPoles = figure(v)),
  mainRating: (b, v) => void (b.mainRating = figure(v) || b.mainRating),
  mainFuse: (b, v) => void (b.mainFuse = figure(v)),
  mainIdn: (b, v) => void (b.mainIdn = figure(v)),
  mainDelay: (b, v) => void (b.mainDelay = figure(v)),
}

const PHASES: Record<string, 1 | 3> = { '1-phase, 2-wire': 1, '3-phase, 4-wire': 3 }
const EARTHINGS = new Set<string>(['TN-S', 'TN-C-S (PME)', 'TN-C-S (PNB)', 'TT', 'TN-C', 'IT'] satisfies Earthing[])
const PREMISES = new Set<string>(['domestic', 'commercial', 'industrial', 'other'] satisfies Project['premises'][])
const HOW = new Set<string>(['Measurement', 'Enquiry', 'Calculation'] satisfies Supply['how'][])
const one = (list: ReadonlySet<string>, lower?: boolean) => (v: string) => (list.has(lower ? v.toLowerCase() : v) ? (lower ? v.toLowerCase() : v) : undefined)
const text = (on: string, label: string, put: (p: Project, v: string) => void): Box => ({ on, label, read: words, put, off: (p) => put(p, '') })
/** Given by the job, and never taken back from a certificate. */
const given = (on: string): Box => ({ on, label: '' })

/** On a Minor Works the box for Ze is for what was read at the board, Zdb, and never for the Ze of the supply. */
const isMinor = (c: Certificate) => c.formId === 'meiwc' || c.formId === 'meiwc-many'
/** The board a Minor Works certificate is about: the one its circuits are on. Where they are on more than one it is about none of them alone. */
const boardOf = (p: Project, c: Certificate) => {
  const ids = c.formId === 'meiwc' ? c.covers?.slice(0, 1) : isMinor(c) ? c.covers : undefined
  const on = new Set(ids?.map((id) => p.circuits.find((x) => x.id === id)?.boardId))
  return on.size === 1 ? p.boards.find((b) => on.has(b.id)) : undefined
}

export const SHARED: Record<string, Box> = {
  clientName: text(`${CLIENTS} ${SHEETS}`, 'Client', (p, v) => void (p.client.name = v)),
  clientPhone: text(CLIENTS, 'Telephone', (p, v) => void (p.client.phone = v)),
  clientEmail: text(CLIENTS, 'Email', (p, v) => void (p.client.email = v)),
  clientAddress: text(CLIENTS, 'Client address', (p, v) => void Object.assign(p.client, splitAddress(v))),
  siteAddress: text(`${CLIENTS} ${SHEETS} risk`, 'Address', (p, v) => {
    const a = splitAddress(v)
    p.siteAddress = a.address
    p.sitePostcode = a.postcode
  }),
  occupier: text('eicr', 'Occupier', (p, v) => void (p.occupier = v)),
  premises: { on: FULL, label: 'Premises', read: one(PREMISES, true), put: (p, v: Project['premises']) => setPremises(p, v) },
  jobRef: text('handover', 'Job reference', (p, v) => void (p.ref = v)),

  earthing: found('earthing', `${BONDED} visual ev`, 'Earthing', one(EARTHINGS), (s, v: Earthing) => void (s.earthing = v)),
  liveConductors: found('phases', FULL, 'Supply', (v) => PHASES[v], (s, v: 1 | 3) => void (s.phases = v), { has: (p) => saidOf(p.supply, 'phases') }),
  u0: { on: FULL, label: 'Voltage U0', unit: 'V', read: above, put: (p, v: number) => void (p.supply.u0 = v), off: (p) => void (p.supply.u0 = startOf('u0')), has: (p) => p.supply.u0 !== startOf('u0') },
  freq: { on: FULL, label: 'Frequency', unit: 'Hz', read: above, put: (p, v: number) => void (p.supply.frequency = v), off: (p) => void (p.supply.frequency = startOf('frequency')), has: (p) => p.supply.frequency !== startOf('frequency') },
  ipf: found('pfc', FULL, 'Ipf', figure, (s, v: number) => void (s.pfc = v), { unit: 'kA' }),
  ze: {
    on: BONDED,
    label: 'Ze',
    unit: 'Ω',
    read: figure,
    put: (p, v: number, c) => {
      const b = boardOf(p, c)
      if (b) {
        b.zdb = v
        return reworkZs(p, b.id)
      }
      if (isMinor(c)) return false
      fromNothing(p.supply)
      p.supply.ze = v
      say(p.supply, 'ze')
      reworkZs(p)
    },
    off: (p, c) => {
      const b = boardOf(p, c)
      if (b) delete b.zdb
      else if (!isMinor(c)) unsay(p.supply, 'ze')
      reworkZs(p, b?.id)
    },
  },
  zeHow: { on: FULL, label: 'Ze and Ipf obtained by', read: one(HOW), put: (p, v: Supply['how']) => void (p.supply.how = v), off: (p) => void delete p.supply.how },
  supplyBs: fuse('Main fuse'),
  supplyType: fuse('Fuse type'),
  supplyRating: fuse('Fuse rating', 'A'),
  polaritySupply: tick('polarityConfirmed', FULL, 'Supply polarity confirmed'),
  electrodeType: text(SEEN, 'Earth electrode', (p, v) => void (p.supply.electrodeType = v)),
  electrodeLocation: text(SEEN, 'Electrode location', (p, v) => (v ? void (p.supply.electrodeWhere = v) : void delete p.supply.electrodeWhere)),
  electrodeRa: {
    on: `${FULL} ev`,
    label: 'Electrode resistance',
    unit: 'Ω',
    read: figure,
    put: (p, v: number) => {
      p.supply.electrodeRa = v
      reworkZs(p)
    },
    off: (p) => {
      delete p.supply.electrodeRa
      reworkZs(p)
    },
  },
  earthCsa: found('earthCsa', BONDED, 'Earthing conductor', above, (s, v: number) => void (s.earthCsa = v), { unit: 'mm²' }),
  earthVerified: tick('earthChecked', FULL, 'Earthing conductor verified'),
  bondCsa: found('bondCsa', BONDED, 'Main bonding', above, (s, v: number) => void (s.bondCsa = v), { unit: 'mm²' }),
  bondVerified: tick('bondChecked', FULL, 'Bonding verified'),
  bondWater: tick('bondWater', `${BONDED} visual`, 'Water bonded'),
  bondGas: tick('bondGas', `${BONDED} visual`, 'Gas bonded'),
  bondOil: tick('bondOil', `${BONDED} visual`, 'Oil bonded'),
  bondSteel: tick('bondSteel', BONDED, 'Steel bonded'),
  bondOther: text(`${BONDED} visual`, 'Also bonded', (p, v) => void (p.supply.bondOther = v)),
  dno: text(NETWORK, 'Network operator', (p, v) => void (p.supply.dno = v)),
  mpan: text(NETWORK, 'Supply number', (p, v) => void (p.supply.mpan = v)),
  mainBs: main('Main switch', undefined, PUT_MAIN.mainBs),
  mainPoles: main('Main switch poles', undefined, PUT_MAIN.mainPoles),
  mainRating: main('Main switch rating', 'A', PUT_MAIN.mainRating),
  mainFuse: main('Main switch fuse or setting', 'A', PUT_MAIN.mainFuse),
  mainIdn: main('Main switch RCD', 'mA', PUT_MAIN.mainIdn),
  mainDelay: main('Main switch time delay', 'ms', PUT_MAIN.mainDelay),

  acdc: given(FULL),
  u: given(FULL),
  meansEarthing: given(SEEN),
  earthMaterial: given(FULL),
  bondMaterial: given(FULL),
  mainVoltage: given(FULL),
  mainRcdType: given(FULL),
  // not known to the job, but it is known where there is nothing for them to be of
  electrodeMethod: given(FULL),
  mainType: given(FULL),
  mainKa: given(FULL),
  mainRcdKa: given(FULL),
  // these have to be worked out: see jobSums
  maxDemand: given(`${FULL} ev`),
  maxDemandBasis: given(FULL),
  mainLocation: given(FULL),
  mainTime: given(FULL),
}

const boxesOn = new Map<string, string[]>()
/** The shared boxes a form has. */
export function sharedOn(formId: string): string[] {
  let list = boxesOn.get(formId)
  if (!list) boxesOn.set(formId, (list = Object.keys(SHARED).filter((k) => SHARED[k].on.split(' ').includes(formId))))
  return list
}

// ───────── Alike, and not ─────────

const none = (v: unknown) => v === false || blank(v)
const plain = (v: unknown) => str(v).toLowerCase().replace(/[\s,]+/g, '')
/** Whether two boxes say the same: capitals, spaces, commas and the end of a line are not a difference, nor is 0.30 from 0.3. */
export function alike(a: unknown, b: unknown): boolean {
  if (none(a) || none(b)) return none(a) && none(b)
  if (plain(a) === plain(b)) return true
  const [x, y] = [figure(a), figure(b)]
  return x !== undefined && x === y
}

/** What the job says for the boxes this certificate shares with it. */
function says(p: Project, c: Certificate): Record<string, unknown> {
  const all = jobSays(p, c.formId, c.covers)
  const at = boardOf(p, c)
  return isMinor(c) ? { ...all, ze: at ? zeAt(p, at) : '' } : all
}

const readBox = (id: string, v: unknown): unknown => (none(v) ? undefined : SHARED[id].read?.(str(v).trim()))
const has = (p: Project, c: Certificate, id: string, job: Record<string, unknown>) => !none(job[id]) && (SHARED[id].has?.(p, c) ?? true) && str(job[id]) !== 'N/A'

/** What the job gives is kept with the certificate, so that a box changed there can be told from one typed over here. */
function keepGot(c: Certificate, id: string, v: unknown): void {
  const got = c.pulled?.got
  if (!got) return
  if (none(v)) delete got[id]
  else got[id] = v
}

// ───────── From a certificate to its job ─────────

/** These boxes of the certificate are the job's too. */
function putAll(p: Project, c: Certificate, ids: readonly string[]): string[] {
  const done = new Set<string>()
  for (const id of ids) {
    const v = readBox(id, c.data[id])
    if (v === undefined || SHARED[id].put?.(p, v as never, c) === false) continue
    for (const x of SHARED[id].with ?? [id]) done.add(x)
    // all that was said about a board that nobody had said anything about
    if (MAIN.includes(id)) for (const x of MAIN) if (!none(c.data[x])) done.add(x)
  }
  if (done.size) {
    c.gave = [...new Set([...(c.gave ?? []), ...done])]
    if (c.apart) c.apart = c.apart.filter((x) => !done.has(x))
    const now = says(p, c)
    for (const id of done) keepGot(c, id, now[id])
  }
  return [...done]
}

// ── what was found ──

/** The forms whose observations are what was found on the one visit: they stay on the certificate, and are not the job's. (A test checks these against the forms.) */
export const FOUND_THERE: ReadonlySet<string> = new Set(['visual', 'fire-service', 'sheet-observations'])
/** Marks an observation as one that came from this certificate, among the boxes that did. */
const mineObs = (oid: ID) => `obs:${oid}`
/** The observations that were written on this certificate, by the job's names for them. */
export const writtenOn = (c: Certificate): Set<ID> => new Set((c.gave ?? []).flatMap((x) => (x.startsWith('obs:') ? [x.slice(4)] : [])))
/** An item added to one report by hand is on that report alone. */
const itemOf = (o: Pick<ObsRow, 'item'>): string => (isAdded(o.item) ? '' : o.item)

const OBS_PARTS = ['code', 'text', 'where', 'circuit', 'item'] as const
/** Put one part of an observation on the job's own. */
function putPart(p: Project, x: Observation, k: (typeof OBS_PARTS)[number], v: string): void {
  if (k === 'code') x.code = isCode(v) ? v : ''
  else if (k === 'text') x.text = v
  else if (k === 'where') x.where = v
  else if (k === 'item') {
    if (v) x.item = v
    else delete x.item
  } else {
    const c = v ? p.circuits.find((y) => circuitWords(p, y) === v) : undefined
    if (c) x.circuitId = c.id
    else delete x.circuitId
  }
}

/**
 * An observation written on a certificate is the job's as well, from the moment it is there, so that a photo can go with it.
 * What is changed on one is changed on the other, unless they had already been worded differently. One taken off the
 * certificate it was written on goes from the job, unless it is on another by then.
 */
function followObs(p: Project, was: readonly ObsRow[], c: Certificate): void {
  const list = observations(c.data)
  if (list === was) return
  const old = new Map(was.flatMap((o) => (o.oid ? [[o.oid, o] as const] : [])))
  const on = new Set(list.map((o) => o.oid))
  for (const o of list) {
    const b = o.oid ? old.get(o.oid) : undefined
    const x = o.oid ? p.observations.find((y) => y.id === o.oid) : undefined
    if (x && b) {
      const says = obsRow(p, x)
      for (const k of OBS_PARTS) {
        const [from, to] = [str(k === 'item' ? itemOf(b) : b[k]), str(k === 'item' ? itemOf(o) : o[k])]
        if (from !== to && str(says[k]) === from) putPart(p, x, k, to)
      }
    } else if (!o.oid) {
      const same = o.text.trim() ? p.observations.find((y) => !on.has(y.id) && !y.resolved && y.text.trim() === o.text.trim()) : undefined
      // one on an amendment may have been dealt with since the certificate it stands in for went out
      const dealt = !!c.replaces && certObservations(p).some((y) => y.c.id === c.replaces && y.done && y.o.text === o.text)
      const made = same ?? addObservation(p, { code: isCode(o.code) ? o.code : '', text: o.text, where: o.where, resolved: dealt })
      if (!same) {
        if (o.circuit) putPart(p, made, 'circuit', o.circuit)
        if (itemOf(o)) made.item = itemOf(o)
        c.gave = [...(c.gave ?? []), mineObs(made.id)]
      }
      o.oid = made.id
      on.add(made.id)
    }
  }
  const mine = new Set(c.gave)
  for (const oid of old.keys()) {
    if (on.has(oid) || !mine.has(mineObs(oid))) continue
    c.gave = c.gave?.filter((x) => x !== mineObs(oid))
    if (!onAnother(p, c, oid)) p.observations = p.observations.filter((x) => x.id !== oid)
  }
}
const onAnother = (p: Project, c: Certificate, oid: ID) => p.certificates.some((x) => x.id !== c.id && Array.isArray(x.data.obs) && observations(x.data).some((o) => o.oid === oid))

/** Taking a certificate that is still being written off the job takes along the observations that were written on it, and nowhere else. */
export function dropFound(p: Project, c: Certificate): void {
  if (c.status === 'issued') return
  const gone = new Set([...writtenOn(c)].filter((oid) => !onAnother(p, c, oid)))
  if (gone.size) p.observations = p.observations.filter((o) => !gone.has(o.id))
}

/**
 * The certificate was never this job's: what the job only knew from it goes again, where the job still says the same. A job
 * with nothing else to it keeps who and where, as it has no other name to go by.
 */
export function giveUp(p: Project, c: Certificate): void {
  const bare = !!p.only && !p.certificates.some((x) => x.id !== c.id)
  const auto = !!p.only && p.name === jobName(p.client.name, p.siteAddress)
  const job = says(p, c)
  for (const id of c.gave ?? []) {
    const b = SHARED[id]
    if (b?.off && !(bare && WHOSE.has(id)) && alike(job[id], c.data[id])) b.off(p, c)
  }
  if (auto) p.name = jobName(p.client.name, p.siteAddress)
}
/** Whose job it is, and where. */
export const WHOSE = new Set(['clientName', 'clientPhone', 'clientEmail', 'clientAddress', 'siteAddress', 'occupier', 'jobRef'])

/**
 * After a change to a certificate, the job takes what it had nothing for, and goes on taking it while it is being typed. A
 * job that says something of its own is left alone, but for one with nothing drawn and no other certificate: who and where
 * that is comes from here. Says whether any box went on the job.
 */
export function followCert(p: Project, before: Readonly<Record<string, unknown>>, c: Certificate): boolean {
  if (c.file || c.from) return false
  if (c.data.obs && !FOUND_THERE.has(c.formId)) followObs(p, observations(before), c)
  const alone = !!p.only && !p.certificates.some((x) => x.id !== c.id)
  const changed = sharedOn(c.formId).filter((id) => SHARED[id].put && str(before[id]) !== str(c.data[id]))
  // a board nobody has said anything about is told once the last of what is wanted is there, and that may be on its schedule
  const main = mainBoard(p, c.covers)
  if (main && !boardSaid(main) && sharedOn(c.formId).includes('mainBs') && !changed.includes('mainBs') && !none(c.data.mainBs)) changed.push('mainBs')
  if (!changed.length) return false
  const auto = !!p.only && p.name === jobName(p.client.name, p.siteAddress)
  const job = says(p, c)
  const put: string[] = []
  let off = false
  for (const id of changed) {
    if (!has(p, c, id, job)) {
      put.push(id)
      continue
    }
    if (!(alone || c.gave?.includes(id)) || !alike(job[id], before[id])) continue
    if (readBox(id, c.data[id]) !== undefined) put.push(id)
    else if (SHARED[id].off) {
      // it is not known after all, or is something the job has no way to say
      SHARED[id].off!(p, c)
      const gone = new Set(SHARED[id].with ?? [id])
      c.gave = c.gave?.filter((x) => !gone.has(x))
      for (const x of gone) keepGot(c, x, undefined)
      off = true
    }
  }
  const done = putAll(p, c, put).length > 0 || off
  if (auto) p.name = jobName(p.client.name, p.siteAddress)
  return done
}

/** What a certificate says goes on the job as it is issued, wherever the job still has nothing. */
export function tellJob(p: Project, c: Certificate): void {
  const upToDate = !!c.pulled && takesCircuits(c.formId) && !movedOn(p, c)
  followCert(p, {}, c)
  if (upToDate) c.pulled!.mark = readingsMark(p, c.covers, c.formId)
}

// ───────── Where they say something different ─────────

export interface Differs {
  id: string
  label: string
  /** What the job says, as it is read out. */
  text: string
}

/** The boxes where the job says something else than this certificate, but for the ones left like that on purpose. */
export function differs(p: Project, c: Certificate): Differs[] {
  if (c.file || c.from) return []
  const job = says(p, c)
  return sharedOn(c.formId).flatMap((id) => {
    const b = SHARED[id]
    const cur = c.data[id]
    if (!b.put || none(cur) || c.apart?.includes(id) || !has(p, c, id, job) || alike(cur, job[id]) || readBox(id, cur) === undefined) return []
    const text = str(job[id]).replace(/\s*\n\s*/g, ', ')
    return [{ id, label: id === 'ze' && isMinor(c) ? 'Zdb' : b.label, text: b.unit && figure(text) !== undefined ? `${text} ${b.unit}` : text }]
  })
}

/** The certificate is right: these go on the job. */
export const putOnJob = (p: Project, c: Certificate, ids: readonly string[]): boolean => putAll(p, c, ids).length > 0

/** The job is right: the certificate takes these from it. */
export function takeFromJob(p: Project, c: Certificate, take: readonly string[]): void {
  const job = says(p, c)
  // the telephone and the email of another client are not this one's, nor is whoever lives at another address, though the job has none to put in their place
  const along = [...(take.includes('clientName') ? ['clientPhone', 'clientEmail'] : []), ...(take.includes('siteAddress') ? ['occupier'] : [])]
  const ids = [...new Set([...take, ...along.filter((id) => sharedOn(c.formId).includes(id) && !c.apart?.includes(id))])]
  for (const id of ids) {
    c.data[id] = job[id]
    keepGot(c, id, job[id])
  }
  c.gave = c.gave?.filter((x) => !ids.includes(x))
}

/** They are meant to be different, and that is not said again. */
export function leaveApart(c: Certificate, ids: readonly string[]): void {
  c.apart = [...new Set([...(c.apart ?? []), ...ids])]
}

// ───────── What nobody has said yet ─────────

/** The box of a certificate for each thing about the supply that a job starts with. */
export const FORM_BOX: Partial<Record<SupplyBox, string>> = { earthing: 'earthing', phases: 'liveConductors', ze: 'ze', pfc: 'ipf', fuse: 'supplyBs', earthCsa: 'earthCsa', bondCsa: 'bondCsa' }

const DEVICE_NAME: Record<Board['mainType'], string> = { switch: 'main switch', rcd: 'RCD main switch', mcb: 'main MCB', mccb: 'main MCCB', fuse: 'main fuse' }

export interface Unsaid {
  supply: SupplyBox[]
  boards: ID[]
  /** All of it, as it would be put down. */
  text: string[]
}

/** A figure stays on one line with what it is in, and so does TN-C-S. */
const together = (v: string) => v.replace(/ (?=(?:Ω|kA|A|mm²)(?:$|[,;]))/g, '\u00a0').replace(/TN-C-S/g, 'TN\u2011C\u2011S')

/** What this certificate has empty boxes for that the job only has starting figures for: the supply, and the main switch and surge protection of its boards. */
export function unsaidFor(p: Project, c: Certificate): Unsaid {
  const on = sharedOn(c.formId)
  const offer = supplyOffer(p)
  const words: Partial<Record<SupplyBox, string>> = {
    earthing: str(offer.earthing),
    ze: `Ze ${str(offer.ze)} Ω`,
    pfc: `Ipf ${str(offer.ipf)} kA`,
    fuse: `main fuse ${[offer.supplyBs, offer.supplyType].map(str).filter(Boolean).join(' ')} ${str(offer.supplyRating)} A`,
    earthCsa: `earthing conductor ${str(offer.earthCsa)} mm²`,
    bondCsa: `main bonding ${str(offer.bondCsa)} mm²`,
  }
  // how many phases there are is on the certificate already: it is said along with the rest, and is nothing to ask about by itself.
  // The Ze a job starts with is for a supplier's earth, and says nothing about a rod in the ground
  const supply = unsaid(p.supply).filter((k) => words[k] && on.includes(FORM_BOX[k]!) && blank(c.data[FORM_BOX[k]!]) && !(k === 'ze' && (p.supply.earthing === 'TT' || isMinor(c))))
  const mine = new Set(boards(c.data).map((b) => b.id))
  const main = on.includes('mainBs') ? mainBoard(p, c.covers)?.id : undefined
  const list = p.boards.filter((b) => !boardSaid(b) && (mine.has(b.id) || b.id === main))
  return {
    supply,
    boards: list.map((b) => b.id),
    text: [...supply.map((k) => words[k]!), ...list.map((b) => `${b.name}: ${DEVICE_NAME[b.mainType]} ${mainBsOf(b)} ${b.mainRating} A, ${b.spd ? `surge protection ${b.spdType}` : 'no surge protection'}`)].map(together),
  }
}

/** That is what is there: it is said on the job, and the certificates that were waiting for it take it from there. */
export function sayAll(p: Project, u: Pick<Unsaid, 'supply' | 'boards'>): void {
  if (u.supply.length) {
    fromNothing(p.supply)
    say(p.supply, ...u.supply, 'phases')
  }
  for (const b of p.boards) if (u.boards.includes(b.id)) b.said = true
}

// ───────── From the job to the certificates being written ─────────

const WHO = ['client', 'siteAddress', 'sitePostcode', 'occupier', 'premises', 'ref'] as const
/** What the head of a board's schedule goes by. */
const OF_BOARD: (keyof Board)[] = ['name', 'kind', 'fedBy', 'levelId', 'phases', 'mainType', 'mainRating', 'mainBs', 'mainIdn', 'mainRcdType', 'mainDelay', 'mainPoles', 'mainFuse', 'zdb', 'ipf', 'spd', 'spdType', 'spdOk', 'polarity', 'phaseSeq', 'said']

const beingWritten = (c: Certificate) => c.status !== 'issued' && !c.file
const byId = <T extends { id: ID }>(list: readonly T[]) => new Map(list.map((x) => [x.id, x]))

/** The same circuit, but for a Zs worked out again from another Ze. */
function onlyZs(a: Circuit, b: Circuit): boolean {
  if (a === b) return true
  if (!a.test.zsCalc && !b.test.zsCalc) return false
  const rest = (c: Circuit) => JSON.stringify({ ...c, test: { ...c.test, zs: 0, zsCalc: true, remarks: '', date: '', expected: c.test.expected?.filter((k) => k !== 'zs') } })
  return rest(a) === rest(b)
}

/**
 * The job as it was, with who, where, the supply and the boards as they are now. What else has been done to it (a circuit
 * added, a reading taken) is for whoever is writing the certificate to bring over, and is told apart by this.
 */
function between(was: Project, now: Project): Project {
  const [nc, nb] = [byId(now.circuits), byId(now.boards)]
  const same = was.circuits === now.circuits
  const circuits = same ? was.circuits : was.circuits.map((c) => { const n = nc.get(c.id); return n && onlyZs(c, n) ? n : c })
  const list = was.boards === now.boards ? was.boards : was.boards.map((b) => { const n = nb.get(b.id); return n && n.kind === b.kind && n.fedBy === b.fedBy ? n : b })
  const all = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x, i) => x === b[i])
  if (was.points === now.points && was.observations === now.observations && was.buildings === now.buildings && all(circuits, now.circuits) && all(list, now.boards)) return now
  return Object.freeze({ ...was, ...Object.fromEntries(WHO.map((k) => [k, now[k]])), supply: now.supply, boards: list, circuits })
}

/** That, with the observations as this certificate has them by now: what else has been found since is for whoever is writing it. */
function withFound(mid: Project, was: Project, now: Project, c: Certificate): Project {
  if (now.observations === was.observations || mid === now) return mid
  const old = byId(was.observations)
  const mine = new Map(observations(c.data).flatMap((o) => (o.oid ? [[o.oid, o] as const] : [])))
  const list = now.observations.flatMap((o) => {
    const b = old.get(o.id)
    const m = mine.get(o.id)
    if (b === o) return [o]
    if (m && !!b?.resolved === o.resolved && sameFound(m, obsRow(now, o))) return [o]
    return b ? [b] : []
  })
  const there = new Set(now.observations.map((o) => o.id))
  for (const b of was.observations) if (!there.has(b.id) && mine.has(b.id)) list.push(b)
  return Object.freeze({ ...mid, observations: list.length === now.observations.length && list.every((o, i) => o === now.observations[i]) ? now.observations : list })
}
const sameFound = (a: ObsRow, b: ObsRow) => a.code === b.code && a.text === b.text && a.where === b.where && itemOf(a) === itemOf(b)

/**
 * The certificates still being written follow the job: a box that says what the job said before says what it says now. So does
 * an empty one the job had nothing for, unless it is on an amendment, which holds what went out but for what is changed on it.
 * One that says something else stays as it is. Gives back the job, the same one where nothing followed.
 */
export function draftsFollow(now: Project, was: Project): Project {
  if (!now.certificates.some(beingWritten)) return now
  const who = WHO.some((k) => now[k] !== was[k])
  const supply = now.supply !== was.supply
  const old = byId(was.boards)
  const heads = now.boards !== was.boards && now.boards.some((b) => { const o = old.get(b.id); return !!o && o !== b && OF_BOARD.some((k) => o[k] !== b[k]) })
  const found = now.observations !== was.observations
  if (!who && !supply && !heads && !found) return now
  const mid = between(was, now)
  // the rows of a schedule only change with the supply or a board: with what limits a Zs, and with an RCD that everything is behind
  const deep = supply || heads
  const twice = <T,>(f: (p: Project) => T): [T, T] => [f(was), f(mid)]
  const sums = new Map<string, [Record<string, unknown>, Record<string, unknown>]>()
  const sumsOn = (c: Certificate) => {
    const of = [c.formId, ...(c.covers ?? [])].join()
    return sums.get(of) ?? sums.set(of, twice((p) => jobSums(p, c.formId, c.covers))).get(of)!
  }

  return produce(now, (d) => {
    for (const c of d.certificates) {
      if (!beingWritten(c)) continue
      /** Whether a box goes with the job: it says what the job said, or there was nothing for it. */
      const goes = (cur: unknown, before: unknown, reading = true) => (none(cur) ? !c.rev && cur !== false && (none(before) || (reading && !!c.pulled?.afresh)) : alike(cur, before))

      // ── boxes ──
      const [a, b] = twice((p) => says(p, c))
      const cid = deep && c.formId === 'meiwc' ? c.covers?.[0] : undefined
      const shared = sharedOn(c.formId)
      if (deep && shared.includes('maxDemand')) sumsOn(c).forEach((v, i) => Object.assign(i ? b : a, v))
      if (cid) twice((p) => minorWorksValues(p, cid)).forEach((v, i) => Object.assign(i ? b : a, v))
      for (const id of [...shared, ...(cid ? Object.keys(b).filter((k) => !(k in SHARED) && k !== 'exp') : [])]) {
        if (str(a[id]) === str(b[id])) continue
        const cur = c.data[id]
        if (!none(cur) && str(cur).trim() === str(b[id])) {
          keepGot(c, id, b[id])
          continue
        }
        if (!goes(cur, a[id])) continue
        if (none(b[id])) delete c.data[id]
        else c.data[id] = b[id]
        if (cid && c.data.exp) markExpected(c.data, id, isExpectedIn(b, id))
        keepGot(c, id, b[id])
        if (c.gave) c.gave = c.gave.filter((x) => x !== id)
      }

      // ── its boards, and what in their circuits goes by the supply ──
      if (deep && c.data.boards) {
        const got = new Map(((c.pulled?.got?.boards as BoardSched[] | undefined) ?? []).map((x) => [x.id, x]))
        const [wb, mb] = twice((p) => byId(p.boards))
        const [wc, mc] = twice((p) => byId(p.circuits))
        const list = boards(c.data).filter((s) => wb.has(s.id) && mb.has(s.id))
        const rowsOf = (p: Project, m: Map<ID, Circuit>) => new Map(list.flatMap((s) => s.circuits.flatMap((r) => (r.cid && wc.has(r.cid) && mc.has(r.cid) ? [[r.cid, circuitRow(p, m.get(r.cid)!)] as const] : []))))
        // each job worked out once, and not turn and turn about
        const [ra, rb] = [rowsOf(was, wc), rowsOf(mid, mc)]
        const cells = (to: Row, x: Row, y: Row, had: Row | undefined, isRow?: boolean) => {
          for (const k of Object.keys(y)) {
            if (k === 'cid' || k === 'exp' || k === 'tested' || (x[k] ?? '') === y[k]) continue
            // a reading left off to be taken again is not filled in from the last visit by a sum
            if (goes(to[k], x[k], !isRow)) {
              to[k] = y[k]
              if (isRow) markExpected(to, k, !blank(y[k]) && isExpectedIn(y, k))
            } else if ((to[k] ?? '').trim() !== y[k]) continue
            if (!had) continue
            if (blank(y[k])) delete had[k]
            else had[k] = y[k]
          }
        }
        for (const s of list) {
          const g = got.get(s.id)
          cells(s.f, boardSays(was, wb.get(s.id)!), boardSays(mid, mb.get(s.id)!), g?.f)
          for (const r of s.circuits) if (r.cid && ra.has(r.cid)) cells(r, ra.get(r.cid)!, rb.get(r.cid)!, g?.circuits.find((x) => x.cid === r.cid), true)
        }
      }

      // ── what was found: worded on the job as it was here, it goes on being the same ──
      if (found && c.data.obs) {
        const [wo, no] = [byId(was.observations), byId(now.observations)]
        const touched = new Set<string>()
        const kept = observations(c.data).filter((o) => {
          const b = o.oid ? wo.get(o.oid) : undefined
          const n = o.oid ? no.get(o.oid) : undefined
          if (!b || b === n) return true
          const said = obsRow(was, b)
          if (!n) {
            // taken off the job, it is off the report as well: but not where the drawing it was on went
            const drawn = !b.levelId || now.buildings.some((x) => x.levels.some((l) => l.id === b.levelId))
            if (!drawn || !sameFound(o, said)) return true
            touched.add(o.item)
            return false
          }
          const says = obsRow(now, n)
          for (const k of OBS_PARTS) {
            if (str(said[k]) === str(says[k]) || str(o[k]) !== str(said[k])) continue
            if (k === 'item' || k === 'code') touched.add(o.item).add(says.item)
            if (k === 'circuit' && !says.circuit) delete o.circuit
            else o[k] = str(says[k])
          }
          return true
        })
        if (kept.length < observations(c.data).length) c.data.obs = kept
        for (const item of touched) keepCode(c.data, item)
      }

      // what it was filled from has not moved on: it has gone with it
      if (c.pulled && takesCircuits(c.formId) && !movedOn(was, c)) c.pulled.mark = readingsMark(c.formId === 'eicr' ? withFound(mid, was, now, c) : mid, c.covers, c.formId)
    }
  })
}
