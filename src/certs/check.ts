// The check before issue: what is missing from a certificate, and what on it does not agree with itself or looks out of place.
// What a certificate cannot be without has to be there before it can be issued. Everything else can be answered for by whoever
// was there: it is right as it is, with their name and the day beside it, and a reason where a figure is over its limit.

import { IR_MIN_MOHM, maxZsRcd, MEASURED_ZS_FACTOR, OPEN_OHMS, RCD_MAX_MS, RCD_S_MAX_MS } from '../elec/bs7671'
import { calcAll, rcdOf } from '../elec/calc'
import { oddReadings, readingMark } from '../elec/odd'
import { findings } from '../elec/readings'
import { inOneLine, isSamePlace } from '../model/address'
import { holds, markOf, standing } from '../model/checked'
import { today as localToday } from '../model/ops'
import type { Basis, Certificate, Checked, Project, ReadingKey, Settings } from '../model/types'
import { TO_PUT_RIGHT } from './autofill'
import { unsaid, wholeBoard } from './boardAsks'
import { alike, FORM_BOX, unsaidFor, WHOSE, type Unsaid } from './both'
import { movedOn, readingsMark, takesCircuits } from './covers'
import { boxesIn, wayWords, withBoxes } from './device'
import { dayInFull, verdictOf } from './front'
import { jobSays, supplyOffer, supplyState } from './gives'
import { dayTested, ranOut } from './listed'
import { lineOn } from './line'
import { asksLeft } from './lists'
import { boardIs, boxesOn, boxKey, itemSaid, jobKey, lineKey, lineOf, linesOfJob, looks, minorLine, placed, short, type Look } from './looks'
import { newCounts, newOnLists } from './merge'
import { isSheet, REMEDIAL_DONE } from './names'
import { certNo, duplicateNumbers, isDuplicate } from './numbering'
import { allItems, askKey, blank, boards, chkKey, codedSchedule, codeFor, EXPECTED_MARK, expectedIn, isAdded, isCode, isSpare, itemLabel, mayBeUnsigned, observations, partsOn, reading, rolesOn, rows, rowsOf, saidRows, sigKey, str, tblKey, untested, type FieldDef, type FormDef, type ObsRow, type Row } from './schema'
import { onceDone } from './tables'

export interface CheckRow {
  /** 'info' is only good to know: it is never counted, and nothing waits for it. */
  level: 'error' | 'warn' | 'info'
  text: string
  /** Which rule it is, and what it is known by for as long as it is about the same thing, whatever its words and figures come to. */
  code: string
  key: string
  /** Where to go to put it right: the section, and the box in it (the editor marks boxes with the same names). */
  section: string
  field?: string
  /** A remedy in one tap: boxes to fill, and what with. `alone`: it is a finding, so it is never done along with the others. */
  fix?: { label: string; values: Record<string, unknown>; alone?: boolean; /** What it fills and with what, for a list of several. */ says?: string }
  /** Opens the pull from the project rather than a box. */
  pull?: boolean
  /** What the job has never been told is there: one press says so on the job, and fills the boxes here. */
  say?: Unsaid
  /** Somebody can say that it is right as it is. What a certificate cannot be without is never so. */
  can?: boolean
  /** What it goes by, where that is not the figures in its words: see checked.ts. */
  mark?: Basis
  /** What it is about, where its words begin with that: "House, circuit 3 Sockets". */
  about?: string
  /** The regulation it comes from, or the table. */
  reg?: string
  /** The job has the same thing to say of the same circuit: what has been said to that is kept there, and holds in both places. */
  job?: boolean
  /** A figure over its limit, which a report may well go out with. On the job it is to be put right until somebody says why it is not, so that is asked here as well. */
  over?: boolean
  /** It is about what is still to be done to the certificate, and not about what it says. */
  gap?: boolean
  /** The same thing of several circuits, or of several lines, said once: each of them is answered for by itself. */
  each?: CheckRow[]
  /** What somebody said to it. On one that is asked about again, it is what was said before it changed. */
  was?: Checked
}

/** What has not been said of a board, in a few words: what goes with one of them is not said beside it. */
const BOARD_SAYS: Record<string, string> = { suppliedFrom: 'supply source', location: 'location', ocpdBs: 'supply device', rcdType: 'board RCD', rcdIdn: 'rating of the board RCD', spdType: 'surge device' }

/** Boxes a form cannot go out without, and ones it should not. The rest of the forms fall back on a short general list. */
const NEED: Record<string, { must: string[]; should: string[] }> = {
  eic: { must: ['siteAddress', 'workType', 'extent'], should: ['clientName', 'existingComments', 'departures', 'nextInspection', 'zeHow', 'maxDemand', 'mainLocation', 'mainBs', 'mainPoles', 'mainRating'] },
  eicr: { must: ['siteAddress', 'extent'], should: ['clientName', 'reason', 'inspDateFrom', 'agreedLimitations', 'agreedWith', 'operationalLimitations', 'generalCondition', 'nextInspectionDate', 'nextReason', 'zeHow', 'maxDemand', 'mainLocation', 'mainBs', 'mainPoles', 'mainRating'] },
  meiwc: { must: ['siteAddress', 'extent'], should: ['clientName', 'dateCompleted', 'earthingAdequate', 'dbRef', 'circuitRef', 'devBs', 'devRating', 'liveCsa', 'cpcCsa'] },
  remedial: { must: ['siteAddress', 'reportNo', 'remedialResult'], should: ['clientName', 'reportDate'] },
}
const GENERAL = { must: ['siteAddress'], should: ['clientName', 'extent', 'circuitRef', 'dangerWhat', 'dangerAction', 'visitDate', 'isoDate', 'raDate', 'jobDate', 'dangerDate'] }

/** Whether this form cannot go out without what is in a box, or is asked about it first. */
export function needOf(form: Pick<FormDef, 'id'>, f: Pick<FieldDef, 'id' | 'need'>): FieldDef['need'] {
  const list = NEED[form.id] ?? GENERAL
  return list.must.includes(f.id) ? 'must' : (f.need ?? (list.should.includes(f.id) ? 'should' : undefined))
}

/** What this form cannot go out without, and what is asked about first: what is said of its boxes themselves, with the lists above for those that say nothing. */
function needOn(form: FormDef, where: ReadonlyMap<string, { def: FieldDef }>): { must: string[]; should: string[] } {
  const said = (how: FieldDef['need']) => [...where].flatMap(([id, { def }]) => (def.need === how ? [id] : []))
  const [must, should] = [said('must'), said('should')]
  const list = NEED[form.id] ?? GENERAL
  return { must: [...new Set([...list.must, ...must])], should: [...new Set([...list.should.filter((id) => !must.includes(id)), ...should.filter((id) => !list.must.includes(id))])] }
}

const list = (words: string[], and = 'and') => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} ${and} ${words[words.length - 1]}`)
const n2 = (v: number) => String(Number(v.toFixed(2)))

/**
 * What to make of a measured Zs against the most the device allows. The figure
 * on the schedule is for a circuit at its working temperature; a reading taken
 * on a cold one should come to no more than four fifths of it, as on the Test
 * tab. Over the full figure, an RCD may still be what disconnects.
 */
export function zsVerdict(zs: unknown, max: unknown, idn: unknown): { code: 'zs' | 'zs-rcd' | 'zs-open'; bad: boolean; text: string } | undefined {
  const v = reading(zs)
  const m = reading(max)
  if (offScale(zs)) return { code: 'zs-open', bad: true, text: 'Zs reads as an open circuit.' }
  if (v === undefined || m === undefined) return undefined
  const i = reading(idn)
  if (v > m) {
    if (i && v <= maxZsRcd(i)) return { code: 'zs-rcd', bad: false, text: `Zs ${str(zs)} Ω is above the ${str(max)} Ω this device allows, so the circuit relies on its ${i} mA RCD to disconnect. Say so in the remarks.` }
    return { code: 'zs', bad: true, text: `Zs ${str(zs)} Ω is above the maximum of ${str(max)} Ω.` }
  }
  if (v > Math.round(m * MEASURED_ZS_FACTOR * 100) / 100 && !(i && m >= maxZsRcd(i))) return { code: 'zs', bad: false, text: `Zs ${str(zs)} Ω is within the maximum of ${str(max)} Ω, but above the ${n2(m * MEASURED_ZS_FACTOR)} Ω a reading on a cold circuit should come to. Check it.` }
  return undefined
}

/** Off the end of the tester's scale: an open circuit, or an RCD that never tripped. */
const offScale = (v: unknown) => (reading(v) ?? 0) >= OPEN_OHMS
const slow = (v: unknown, most: number) => (offScale(v) ? 'the RCD did not trip' : `RCD time of ${str(v)} ms is above ${most} ms`)
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** The readings that can be of an open circuit, on a schedule and in the boxes of a Minor Works, with what the job calls each finding. */
const OPENS: [col: string, box: string, name: string, code: string][] = [
  ['r1r2', 'r1r2', 'R1+R2', 'r1r2-open'],
  ['r2only', 'r2', 'R2', 'r2-open'],
  ['r1', 'ringR1', 'r1', 'ring-line'],
  ['rn', 'ringRn', 'rn', 'ring-neutral'],
  ['r2', 'ringR2', 'r2', 'ring-earth'],
]
/** Both have the one limit, so each says which it is: two that are low would read the same. */
const INSULATION = [['irLL', 'live to live'], ['irLE', 'live to earth']] as const

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

/** What is missing from it, and what does not agree with itself. What only looks out of place is in looks.ts. */
function rules(form: FormDef, cert: Certificate, p: Project, today: string, company?: Settings['company']): Look[] {
  const out: Look[] = []
  const data = cert.data
  const parts = partsOn(form, data)
  const where = boxesOn(parts, data)
  /** The boxes that are on it: some are only asked for where another says so. */
  const ids: Pick<typeof where, 'has'> = where
  const first = form.sections[0]?.id ?? ''
  const add = (code: string, level: CheckRow['level'], text: string, section: string, field?: string, extra: Partial<Look> = {}) => out.push({ code, level, text, section, field, key: boxKey(cert, field ?? section, code), can: level !== 'error', ...extra })
  /** The same, about what is still to be done to it. */
  const gap = (code: string, level: CheckRow['level'], text: string, section: string, field?: string, extra: Partial<Look> = {}) => add(code, level, text, section, field, { gap: true, mark: {}, ...extra })
  /** What it is known by where the box it points at is only the first of several. */
  const all = (of: string, code: string, about: string[] = []) => ({ key: boxKey(cert, of, code), mark: { of: about } })
  const empty = (id: string) => where.has(id) && blank(data[id])
  // new work is being certified as complying; a report says what was found, failures included
  const certifies = form.id === 'eic' || form.id === 'meiwc' || form.id === 'meiwc-many'
  const fail: CheckRow['level'] = certifies ? 'error' : 'warn'
  // one that went out long ago, in another app, is only looked at
  const coded = certifies || cert.from ? '' : ' Record it as an observation.'

  // ── the number ──
  if (blank(cert.number)) gap('no-number', 'error', 'There is no certificate number.', first, 'number')
  else if (isDuplicate(cert, duplicateNumbers(p.certificates))) gap('number-twice', 'error', `The number ${cert.number} is already used by another certificate in this build. Give this one a number of its own.`, first, 'number')

  // ── what an extra sheet goes with ──
  const goes = isSheet(form.id) && !cert.from && !blank(data.belongsTo) ? p.certificates.find((c) => !c.file && !isSheet(c.formId) && certNo(c) === str(data.belongsTo).trim()) : undefined
  if (goes) {
    // it says how many schedules there are with it, and how many observations with each code
    const counted = form.id === 'sheet-board' || form.id === 'sheet-observations'
    if (goes.status !== 'issued') add('goes-on', counted ? 'warn' : 'info', `${certNo(goes)} is still being written, so this can go on it instead.${counted ? ' What is on a sheet of its own is not counted there.' : ''}`, 'belongs', 'belongsTo')
    else if (form.id === 'sheet-board') add('goes-out', 'info', `${certNo(goes)} has gone out, and counts its schedules without this one. An amendment of it can have the board on it.`, 'belongs', 'belongsTo')
    const worst = observations(data).find((o) => o.code === 'C1' || o.code === 'C2')
    if (worst && verdictOf(goes)?.cls === 'ok') add('goes-well', 'warn', `${certNo(goes)} says that the installation is satisfactory, and with a ${worst.code} it is not.`, 'belongs', 'belongsTo', all('goes', 'goes-well', [worst.code]))
  }

  // ── who it is from ──
  if (company) {
    const gaps = ([['name', 'name'], ['address', 'address'], ['registration', 'registration number']] as const).filter(([k]) => !company[k].trim())
    if (gaps.length) gap('company', 'warn', `It does not give your company’s ${list(gaps.map(([, w]) => w))}. Put ${gaps.length === 1 ? 'it' : 'them'} in once and ${gaps.length === 1 ? 'it goes' : 'they go'} on every certificate.`, 'company', `co-${gaps[0][0]}`, all('company', 'company', gaps.map(([k]) => k)))
  }

  // ── who and where it is for ──
  // one that went along with a copy of another job may still say whose that was. A landlord, or one flat of many, differs in only one of the two
  const [whose, at] = [str(data.clientName).trim(), str(data.siteAddress).trim()]
  const job = { name: p.client.name.trim(), address: p.siteAddress, postcode: p.sitePostcode }
  if (!p.only && !cert.from && !cert.rev && whose && at && job.name && job.address.trim() && !cert.apart?.some((id) => id === 'clientName' || id === 'siteAddress') && !alike(whose, job.name) && !isSamePlace({ address: at }, job)) {
    const [says, is] = [jobSays(p, form.id, cert.covers), inOneLine(job.address, job.postcode)]
    const values = Object.fromEntries([...WHOSE].filter((id) => where.has(id)).map((id) => [id, str(says[id])]))
    add('whose', 'warn', `It is for ${whose} at ${inOneLine(at)}, and this build is for ${job.name} at ${is}.`, where.get('clientName')?.section ?? first, 'clientName', { mark: { of: [whose, at, job.name, is] }, fix: { label: 'Use the build’s', values, alone: true } })
  }

  // ── what a new job starts with, which nobody has said is what is there ──
  const st = supplyState(p)
  // a job with no build has nothing to offer: the figures it starts with are for calculations nobody has asked for
  const bare = !!p.only && !st.known
  // an amendment holds what went out, so it is not filled in from the job by a press for all of it
  const u = bare || cert.rev ? undefined : unsaidFor(p, cert)
  if (u?.text.length) {
    const box = u.supply.length ? FORM_BOX[u.supply[0]]! : 'mainBs'
    gap('unsaid', 'warn', `The build starts with these, and nobody has said yet that they are what is there: ${u.text.join('; ')}.`, where.get(box)?.section ?? first, where.has(box) ? box : undefined, { say: u, ...all('job', 'unsaid', u.text) })
  }

  // ── boxes that have to be filled in ──
  const need = needOn(form, where)
  /** What a press can put in one of them: the day it was done, more often than not, is today. */
  const offerFor = (id: string): Partial<CheckRow> => {
    if (id === 'departures') return { fix: { label: 'None', values: { departures: 'None' }, says: 'Departures: None' } }
    // the day of a report that somebody else wrote, the one before or the next is not today
    if (where.get(id)!.def.type !== 'date' || /^(next|last|report)/.test(id)) return {}
    return { fix: { label: 'Today', values: { [id]: today }, alone: true } }
  }
  /** What hangs on the answer of another box is not asked for before that is given: when the work should be done, where nobody has said yet that there is any. */
  const waits = (id: string) => {
    const on = /^[^!=]+/.exec(where.get(id)?.def.when ?? '')?.[0]
    return !!on && empty(on)
  }
  for (const [level, wanted] of [['error', need.must], ['warn', need.should]] as const)
    for (const id of wanted.filter((x) => empty(x) && !waits(x))) {
      const { def, section } = where.get(id)!
      // that by itself does not say whose
      gap('empty', level, def.label === 'Name' ? `${form.sections.find((s) => s.id === section)?.title}: no name.` : `Nothing entered for “${short(def.label)}”.`, section, id, offerFor(id))
    }

  // ── the supply: nothing is carried across unless it was entered, so say what is still to be confirmed ──
  const offer = supplyOffer(p)
  const sec = (id: string) => where.get(id)?.section ?? first
  const orUse = (fix: CheckRow['fix']): Partial<CheckRow> => (bare ? {} : { fix })
  // said once for all of them, where there is one press for all of them
  const unconfirmed = st.known || bare || u?.text.length ? '' : ' The build still holds the figures a new build starts with, which nobody has confirmed: use them only if they are what you found.'
  const reading2 = (id: 'ze' | 'ipf', name: string, unit: string, known: boolean) => {
    if (!ids.has(id)) return
    // what a new job starts with is for a supplier's earth, and says nothing about a rod in the ground
    const rod = id === 'ze' && !known && /^TT\b/.test(str(data.earthing) || str(offer.earthing))
    const said = rod || bare || u?.supply.includes(id === 'ze' ? 'ze' : 'pfc')
    const has = known && !bare ? ` The build has ${offer[id]} ${unit}.` : said ? '' : ` The build only holds the figure a new build starts with (${offer[id]} ${unit}); use it only if it is what you measured or were told.`
    if (blank(data[id])) gap('empty', 'warn', `${name} is empty.${has}`, sec(id), id, rod ? {} : orUse({ label: `Use ${offer[id]} ${unit}`, values: { [id]: offer[id] }, alone: true }))
    // a certificate from before unconfirmed figures were held back may be carrying one
    else if (!known && !cert.pulled && takesCircuits(form.id) && str(data[id]) === offer[id]) gap('start-figure', 'warn', `${name} ${offer[id]} ${unit} is the figure a new build starts with. Check it is what you measured or were told.`, sec(id), id)
  }
  if (cert.rev && blank(cert.reason)) gap('no-reason', 'warn', 'This is an amendment. Say why it was made: the reason is printed under the revision.', first, 'rev-reason')
  // a Minor Works asks for what was read at the board, and there is nothing to offer for that. On several boards each has its own on its schedule
  if (form.id !== 'meiwc' && form.id !== 'meiwc-many') reading2('ze', 'Ze', 'Ω', st.ze)
  else if (empty('ze') && boards(data).length < 2) gap('empty', 'warn', 'Zdb is empty.', sec('ze'), 'ze')
  reading2('ipf', 'Ipf', 'kA', st.pfc)
  if (/^TT\b/.test(str(data.earthing)) && empty('electrodeRa')) gap('no-ra', 'warn', 'The supply is TT, and there is no reading for its earth electrode.', sec('electrodeRa'), 'electrodeRa')
  if (empty('earthing')) gap('empty', 'warn', `No earthing arrangement is given.${unconfirmed}`, sec('earthing'), 'earthing', orUse({ label: `Use ${offer.earthing}`, values: { earthing: offer.earthing, ...(empty('meansEarthing') ? { meansEarthing: offer.meansEarthing } : {}) }, alone: !st.known, says: `Earthing: ${offer.earthing}` }))
  if (empty('polaritySupply')) gap('empty', 'warn', 'Supply polarity is not confirmed.', sec('polaritySupply'), 'polaritySupply', { fix: { label: 'Confirmed', values: { polaritySupply: 'Yes' }, alone: true } })
  if (empty('supplyBs') || empty('supplyRating'))
    gap('supply-device', 'warn', `The supply protective device is not filled in.${unconfirmed}`, sec('supplyBs'), empty('supplyBs') ? 'supplyBs' : 'supplyRating',
      { ...orUse({ label: `Use ${[offer.supplyBs, offer.supplyType, `${offer.supplyRating} A`].filter(Boolean).join(' ')}`, values: { supplyBs: offer.supplyBs, supplyType: offer.supplyType, supplyRating: offer.supplyRating }, alone: !st.known, says: 'The supply protective device, as in the build' }), ...all('supplyBs', 'supply-device') },
    )
  if (empty('earthCsa') || empty('bondCsa'))
    gap('sizes', 'warn', `The earthing and main bonding conductor sizes are not filled in.${unconfirmed}`, sec('earthCsa'), empty('earthCsa') ? 'earthCsa' : 'bondCsa',
      { ...orUse({ label: `Use ${offer.earthCsa} mm² and ${offer.bondCsa} mm² copper`, values: { earthCsa: offer.earthCsa, bondCsa: offer.bondCsa, ...(ids.has('earthMaterial') ? { earthMaterial: offer.earthMaterial, bondMaterial: offer.bondMaterial } : {}) }, alone: !st.known, says: 'Earthing and bonding conductor sizes, as in the build' }), ...all('earthCsa', 'sizes') },
    )
  if (ids.has('bondWater')) {
    const ticks = ['bondWater', 'bondGas', 'bondOil', 'bondSteel', 'bondLightning'].filter((k) => ids.has(k))
    if (!ticks.some((k) => data[k] === true || data[k] === 'Yes') && blank(data.bondOther)) {
      const mine = ticks.filter((k) => offer[k] === true)
      const names: Record<string, string> = { bondWater: 'water', bondGas: 'gas', bondOil: 'oil', bondSteel: 'structural steel' }
      gap('bonding', 'warn', 'No main protective bonding is ticked. Tick what is bonded, or write under “other” that there is nothing to bond.', sec('bondWater'), 'bondWater', mine.length ? { fix: { label: `Tick ${list(mine.map((k) => names[k]))}, as in the build`, values: Object.fromEntries(mine.map((k) => [k, true])), says: `Bonded: ${list(mine.map((k) => names[k]))}, as in the build` } } : {})
    }
  }
  /** Boxes that go together, asked about in one line: it names those that are empty, and goes to the first of them. */
  const ask = (code: string, of: Record<string, string>, says: (names: string[]) => string, fix?: (ids: string[]) => CheckRow['fix']) => {
    const left = Object.keys(of).filter(empty)
    if (left.length) gap(code, 'warn', says(left.map((id) => of[id])), sec(left[0]), left[0], { ...all(code, code, left), fix: fix?.(left) })
  }
  ask('verified', { earthVerified: 'earthing conductor', bondVerified: 'main bonding' }, (x) => `It is not said whether the connection${x.length > 1 ? 's' : ''} of the ${list(x)} ${x.length > 1 ? 'were' : 'was'} verified.`, (ids) => ({ label: ids.length > 1 ? 'Both verified' : 'Verified', values: Object.fromEntries(ids.map((id) => [id, 'Yes'])), alone: true }))
  if (form.id === 'eicr') ask('about', { wiringAge: 'how old the wiring is', alterations: 'whether it has been altered', recordsAvailable: 'whether there are records' }, (x) => `Nothing says ${list(x, 'or')}.`)
  if (form.id === 'ev') ask('charger', { evMake: 'make', evModel: 'model', evSerial: 'serial number', evRating: 'rating' }, (x) => `No ${list(x, 'or')} is given for the charge point.`)
  const pat = form.id === 'pat'
  const testers = pat ? ['instMake', 'instMft'].filter((id) => where.has(id)) : takesCircuits(form.id) || isSheet(form.id) ? [...where.keys()].filter((id) => /^inst[A-Z]/.test(id)) : []
  const lacks = testers.filter(empty)
  if (pat && lacks.length === 1) gap('no-tester', 'warn', `No ${lacks[0] === 'instMake' ? 'make and model' : 'serial number'} is given for the tester, ${str(data[lacks[0] === 'instMake' ? 'instMft' : 'instMake'])}.`, sec(lacks[0]), lacks[0])
  else if (testers.length && testers.every(empty)) gap('no-tester', 'warn', `Nothing says what it was tested with. ${pat ? 'The make and serial number of the tester go on it.' : 'The serial or asset number of each instrument goes on it.'}`, sec(testers[0]), testers[0], all('testers', 'no-tester'))
  for (const [id, text] of [['polaritySupply', 'The polarity of the supply is recorded as incorrect.'], ['earthVerified', 'The connection of the earthing conductor is recorded as not verified.'], ['bondVerified', 'The connection of the main bonding is recorded as not verified.'], ['earthPresent', 'The earthing conductor is recorded as missing or not adequate.'], ['earthingAdequate', 'The earthing and bonding are recorded as not adequate for the work.']]) if (ids.has(id) && data[id] === 'No') add('said-no', fail, `${text}${coded}`, sec(id), id, { can: true, mark: {} })

  // ── a Minor Works certificate carries one circuit's readings in boxes of its own ──
  if (form.id === 'meiwc') {
    // the readings have a part of their own now, and stood with the circuit before
    const at = where.get('r1r2')?.section ?? 'circuit'
    const rcd = !blank(data.rcdIdn) && str(data.rcdIdn) !== 'N/A'
    /** The first of these boxes that is on it and has nothing in it. */
    const left = (...ids: string[]) => ids.find((id) => empty(id))
    // what a line of a schedule is asked for, and what is only there with an RCD or a surge device
    const gaps = ([
      ['continuity (R1+R2 or R2)', blank(data.r1r2) && blank(data.r2) && 'r1r2'],
      ['ring continuity (r1, rn, r2)', data.ring === 'Yes' && left('ringR1', 'ringRn', 'ringR2')],
      ['insulation resistance', blank(data.irLL) && blank(data.irLE) && 'irLL'],
      ['polarity', blank(data.polarity) && 'polarity'],
      ['Zs', blank(data.zs) && 'zs'],
      ['RCD disconnection time', rcd && blank(data.rcdMs) && 'rcdMs'],
      ['RCD test button', rcd && left('rcdBtn')],
      ['SPD status', data.spdFitted === 'Yes' && left('spdOk')],
    ] as const).filter(([, box]) => box)
    if (gaps.length) gap('gaps', 'warn', `No ${list(gaps.map(([what]) => what), 'or')} recorded for the circuit.`, at, gaps[0][1] || undefined, all('circuit', 'gaps', gaps.map(([what]) => what)))
    const on = p.circuits.find((x) => x.id === cert.covers?.[0])
    const x = lineOf(minorLine(data), { c: on, p })
    /** A reading that is over its limit. It is the job's as well, where it is known which circuit it is. */
    const read = (code: string, bad: boolean, text: string, id: string) => add(code, bad ? 'error' : 'warn', text, at, id, { can: true, mark: readingMark(code, x), ...(on ? { key: jobKey(on.id, code), job: true } : {}) })
    const zs = zsVerdict(data.zs, data.maxZs, data.rcdIdn)
    if (zs) read(zs.code, zs.bad, zs.text, 'zs')
    const ms = reading(data.rcdMs)
    const most = (reading(data.rcdDelay) ?? 0) > 0 ? RCD_S_MAX_MS : RCD_MAX_MS
    if (ms !== undefined && ms > most) read('rcd-ms', true, `${upper(slow(data.rcdMs, most))}.`, 'rcdMs')
    for (const [, id, name, code] of OPENS) if (offScale(data[id])) read(code, true, `${name} reads as an open circuit.`, id)
    const has: [string, boolean, string, string][] = [
      ['na-rcd', rcd, 'rcdMs', 'The RCD time is marked N/A, but the circuit has an RCD.'],
      ['na-ring', on?.kind === 'ring' || data.ring === 'Yes', 'ringR1', 'The ring readings are marked N/A, but the circuit is a ring.'],
    ]
    for (const [code, here, id, text] of has) if (here && str(data[id]).trim() === 'N/A') add(code, 'warn', text, at, id, { mark: {} })
    for (const [k, between] of INSULATION) {
      const v = reading(data[k])
      if (v !== undefined && v < IR_MIN_MOHM && !str(data[k]).trim().startsWith('>')) read(k, true, `Insulation resistance of ${str(data[k])} MΩ ${between} is below the ${IR_MIN_MOHM} MΩ minimum.`, k)
    }
    if (data.polarity === 'No') read('polarity', true, 'Polarity is recorded as not satisfactory.', 'polarity')
    if (data.spdOk === 'No') add('said-no', 'error', 'The surge protection is recorded as not working.', where.get('spdOk')?.section ?? 'circuit', 'spdOk', { can: true, mark: {} })
  }

  // ── expected figures carried over, and never measured ──
  const sched = form.sections.find((x) => x.kind === 'boards')
  const carried = [...(sched ? boards(data).flatMap((b, bi, all) => b.circuits.flatMap((r, ri) => expectedIn(r).map((k) => ({ at: `b${bi}:r${ri}:${k}`, is: `${r.cid ?? `${boardIs(all, bi)}:${r.no || ri}`}:${k}` })))) : []), ...(form.id === 'meiwc' ? expectedIn(data).map((k) => ({ at: k, is: k })) : [])]
  if (carried.length) {
    const one = carried.length === 1
    gap('expected', 'warn', `${carried.length} reading${one ? ' is the expected figure' : 's are expected figures'} worked out from the cable, not measured. ${one ? 'It prints' : 'They print'} with a ${EXPECTED_MARK} and a note that says so. Measure ${one ? 'it' : 'them'}, or say that this is what you measured.`, sched?.id ?? where.get(carried[0].at)?.section ?? 'circuit', carried[0].at, { fix: { label: one ? 'I measured it' : 'I measured these', values: measuredAll(data), alone: true }, ...all('readings', 'expected', carried.map((x) => x.is)) })
  }

  // ── section by section ──
  const obs = observations(data)
  const hasObs = form.sections.some((s) => s.kind === 'observations')
  for (const s of parts) {
    if (s.kind === 'checklist') {
      const items = allItems(s, data).filter((i) => !i.head)
      const open = items.filter((i) => blank(data[chkKey(s.id, i.no)]) && !(isAdded(i.no) && !i.text.trim()))
      if (s.pick) {
        if (open.length === items.length) gap('nothing', 'warn', `${s.title}: nothing is ticked.`, s.id, items[0] && chkKey(s.id, items[0].no), all(s.id, 'nothing'))
      } else if (open.length) gap('open-items', 'warn', `${s.title}: ${open.length === items.length ? 'nothing has been recorded' : `${open.length} item${open.length === 1 ? ' has' : 's have'} no outcome`}.`, s.id, chkKey(s.id, open[0].no), all(s.id, 'open-items', open.map((i) => i.no)))
      for (const i of items) if (isAdded(i.no) && !i.text.trim() && !blank(data[chkKey(s.id, i.no)])) gap('added-blank', 'warn', `${s.title}: added item ${itemLabel(i.no)} has an outcome but no description.`, s.id, chkKey(s.id, i.no))
      // what is ticked and has nothing written in beside it is printed with a gap there. A copy has no question that its original did not ask
      const bare = cert.from ? [] : asksLeft(s, data)
      for (const asks of new Set(bare.map((i) => i.asks!))) {
        const of = bare.filter((i) => i.asks === asks)
        const by = of.length === 1 ? itemSaid(of[0].no, items) : `items ${wayWords(of.map((i) => itemLabel(i.no, items)))}`
        gap('not-beside', 'warn', `${s.title}: “${asks}${of[0].unit ? ` … ${of[0].unit}` : ''}” is not filled in beside ${by}.`, s.id, askKey(s.id, of[0].no), all(`${s.id}:${asks}`, 'not-beside', of.map((i) => i.no)))
      }
      if (hasObs)
        for (const i of items) {
          const v = data[chkKey(s.id, i.no)]
          if (isCode(v) && !obs.some((o) => o.item === i.no)) {
            const row: ObsRow = { code: v, text: i.text, where: '', item: i.no }
            const which = itemSaid(i.no, items)
            add('code-no-obs', 'warn', `${which.charAt(0).toUpperCase()}${which.slice(1)} is coded ${v}, but there is no observation for it.`, s.id, chkKey(s.id, i.no), { mark: { of: [v] }, fix: { label: 'Add the observation', values: { obs: [...obs, row] }, says: `An observation for ${which}, coded ${v}` } })
          }
        }
    }
    // more room for something is not wanted where there is none of it, whatever would be printed then
    const more = isSheet(form.id) && !cert.from
    if (more && s.kind === 'observations' && !obs.length) gap('nothing', 'warn', `${s.title}: nothing entered.`, s.id)
    if (s.kind === 'table' && (!s.none || more) && !saidRows(s, data).length) gap('nothing', certifies ? 'error' : 'warn', `${s.title}: nothing entered.`, s.id)
    if (s.kind === 'table') {
      // a line with nothing on it at all is only waiting to be filled in. One that is always there has its name on it
      const lines = rowsOf(s, data).flatMap((r, i) => (s.columns.some((c) => c.id !== s.numbered && !blank(r[c.id])) ? [{ r, i }] : []))
      for (const col of s.columns) {
        const left = col.need ? lines.filter(({ r }) => blank(r[col.id]) && !onceDone(s, col, r)) : []
        // the ones that nobody has got to: whoever was there says that they were not tested, all of them at once
        const not = form.id === 'pat' && col.id === 'result' && col.options?.includes('Not tested') ? left.filter(({ r }) => untested(r)) : []
        const were = not.length < left.length ? `${not.length} of them ${not.length === 1 ? 'was' : 'were'} not tested` : not.length === 1 ? 'It was not tested' : 'They were not tested'
        if (left.length)
          gap('line-gaps', col.need === 'must' ? 'error' : 'warn', `${s.title}: ${left.length === 1 ? 'one line has' : `${left.length} lines have`} nothing under “${col.label}”.`, s.id, `t-${s.id}:r${left[0].i}:${col.id}`, {
            ...all(`${s.id}:${col.id}`, 'line-gaps', left.map(({ r, i }) => r.rid || String(i))),
            ...(not.length ? { fix: { label: were, values: { [tblKey(s.id)]: rowsOf(s, data).map((r, i) => (not.some((x) => x.i === i) ? { ...r, [col.id]: 'Not tested' } : r)) }, alone: true } } : {}),
          })
      }
    }
    if (s.kind === 'table' && s.id === 'sources') {
      // what one puts out is down under the phase that it is on, and only a new one has a reference to give
      const lines = rows(data, s.id).flatMap((r, i) => (['state', 'make', 'source'].some((k) => !blank(r[k])) ? [{ r, i }] : []))
      const [cold, bare] = [lines.filter(({ r }) => ['kw1', 'kw2', 'kw3'].every((k) => blank(r[k]))), lines.filter(({ r }) => r.state === 'New' && blank(r.typeRef))]
      const at = (code: string, col: string, left: typeof lines) => [s.id, `t-${s.id}:r${left[0].i}:${col}`, all(`${s.id}:${col}`, code, left.map(({ r, i }) => r.rid || String(i)))] as const
      if (cold.length) gap('no-kw', 'warn', `${s.title}: ${cold.length === 1 ? 'one line has' : `${cold.length} lines have`} no kW under any phase.`, ...at('no-kw', 'kw1', cold))
      if (bare.length) gap('no-type-ref', 'warn', `${s.title}: ${bare.length === 1 ? 'one new line has' : `${bare.length} new lines have`} no type test reference. The maker has it, and so does the Type Test Register.`, ...at('no-type-ref', 'typeRef', bare))
    }
    if (s.kind === 'table' && form.id === 'remedial') {
      const lines = rows(data, s.id)
      const at = (i: number, col: string) => `t-${s.id}:r${i}:${col}`
      const open = lines.flatMap((x, i) => (TO_PUT_RIGHT.has(x.code) && x.done !== '✓' ? [i] : []))
      if (open.length && data.remedialResult === REMEDIAL_DONE) add('not-done', 'error', `${open.length} line${open.length === 1 ? ' is' : 's are'} not ticked as done, so it cannot say that everything has been put right.`, s.id, at(open[0], 'done'), all(s.id, 'not-done'))
      // whoever signs says that the number is given wherever the work needs a certificate of its own. What was done is asked first, as that says whether it does
      const bare = lines.flatMap((x, i) => (x.done === '✓' && !blank(x.how) && blank(x.cert) ? [i] : []))
      if (bare.length) gap('no-cert', 'warn', `${bare.length === 1 ? 'One line that is done has' : `${bare.length} lines that are done have`} no certificate number. An addition, an alteration or a new consumer unit needs a certificate of its own.`, s.id, at(bare[0], 'cert'), { ...all(s.id, 'no-cert', bare.map((i) => lines[i].rid || String(i))), fix: { label: bare.length === 1 ? 'It needed none' : 'None of them needed one', values: { [tblKey(s.id)]: lines.map((x, i) => (bare.includes(i) ? { ...x, cert: 'N/A' } : x)) }, alone: true } })
    }
    if (s.kind === 'observations') {
      obs.forEach((o, i) => {
        if (blank(o.text)) add('obs-blank', 'error', `An observation${blank(o.code) ? '' : ` coded ${o.code}`} has no description.`, s.id, `obs:${i}`)
        else if (blank(o.code)) gap('obs-uncoded', 'warn', `The observation “${short(o.text)}” has no code.`, s.id, `obs:${i}`, all(s.id, `obs-uncoded:${o.oid ?? i}`, [o.text.trim()]))
        if (!o.item) return
        const sched = codedSchedule(form)
        if (!sched) return
        // where an item has several observations it carries the most serious, and is spoken of once
        const code = codeFor(obs, o.item)
        const v = str(data[chkKey(sched.id, o.item)])
        if (code && v !== code && obs.findIndex((x) => x.item === o.item) === i) add('obs-code', 'warn', `The observation for ${itemSaid(o.item, allItems(sched, data))} is ${code}, but the inspection schedule shows ${v || 'no outcome'} for that item.`, sched.id, chkKey(sched.id, o.item), { mark: { of: [`${code} ${v}`] }, fix: { label: `Mark the item ${code}`, values: { [chkKey(sched.id, o.item)]: code }, says: `${itemSaid(o.item, allItems(sched, data)).replace(/^i/, 'I')}: ${code}` } })
      })
      const loose = obs.flatMap((o, i) => (o.item ? [] : [{ o, i }]))
      if (loose.length && form.sections.some((x) => x.kind === 'checklist' && x.outcomes.includes('C1')))
        gap('obs-loose', 'warn', `${loose.length === 1 ? `The ${loose[0].o.code ? `${loose[0].o.code} ` : ''}observation${blank(loose[0].o.text) ? '' : ` “${short(loose[0].o.text)}”`} does` : `${loose.length} observations do`} not say which item on the inspection schedule ${loose.length === 1 ? 'it is against, so the schedule may show that item as satisfactory. Choose the item.' : 'they are against, so the schedule may show those items as satisfactory. Choose one for each.'}`, s.id, `obs:${loose[0].i}`, all(s.id, 'obs-loose', loose.map(({ o }) => o.oid ?? `${o.code} ${o.text}`)))
    }
    if (s.kind === 'boards') {
      const scheds = boards(data)
      const theirs = linesOfJob(scheds)
      const whole = wholeBoard(form)
      if (!scheds.length) gap('no-schedule', 'warn', 'There is no schedule of circuit details and test results.', s.id, undefined, { pull: true })
      scheds.forEach((b, bi) => {
        const name = b.f.name || `Schedule ${bi + 1}`
        /** What something about the board itself is known by. */
        const its = (code: string, box = '') => ({ key: boxKey(cert, `${boardIs(scheds, bi)}${box && `:${box}`}`, code) })
        const head: [string, string][] = [
          ...(whole ? unsaid(b) : []).flatMap((k): [string, string][] => (BOARD_SAYS[k] ? [[k, BOARD_SAYS[k]]] : [])),
          ['zdb', 'Zdb'],
          ['ipf', 'Ipf'],
          ['polarity', 'supply polarity'],
        ]
        if (b.f.phases === '3') head.push(['phaseSeq', 'phase sequence'])
        if (!blank(b.f.spdType) && b.f.spdType !== 'N/A') head.push(['spdStatus', 'SPD status'])
        const missing = head.filter(([k]) => blank(b.f[k]))
        if (missing.length) gap('board-gaps', 'warn', `${name}: no ${list(missing.map(([, n]) => n), 'or')} recorded.`, s.id, `b${bi}:${missing[0][0]}`, { about: name, ...its('board-gaps'), mark: { of: missing.map(([k]) => k) } })
        if (!b.circuits.length) gap('no-circuits', 'warn', `${name}: no circuits listed.`, s.id, `b${bi}:name`, { about: name, ...its('no-circuits') })
        for (const [k, text] of [['polarity', 'the polarity of its supply is recorded as incorrect'], ['phaseSeq', 'the phase sequence is recorded as incorrect']]) if (b.f[k] === 'No') add('said-no', fail, `${name}: ${text}.${coded}`, s.id, `b${bi}:${k}`, { about: name, ...its('said-no', k), can: true, mark: {} })
        b.circuits.forEach((r, ri) => {
          const c = r.cid ? p.circuits.find((x) => x.id === r.cid) : undefined
          const label = `${name}, circuit ${r.no || ri + 1}${r.desc ? ` ${r.desc}` : ''}`
          const at = (col: string) => `b${bi}:r${ri}:${col}`
          if (isSpare(r)) return
          const own = { about: label, alike: { many: `${name}, circuits`, no: r.no || String(ri + 1) } }
          /** What is so of this certificate alone. */
          const here = (code: string, of?: string[]) => {
            const key = lineKey(cert, scheds, bi, ri, code)
            return { ...own, key, mark: placed(key, of ? { of } : {}, r.desc) }
          }
          const x = lineOf(r, { c, p })
          /** A reading over its limit. It is the job's as well, where it came from there. */
          const job = c && theirs.has(r)
          const read = (code: string, bad: boolean, text: string, col: string) => {
            const key = job ? jobKey(c.id, code) : lineKey(cert, scheds, bi, ri, code)
            add(code, bad ? fail : 'warn', `${label}: ${text}${bad ? coded : ''}`, s.id, at(col), { ...own, can: true, key, mark: placed(key, readingMark(code, x), r.desc), ...(job ? { job: true, ...(bad && !certifies ? { over: true } : {}) } : {}) })
          }
          const gaps: string[] = []
          let firstGap = ''
          const miss = (cols: string[], word: string) => {
            if (cols.every((k) => blank(r[k]))) {
              gaps.push(word)
              firstGap ||= cols[0]
            }
          }
          miss(['bs'], 'protective device')
          if (blank(r.live) || blank(r.cpc)) {
            gaps.push('conductor sizes')
            firstGap ||= blank(r.live) ? 'live' : 'cpc'
          }
          miss(['r1r2', 'r2only'], 'continuity (R1+R2 or R2)')
          const ringNow = [r.r1, r.rn, r.r2]
          if ((c?.kind === 'ring' || ringNow.some((v) => reading(v) !== undefined)) && ringNow.some((v) => blank(v))) {
            gaps.push('ring continuity (r1, rn, r2)')
            firstGap ||= blank(r.r1) ? 'r1' : blank(r.rn) ? 'rn' : 'r2'
          }
          if (blank(r.irLL) && blank(r.irLE)) {
            gaps.push('insulation resistance')
            firstGap ||= 'irLL'
          } else miss(['irV'], 'insulation test voltage')
          miss(['pol'], 'polarity')
          miss(['zs'], 'Zs')
          const board = c && p.boards.find((x) => x.id === c.boardId)
          const rcd = c && rcdOf(c, board, p)
          // one further up the supply is tested where it is
          if (!blank(r.rcdIdn) && r.rcdIdn !== 'N/A' && !rcd?.up) {
            miss(['rcdMs'], 'RCD time')
            miss(['rcdBtn'], 'RCD test button')
          }
          if (gaps.length) gap('gaps', 'warn', `${label}: no ${list(gaps, 'or')}.`, s.id, at(firstGap), here('gaps', gaps))
          // "N/A" against something the circuit has, left from before it had it
          // one put down as not applicable in the project was meant
          const na = (cols: string[]) => cols.find((k) => (r[k] ?? '').trim() === 'N/A' && c?.test?.marks?.[k as ReadingKey] !== 'N/A')
          const hasRcd = c ? !!rcd && !rcd.up : reading(r.rcdIdn) !== undefined
          const wrong: [string, boolean, string[], string][] = [
            ['na-rcd', hasRcd, ['rcdIdn', 'rcdMs', 'rcdBtn'], 'the RCD test is marked N/A, but the circuit has an RCD'],
            ['na-ring', c?.kind === 'ring', ['r1', 'rn', 'r2'], 'the ring readings are marked N/A, but the circuit is a ring'],
            ['na-afdd', !!c?.afdd, ['afdd'], 'the AFDD test is marked N/A, but one is fitted'],
          ]
          for (const [code, there, cols, text] of wrong) if (there && na(cols)) add(code, 'warn', `${label}: ${text}.`, s.id, at(na(cols)!), here(code))
          const zs = zsVerdict(r.zs, r.maxZs, r.rcdIdn)
          if (zs) read(zs.code, zs.bad, zs.text, 'zs')
          for (const [k, between] of INSULATION) {
            const v = reading(r[k])
            if (v !== undefined && v < IR_MIN_MOHM && !r[k].trim().startsWith('>')) read(k, true, `insulation resistance of ${r[k].trim()} MΩ ${between} is below the ${IR_MIN_MOHM} MΩ minimum.`, k)
          }
          if (r.pol === '✗') read('polarity', true, 'polarity is recorded as incorrect.', 'pol')
          const ms = reading(r.rcdMs)
          // the board's own RCD may be a time-delayed one; an RCD of the circuit's own is not
          const delayed = c ? !!rcd?.delayed : !blank(r.rcdIdn) && r.rcdIdn === str(data.mainIdn) && (reading(data.mainDelay) ?? 0) > 0
          const most = delayed ? RCD_S_MAX_MS : RCD_MAX_MS
          if (ms !== undefined && ms > most) read('rcd-ms', true, `${slow(r.rcdMs, most)}.`, 'rcdMs')
          for (const [k, , name, code] of OPENS) if (offScale(r[k])) read(code, true, `${name} reads as an open circuit.`, k)
          if (r.rcdBtn === '✗') read('rcd-btn', true, 'the RCD test button is recorded as not working.', 'rcdBtn')
        })
      })
      // readings left in the project from an earlier visit are not this inspection's
      const began = data.inspDateFrom
      const old = isDate(began) ? scheds.flatMap((b, bi) => b.circuits.flatMap((r, ri) => (isDate(r.tested) && r.tested < began ? [{ at: `b${bi}:r${ri}:r1r2`, is: `${r.cid ?? `${boardIs(scheds, bi)}:${r.no || ri}`} ${r.tested}` }] : []))) : []
      if (old.length) gap('old-readings', 'warn', `${old.length} circuit${old.length === 1 ? ' has' : 's have'} readings taken before this inspection began. Test ${old.length === 1 ? 'it' : 'them'} again, or use “Start readings afresh” on the schedules.`, s.id, old[0].at, all('readings', 'old-readings', old.map((x) => x.is)))
    }
    if (s.kind === 'signatures') {
      for (const r of rolesOn(s, data)) {
        const name = str(data[sigKey(r.id, 'name')]).trim()
        const sig = str(data[sigKey(r.id, 'signature')])
        const date = data[sigKey(r.id, 'date')]
        if (mayBeUnsigned(r) && !name && !sig) continue
        const f = `sig:${r.id}`
        // whoever puts their name in is there to sign it as well: what else is still to be done is said once that is in
        if (!name) {
          gap('no-name', 'error', `${r.label}: no name.`, s.id, f)
          continue
        }
        const dated = isDate(date) ? {} : { fix: { label: 'Date it today', values: { [sigKey(r.id, 'date')]: today }, says: `${r.label}: dated today` } }
        // signing on the screen dates it as well, so that the two are one thing to do
        if (!sig) gap('unsigned', 'warn', `${r.label}: not signed on screen${isDate(date) ? '' : ', and not dated'}. Sign here, or on the printed copy.`, s.id, f, dated)
        else if (!isDate(date)) gap('undated', 'warn', `${r.label}: no date beside the signature.`, s.id, f, dated)
        if (isDate(date) && date > today) add('future', 'warn', `${r.label}: the signature is dated in the future.`, s.id, f, { mark: { of: [date] } })
      }
    }
  }

  // ── a main switch that is an RCD ──
  const mainMs = ids.has('mainTime') ? reading(data.mainTime) : undefined
  const mainMost = (reading(data.mainDelay) ?? 0) > 0 ? RCD_S_MAX_MS : RCD_MAX_MS
  if (mainMs !== undefined && mainMs > mainMost) add('main-ms', fail, `The main switch RCD took ${str(data.mainTime)} ms, which is above ${mainMost} ms.${coded}`, sec('mainTime'), 'mainTime', { can: true, mark: { n: [mainMs] } })

  // ── the verdict against the codes ──
  if (form.assess && ids.has('overall')) {
    const a = form.assess(data)
    const overall = str(data.overall)
    const at = sec('overall')
    const use = a.level === 'ok' || a.level === 'bad' ? { fix: { label: `Use ${a.label}`, values: { overall: a.label }, alone: true } } : {}
    if (!overall) gap('no-overall', 'error', 'No overall assessment has been chosen.', at, 'overall', use)
    else if (a.level === 'bad' && overall !== 'UNSATISFACTORY') add('bad-overall', 'error', `C1 or C2 is recorded, so the overall assessment cannot be ${overall}.`, at, 'overall', use)
    else if (a.level === 'ok' && overall === 'UNSATISFACTORY') add('odd-overall', 'warn', 'Nothing is coded C1 or C2, yet the overall assessment is UNSATISFACTORY. Say why in the summary.', at, 'overall', { mark: {} })
    else if (a.level === 'none' && overall === 'SATISFACTORY') add('no-result', 'warn', a.text, at, 'overall')
    else if (a.level === 'warn' && overall === 'SATISFACTORY') {
      // another one is asked about afresh
      const which = [...parts.flatMap((s) => (s.kind === 'checklist' ? allItems(s, data).flatMap((i) => (data[chkKey(s.id, i.no)] === 'FI' ? [i.no] : [])) : [])), ...obs.flatMap((o) => (o.code === 'FI' ? [o.item || (o.oid ?? o.text.trim())] : []))]
      add('fi-overall', 'warn', 'FI is recorded. Be sure that what could not be established does not affect a SATISFACTORY assessment, and say so in the summary.', at, 'overall', { mark: { of: [...new Set(which)] } })
    }
  }

  // ── dates that cannot be right ──
  const from = data.inspDateFrom
  const to = data.inspDateTo
  if (isDate(from) && isDate(to) && to < from) add('ends-first', 'error', 'The inspection ends before it starts.', sec('inspDateTo'), 'inspDateTo')
  for (const { t, box } of ranOut(data, dayTested(data, today))) add('calibration', 'warn', `The calibration of ${t.ident} was due on ${dayInFull(t.until!)}, before the day of the test.`, sec(box), box, { mark: { of: [t.ident, t.until!] } })
  for (const id of ['inspDateTo', 'dateCompleted', 'visitDate', 'pvCommissioned', 'dangerDate', 'reportDate']) if (ids.has(id) && isDate(data[id]) && (data[id] as string) > today) add('future', 'warn', `“${short(where.get(id)!.def.label)}” is in the future.`, sec(id), id, { mark: { of: [data[id] as string] } })
  const next = data.nextInspectionDate
  if (ids.has('nextInspectionDate') && isDate(next) && next <= (isDate(to) ? to : isDate(from) ? from : today)) add('next', 'warn', 'The next inspection is recommended for a date that has already passed, or is not after this one.', sec('nextInspectionDate'), 'nextInspectionDate', { mark: { of: [next] } })

  // ── the project has moved on since the certificate was filled from it ──
  if (movedOn(p, cert))
    gap('moved', 'warn', 'Something in the build has changed since this certificate was last filled from it.', form.sections.find((s) => s.kind === 'boards')?.id ?? first, undefined, { pull: true, ...all('job', 'moved', [readingsMark(p, cert.covers, cert.formId)]) })
  for (const { id, title, more, came, now, gone } of newOnLists(form, cert, p)) {
    const has = (x: readonly Row[], what: string) => (x.length ? [`${x.length === 1 ? 'one has' : `${x.length} have`} ${what}`] : [])
    const says = [...(more.length ? [`${more.length === 1 ? 'one on the build is' : `${more.length} on the build are`} not on it`] : []), ...has(came, `been ${came.every((r) => r.result === 'Pass' || r.result === 'Fail') ? 'tested' : 'seen to'} since it was filled in`), ...has(now, 'changed on the build'), ...(gone.length ? [`${gone.length === 1 ? 'one is' : `${gone.length} are`} no longer on the build`] : [])]
    gap('moved', 'warn', `${title}: ${list(says)}.`, id, undefined, { pull: true, ...all(id, 'moved', [...[...more, ...came, ...now].map((r) => `${r.rid} ${r.date ?? ''} ${r.result ?? ''}`.trim()), ...gone.map((r) => `${r.rid} gone`)]) })
  }
  for (const { id, was, now } of newCounts(form, cert, p).filter((x) => where.has(x.id)))
    gap('moved', 'warn', `“${short(where.get(id)!.def.label)}” says ${was}, and the build has ${now} now.`, sec(id), id, { mark: { of: [was, now] }, fix: { label: `Make it ${now}`, values: { [id]: now }, alone: true } })

  return out
}

const SERIOUS = { error: 2, warn: 1, info: 0 }
/** One figure is asked about once: of two that point at the same box the worse one speaks, or the first. A box that is said to be empty is not said to be so again beside anything else about it. */
function oncePerBox(all: readonly Look[]): Look[] {
  const best = new Map<string, Look>()
  for (const r of all) {
    if (r.gap || !r.field) continue
    const was = best.get(r.field)
    if (!was || SERIOUS[r.level] > SERIOUS[was.level]) best.set(r.field, r)
  }
  // that there is no result to give yet is said by the crossed line that stands in the way of one, or by the system that was not left working
  const why = all.some((r) => r.code === 'crossed' || r.code === 'left-off')
  return all.filter((r) => !(r.code === 'no-result' && why) && (r.gap ? !(r.code === 'empty' && best.has(r.field!)) : !r.field || best.get(r.field) === r))
}

/** Whether something put away by its words, before each had a name of its own, is what a row says now. Some of it was put in other words then, and some parts had a letter before their title. */
export const saidThen = (before: string, now: string): boolean => {
  const then = before.replace(/^[A-K]\. /, '')
  if (then === now) return true
  if (/not signed on screen/.test(now)) return then === now.replace(', and not dated', '').replace('or on the printed copy', 'or accept this and sign the printed copy')
  if (now.endsWith(': no name.')) return then === 'Nothing entered for “Name”.'
  if (now.endsWith(', but there is no observation for it.')) return then === now.replace(/, (?=but there is no observation for it\.$)/, ' on the inspection schedule, ')
  return then === now.replace('those items as satisfactory. Choose one for each.', 'that item as satisfactory. Choose the item.').replace(/ or (?=[^()]*\.$)/, ' and ')
}

/** Who looked at something, on which day, and why it is right. */
const saidOf = (x: Checked | undefined) => (x ? `${x.by ?? ''} ${x.at.slice(0, 10)} ${x.why ?? ''}` : '')
/** The same words about several circuits, or lines of a table, become one row that is about all of them. */
function together(list: readonly Look[], data: Record<string, unknown>, looked = false): CheckRow[] {
  const by = new Map<string, Look[]>()
  // one that has changed since somebody answered for it has something of its own to say
  const same = (r: Look) => (r.alike && r.about && (looked || !r.was) ? `${r.level} ${r.code} ${r.alike.many} ${r.text.slice(r.about.length)} ${saidOf(r.was)}` : undefined)
  for (const r of list) {
    const k = same(r)
    if (k) by.set(k, [...(by.get(k) ?? []), r])
  }
  return list.flatMap((r): CheckRow[] => {
    const all = by.get(same(r) ?? '')
    if (!all || all.length < 2) return [r]
    if (all[0] !== r) return []
    const about = `${r.alike!.many} ${wayWords(all.map((x) => x.alike!.no))}`
    // one press for all of them, where what it writes is known box by box
    const fix = r.fix && all.every((x) => x.boxes) ? { ...r.fix, values: withBoxes(data, all.flatMap((x) => x.boxes!)), label: r.fix.label.replace(/^Make it/, 'Make them') } : undefined
    return [{ ...r, about, text: `${about}${r.text.slice(r.about!.length)}`, fix, each: all, ...(all.some((x) => x.over) ? { over: true } : {}) }]
  })
}

/** Down the certificate as it is laid out: part by part, box by box, and circuit by circuit, so that whoever goes through the list is not sent up and down. */
function inPlace(form: FormDef, list: readonly Look[]): Look[] {
  const parts = new Map(form.sections.map((s, i) => [s.id, i]))
  const boxes = new Map(form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.map((f, i) => [f.id, i] as const) : [])))
  const at = (r: Look): [number, number, number] => {
    const cell = /^(?:b(\d+)|t-.+?)(?::r(\d+))?:/.exec(r.field ?? '')
    return [parts.get(r.section) ?? -1, cell ? Number(cell[1] ?? 0) : (boxes.get(r.field ?? '') ?? -1), cell ? Number(cell[2] ?? -1) : -1]
  }
  return list.map((r) => ({ r, at: at(r) })).sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1] || a.at[2] - b.at[2]).map((x) => x.r)
}

/** What there is to say about a certificate, in three lots. */
export interface Looked {
  /** Still to be looked at: what it cannot go out with first, then the rest. */
  open: CheckRow[]
  /** Good to know: nothing is asked about these. */
  know: CheckRow[]
  /** Looked at, and right as it is. `was`: by whom, when and why, for all but the ones from before that was kept. */
  fine: CheckRow[]
}

/**
 * What is found on a line that came from a circuit of the job goes by the job's own name for it, so that it is looked at once, there or
 * here. Where the job has the same to say of another figure that is two things to look at, and this one is the certificate's own: what was
 * said of the one would be taken for the other, or asked again of each of them in turn.
 */
function itsOwn(p: Project, cert: Certificate, r: Look): Look {
  const [t, id] = r.job ? r.key.split(':') : []
  const on = t === 't' ? calcAll(p).get(id) : undefined
  if (!on) return r
  const line = lineOn(p, on)
  const odd = oddReadings(line).find((o) => o.code === r.code)
  if (!odd && !findings(p, on).some((f) => f.code === r.code)) return r
  if (holds(odd?.mark ?? readingMark(r.code, line), markOf(r))) return r
  const { job: _job, ...rest } = r
  const [, b, i] = /^b(\d+):r(\d+):/.exec(r.field ?? '') ?? []
  if (b === undefined) return { ...rest, key: boxKey(cert, r.field ?? r.section, r.code) }
  const all = boards(cert.data)
  const key = lineKey(cert, all, Number(b), Number(i), r.code)
  return { ...rest, key, mark: placed(key, markOf(r), all[Number(b)].circuits[Number(i)].desc) }
}

/**
 * Everything the check has to say. `gaps` false: only what looks out of place, and nothing of what is missing or still to be done
 * to it, which is all that there is to say of one copied from another app.
 */
export function lookOver(form: FormDef, cert: Certificate, p: Project, today = localToday(), company?: Settings['company'], gaps = true): Looked {
  const out: Record<keyof Looked, Look[]> = { open: [], know: [], fine: [] }
  for (const x of oncePerBox([...rules(form, cert, p, today, company), ...looks(form, cert, p, today)])) {
    if (x.gap && !gaps) continue
    // a copy says what its original does, so there is nothing that it cannot be with
    const r = itsOwn(p, cert, !gaps && x.level === 'error' ? { ...x, level: 'warn', can: true } : x)
    const on = r.job ? p : cert
    const was = on.checked?.[r.key]
    const how = r.can && was ? standing(on, r) : 'open'
    // a figure over its limit is only answered for with a reason
    if (how === 'checked' && (r.level !== 'error' || was!.why)) out.fine.push({ ...r, was })
    else if (r.level === 'warn' && cert.away?.some((t) => saidThen(t, r.text))) out.fine.push(r)
    else out[r.level === 'info' ? 'know' : 'open'].push(how === 'changed' ? { ...r, was } : r)
  }
  const { data } = cert
  const open = inPlace(form, out.open)
  return { open: together([...open.filter((r) => r.level === 'error'), ...open.filter((r) => r.level === 'warn')], data), know: together(inPlace(form, out.know), data), fine: together(inPlace(form, out.fine), data, true) }
}

/** What is still to be looked at before it goes out. */
export const checkCertificate = (form: FormDef, cert: Certificate, p: Project, today = localToday(), company?: Settings['company']): CheckRow[] => lookOver(form, cert, p, today, company).open

/** The boxes of a certificate with every expected figure on it taken as measured. */
export function measuredAll(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (data.exp) out.exp = ''
  if (boards(data).some((b) => b.circuits.some((r) => r.exp))) out.boards = boards(data).map((b) => ({ ...b, circuits: b.circuits.map((r) => (r.exp ? (Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'exp')) as typeof r) : r)) }))
  return out
}

export const checkCounts = (list: readonly CheckRow[]) => ({ errors: list.filter((r) => r.level === 'error').length, warnings: list.filter((r) => r.level === 'warn').length })

/**
 * Every quick fix but the ones that are findings: a figure for Ze or Ipf, the
 * supply's polarity and the verdict on a report are each for the person to say.
 * Gives the boxes as they would be, and what was done, for the button to say. `but`: parts of the form that are left alone.
 */
export function quickFixes(form: FormDef, cert: Certificate, p: Project, today = localToday(), but: readonly string[] = []): { data: Record<string, unknown>; done: string[] } {
  const c = { ...cert, data: { ...cert.data } }
  const done: string[] = []
  const tried = new Set<string>()
  // putting one thing right can settle another, or change what it needs: it is looked at afresh after each round, and two that write in the same box wait for one another
  for (;;) {
    const { data } = c
    const left = checkCertificate(form, c, p, today).filter((x) => x.fix && !x.fix.alone && !tried.has(x.key) && !but.includes(x.section))
    if (!left.length) break
    const written = new Set<string>()
    for (const r of left) {
      const { boards: scheds, ...boxes } = r.fix!.values
      // a schedule is written box by box, or the second board would put the first back as it was
      const cells = scheds ? boxesIn(data, { boards: scheds }) : []
      const at = [...Object.keys(boxes), ...cells.map((x) => x.at)]
      if (at.some((x) => written.has(x))) continue
      for (const x of at) written.add(x)
      tried.add(r.key)
      c.data = { ...c.data, ...boxes, ...withBoxes(c.data, cells) }
      done.push(r.fix!.says ?? r.fix!.label)
    }
  }
  return { data: c.data, done }
}
