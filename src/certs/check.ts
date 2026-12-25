// The check before issue: what is missing from a certificate, and what on it
// does not agree with itself. Errors have to be put right before it can be
// issued; warnings are for the person issuing it to look at and accept.

import { IR_MIN_MOHM, maxZsRcd, MEASURED_ZS_FACTOR, OPEN_OHMS, RCD_MAX_MS, RCD_S_MAX_MS } from '../elec/bs7671'
import { rcdOf } from '../elec/calc'
import { today as localToday } from '../model/ops'
import type { Certificate, Project, ReadingKey, Settings } from '../model/types'
import { fieldIds, TO_PUT_RIGHT } from './autofill'
import { FORM_BOX, unsaidFor, type Unsaid } from './both'
import { movedOn, takesCircuits } from './covers'
import { supplyOffer, supplyState } from './gives'
import { REMEDIAL_DONE } from './names'
import { duplicateNumbers, isDuplicate } from './numbering'
import { allItems, blank, boards, chkKey, codeFor, EXPECTED_MARK, expectedIn, isAdded, isCode, isSpare, itemLabel, observations, OPTIONAL_ROLES, reading, rows, sigKey, str, type FieldDef, type FormDef, type ObsRow } from './schema'

export interface CheckRow {
  level: 'error' | 'warn'
  text: string
  /** Where to go to put it right: the section, and the box in it (the editor marks boxes with the same names). */
  section: string
  field?: string
  /** A remedy in one tap: boxes to fill, and what with. `alone`: it is a finding, so it is never done along with the others. */
  fix?: { label: string; values: Record<string, unknown>; alone?: boolean; /** What it fills and with what, for a list of several. */ says?: string }
  /** Opens the pull from the project rather than a box. */
  pull?: boolean
  /** What the job has never been told is there: one press says so on the job, and fills the boxes here. */
  say?: Unsaid
}

/** Boxes a form cannot go out without, and ones it should not. The rest of the forms fall back on a short general list. */
const NEED: Record<string, { must: string[]; should: string[] }> = {
  eic: { must: ['siteAddress', 'workType', 'extent'], should: ['clientName', 'departures', 'nextInspection', 'zeHow', 'mainLocation', 'mainBs', 'mainRating'] },
  eicr: { must: ['siteAddress', 'extent'], should: ['clientName', 'reason', 'inspDateFrom', 'inspDateTo', 'agreedLimitations', 'generalCondition', 'nextInspectionDate', 'zeHow', 'mainLocation', 'mainBs', 'mainRating'] },
  meiwc: { must: ['siteAddress', 'extent'], should: ['clientName', 'dateCompleted', 'earthingAdequate', 'dbRef', 'circuitRef', 'devBs', 'devRating', 'liveCsa', 'cpcCsa'] },
  remedial: { must: ['siteAddress', 'reportNo', 'remedialResult'], should: ['clientName', 'reportDate'] },
}
const GENERAL = { must: ['siteAddress'], should: ['clientName', 'extent', 'circuitRef', 'dangerWhat', 'dangerAction', 'visitDate', 'isoDate', 'raDate', 'jobDate', 'dangerDate'] }

const short = (label: string) => (label.length > 64 ? `${label.slice(0, 61).trimEnd()}…` : label)
const list = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)
const n2 = (v: number) => String(Number(v.toFixed(2)))

/**
 * What to make of a measured Zs against the most the device allows. The figure
 * on the schedule is for a circuit at its working temperature; a reading taken
 * on a cold one should come to no more than four fifths of it, as on the Test
 * tab. Over the full figure, an RCD may still be what disconnects.
 */
function zsVerdict(zs: unknown, max: unknown, idn: unknown): { bad: boolean; text: string } | undefined {
  const v = reading(zs)
  const m = reading(max)
  if (v === undefined || m === undefined) return undefined
  const i = reading(idn)
  if (v > m) {
    if (i && v <= maxZsRcd(i)) return { bad: false, text: `Zs ${str(zs)} Ω is above the ${str(max)} Ω this device allows, so the circuit relies on its ${i} mA RCD to disconnect. Say so in the remarks.` }
    return { bad: true, text: `Zs ${str(zs)} Ω is above the maximum of ${str(max)} Ω.` }
  }
  if (v > Math.round(m * MEASURED_ZS_FACTOR * 100) / 100 && !(i && m >= maxZsRcd(i))) return { bad: false, text: `Zs ${str(zs)} Ω is within the maximum of ${str(max)} Ω, but above the ${n2(m * MEASURED_ZS_FACTOR)} Ω a reading on a cold circuit should come to. Check it.` }
  return undefined
}

/** Off the end of the tester's scale: an open circuit, or an RCD that never tripped. */
const offScale = (v: unknown) => (reading(v) ?? 0) >= OPEN_OHMS
const slow = (v: unknown, most: number) => (offScale(v) ? 'the RCD did not trip' : `RCD time of ${str(v)} ms is above ${most} ms`)
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

export function checkCertificate(form: FormDef, cert: Certificate, p: Project, today = localToday(), company?: Settings['company']): CheckRow[] {
  const out: CheckRow[] = []
  const data = cert.data
  const ids = fieldIds(form)
  const where = new Map<string, { section: string; def: FieldDef }>()
  for (const sec of form.sections) if (sec.kind === 'fields') for (const f of sec.fields) if (!where.has(f.id)) where.set(f.id, { section: sec.id, def: f })
  const first = form.sections[0]?.id ?? ''
  const add = (level: CheckRow['level'], text: string, section: string, field?: string, extra: Partial<CheckRow> = {}) => out.push({ level, text, section, field, ...extra })
  const empty = (id: string) => ids.has(id) && blank(data[id])
  // new work is being certified as complying; a report says what was found, failures included
  const certifies = form.id === 'eic' || form.id === 'meiwc'
  const fail: CheckRow['level'] = certifies ? 'error' : 'warn'
  const coded = certifies ? '' : ' Record it as an observation.'

  // ── the number ──
  if (blank(cert.number)) add('error', 'There is no certificate number.', first, 'number')
  else if (isDuplicate(cert, duplicateNumbers(p.certificates))) add('error', `The number ${cert.number} is already used by another certificate in this job. Give this one a number of its own.`, first, 'number')

  // ── who it is from ──
  if (company) {
    const gaps = ([['name', 'name'], ['address', 'address'], ['registration', 'registration number']] as const).filter(([k]) => !company[k].trim())
    if (gaps.length) add('warn', `It does not give your company’s ${list(gaps.map(([, w]) => w))}. Put ${gaps.length === 1 ? 'it' : 'them'} in once and ${gaps.length === 1 ? 'it goes' : 'they go'} on every certificate.`, 'company', `co-${gaps[0][0]}`)
  }

  // ── what a new job starts with, which nobody has said is what is there ──
  const st = supplyState(p)
  // a job with no build has nothing to offer: the figures it starts with are for calculations nobody has asked for
  const bare = !!p.only && !st.known
  // an amendment holds what went out, so it is not filled in from the job by a press for all of it
  const u = bare || cert.rev ? undefined : unsaidFor(p, cert)
  if (u?.text.length) {
    const box = u.supply.length ? FORM_BOX[u.supply[0]]! : 'mainBs'
    add('warn', `The job starts with these, and nobody has said yet that they are what is there: ${u.text.join('; ')}.`, where.get(box)?.section ?? first, where.has(box) ? box : undefined, { say: u })
  }

  // ── boxes that have to be filled in ──
  const need = NEED[form.id] ?? GENERAL
  /** What a press can put in one of them: the day it was done, more often than not, is today. */
  const offerFor = (id: string): Partial<CheckRow> => {
    if (id === 'departures') return { fix: { label: 'None', values: { departures: 'None' }, says: 'Departures: None' } }
    if (where.get(id)!.def.type !== 'date' || /^(next|last)/.test(id)) return {}
    return { fix: { label: 'Today', values: { [id]: today, ...(id === 'inspDateFrom' && empty('inspDateTo') ? { inspDateTo: today } : {}) }, alone: true } }
  }
  for (const [level, wanted] of [['error', need.must], ['warn', need.should]] as const)
    for (const id of wanted) if (empty(id)) add(level, `Nothing entered for “${short(where.get(id)!.def.label)}”.`, where.get(id)!.section, id, offerFor(id))

  // ── the supply: nothing is carried across unless it was entered, so say what is still to be confirmed ──
  const offer = supplyOffer(p)
  const sec = (id: string) => where.get(id)?.section ?? first
  const orUse = (fix: CheckRow['fix']): Partial<CheckRow> => (bare ? {} : { fix })
  // said once for all of them, where there is one press for all of them
  const unconfirmed = st.known || bare || u?.text.length ? '' : ' The job still holds the figures a new job starts with, which nobody has confirmed: use them only if they are what you found.'
  const reading2 = (id: 'ze' | 'ipf', name: string, unit: string, known: boolean) => {
    if (!ids.has(id)) return
    const startOnly = `The job only holds the figure a new job starts with (${offer[id]} ${unit}); use it only if it is what you measured or were told.`
    if (blank(data[id])) add('warn', `${name} is empty.${bare ? '' : known ? ` The job has ${offer[id]} ${unit}.` : ` ${startOnly}`}`, sec(id), id, orUse({ label: `Use ${offer[id]} ${unit}`, values: { [id]: offer[id] }, alone: true }))
    // a certificate from before unconfirmed figures were held back may be carrying one
    else if (!known && !cert.pulled && takesCircuits(form.id) && str(data[id]) === offer[id]) add('warn', `${name} ${offer[id]} ${unit} is the figure a new job starts with. Check it is what you measured or were told.`, sec(id), id)
  }
  if (cert.rev && blank(cert.reason)) add('warn', 'This is an amendment. Say why it was made: the reason is printed under the revision.', first, 'rev-reason')
  reading2('ze', form.id === 'meiwc' ? 'Ze (or Zdb)' : 'Ze', 'Ω', st.ze)
  reading2('ipf', 'Ipf', 'kA', st.pfc)
  if (empty('earthing')) add('warn', `No earthing arrangement is given.${unconfirmed}`, sec('earthing'), 'earthing', orUse({ label: `Use ${offer.earthing}`, values: { earthing: offer.earthing, ...(empty('meansEarthing') ? { meansEarthing: offer.meansEarthing } : {}) }, alone: !st.known, says: `Earthing: ${offer.earthing}` }))
  if (empty('polaritySupply')) add('warn', 'Supply polarity is not confirmed.', sec('polaritySupply'), 'polaritySupply', { fix: { label: 'Confirmed', values: { polaritySupply: 'Yes' }, alone: true } })
  if (empty('supplyBs') || empty('supplyRating'))
    add('warn', `The supply protective device is not filled in.${unconfirmed}`, sec('supplyBs'), empty('supplyBs') ? 'supplyBs' : 'supplyRating',
      orUse({ label: `Use ${[offer.supplyBs, offer.supplyType, `${offer.supplyRating} A`].filter(Boolean).join(' ')}`, values: { supplyBs: offer.supplyBs, supplyType: offer.supplyType, supplyRating: offer.supplyRating }, alone: !st.known, says: 'The supply protective device, as in the job' }),
    )
  if (empty('earthCsa') || empty('bondCsa'))
    add('warn', `The earthing and main bonding conductor sizes are not filled in.${unconfirmed}`, sec('earthCsa'), empty('earthCsa') ? 'earthCsa' : 'bondCsa',
      orUse({ label: `Use ${offer.earthCsa} mm² and ${offer.bondCsa} mm² copper`, values: { earthCsa: offer.earthCsa, bondCsa: offer.bondCsa, ...(ids.has('earthMaterial') ? { earthMaterial: offer.earthMaterial, bondMaterial: offer.bondMaterial } : {}) }, alone: !st.known, says: 'Earthing and bonding conductor sizes, as in the job' }),
    )
  if (ids.has('bondWater')) {
    const ticks = ['bondWater', 'bondGas', 'bondOil', 'bondSteel', 'bondLightning'].filter((k) => ids.has(k))
    if (!ticks.some((k) => data[k] === true || data[k] === 'Yes') && blank(data.bondOther)) {
      const mine = ticks.filter((k) => offer[k] === true)
      const names: Record<string, string> = { bondWater: 'water', bondGas: 'gas', bondOil: 'oil', bondSteel: 'structural steel' }
      add('warn', 'No main protective bonding is ticked. Tick what is bonded, or write under “other” that there is nothing to bond.', sec('bondWater'), 'bondWater', mine.length ? { fix: { label: `Tick ${list(mine.map((k) => names[k]))}, as in the job`, values: Object.fromEntries(mine.map((k) => [k, true])), says: `Bonded: ${list(mine.map((k) => names[k]))}, as in the job` } } : {})
    }
  }

  // ── a Minor Works certificate carries one circuit's readings in boxes of its own ──
  if (form.id === 'meiwc') {
    const gaps: string[] = []
    if (blank(data.r1r2) && blank(data.r2)) gaps.push('continuity (R1+R2 or R2)')
    if (blank(data.irLL) && blank(data.irLE)) gaps.push('insulation resistance')
    if (blank(data.polarity)) gaps.push('polarity')
    if (blank(data.zs)) gaps.push('Zs')
    const rcd = !blank(data.rcdIdn) && str(data.rcdIdn) !== 'N/A'
    if (rcd && blank(data.rcdMs)) gaps.push('RCD disconnection time')
    if (gaps.length) add('warn', `No ${list(gaps)} recorded for the circuit.`, 'circuit', blank(data.r1r2) && blank(data.r2) ? 'r1r2' : blank(data.irLL) && blank(data.irLE) ? 'irLL' : blank(data.polarity) ? 'polarity' : blank(data.zs) ? 'zs' : 'rcdMs')
    const zs = zsVerdict(data.zs, data.maxZs, data.rcdIdn)
    if (zs) add(zs.bad ? 'error' : 'warn', zs.text, 'circuit', 'zs')
    const ms = reading(data.rcdMs)
    const most = (reading(data.rcdDelay) ?? 0) > 0 ? RCD_S_MAX_MS : RCD_MAX_MS
    if (ms !== undefined && ms > most) add('error', `${upper(slow(data.rcdMs, most))}.`, 'circuit', 'rcdMs')
    for (const [id, name] of [['r1r2', 'R1+R2'], ['r2', 'R2'], ['ringR1', 'r1'], ['ringRn', 'rn'], ['ringR2', 'r2']]) if (offScale(data[id])) add('error', `${name} reads as an open circuit.`, 'circuit', id)
    const on = p.circuits.find((x) => x.id === cert.covers?.[0])
    const has: [boolean, string, string][] = [
      [rcd, 'rcdMs', 'The RCD time is marked N/A, but the circuit has an RCD.'],
      [on?.kind === 'ring', 'ringR1', 'The ring readings are marked N/A, but the circuit is a ring.'],
      [!!on?.afdd || data.afddFitted === 'Yes', 'afddBtn', 'The AFDD test is marked N/A, but one is fitted.'],
    ]
    for (const [here, id, text] of has) if (here && str(data[id]).trim() === 'N/A') add('warn', text, 'circuit', id)
    for (const k of ['irLL', 'irLE'] as const) {
      const v = reading(data[k])
      if (v !== undefined && v < IR_MIN_MOHM && !str(data[k]).trim().startsWith('>')) add('error', `Insulation resistance of ${str(data[k])} MΩ is below the ${IR_MIN_MOHM} MΩ minimum.`, 'circuit', k)
    }
    if (data.polarity === 'No') add('error', 'Polarity is recorded as not satisfactory.', 'circuit', 'polarity')
    if (data.earthingAdequate === 'No') add('error', 'The earthing and bonding are recorded as not adequate for the work.', 'earthing', 'earthingAdequate')
  }

  // ── expected figures carried over, and never measured ──
  const sched = form.sections.find((x) => x.kind === 'boards')
  const carried = [...(sched ? boards(data).flatMap((b, bi) => b.circuits.flatMap((r, ri) => expectedIn(r).map((k) => `b${bi}:r${ri}:${k}`))) : []), ...(form.id === 'meiwc' ? expectedIn(data) : [])]
  if (carried.length) {
    const one = carried.length === 1
    add('warn', `${carried.length} reading${one ? ' is the expected figure' : 's are expected figures'} worked out from the cable, not measured. ${one ? 'It prints' : 'They print'} with a ${EXPECTED_MARK} and a note that says so. Measure ${one ? 'it' : 'them'}, or say that this is what you measured.`, sched?.id ?? 'circuit', carried[0], { fix: { label: one ? 'I measured it' : 'I measured these', values: measuredAll(data), alone: true } })
  }

  // ── section by section ──
  const obs = observations(data)
  const hasObs = form.sections.some((s) => s.kind === 'observations')
  for (const s of form.sections) {
    if (s.kind === 'checklist') {
      const items = allItems(s, data).filter((i) => !i.head)
      const open = items.filter((i) => blank(data[chkKey(s.id, i.no)]) && !(isAdded(i.no) && !i.text.trim()))
      if (open.length) add('warn', `${s.title}: ${open.length === items.length ? 'nothing has been recorded' : `${open.length} item${open.length === 1 ? ' has' : 's have'} no outcome`}.`, s.id, chkKey(s.id, open[0].no))
      for (const i of items) if (isAdded(i.no) && !i.text.trim() && !blank(data[chkKey(s.id, i.no)])) add('warn', `${s.title}: added item ${itemLabel(i.no)} has an outcome but no description.`, s.id, chkKey(s.id, i.no))
      if (hasObs)
        for (const i of items) {
          const v = data[chkKey(s.id, i.no)]
          if (isCode(v) && !obs.some((o) => o.item === i.no)) {
            const row: ObsRow = { code: v, text: i.text, where: '', item: i.no }
            add('warn', `Item ${itemLabel(i.no)} is coded ${v} on the inspection schedule, but there is no observation for it.`, s.id, chkKey(s.id, i.no), { fix: { label: 'Add the observation', values: { obs: [...obs, row] }, says: `An observation for item ${itemLabel(i.no)}, coded ${v}` } })
          }
        }
    }
    if (s.kind === 'table' && !rows(data, s.id).length) add('warn', `${s.title}: nothing entered.`, s.id)
    if (s.kind === 'table' && form.id === 'remedial') {
      const lines = rows(data, s.id)
      const at = (i: number, col: string) => `t-${s.id}:r${i}:${col}`
      const open = lines.flatMap((x, i) => (TO_PUT_RIGHT.has(x.code) && x.done !== '✓' ? [i] : []))
      if (open.length && data.remedialResult === REMEDIAL_DONE) add('error', `${open.length} line${open.length === 1 ? ' is' : 's are'} not ticked as done, so it cannot say that everything has been put right.`, s.id, at(open[0], 'done'))
      const bare = lines.flatMap((x, i) => (x.done === '✓' && (blank(x.how) || blank(x.date)) ? [i] : []))
      if (bare.length) add('warn', `${bare.length} line${bare.length === 1 ? '' : 's'} ticked as done, with nothing about what was done or no date.`, s.id, at(bare[0], blank(lines[bare[0]].how) ? 'how' : 'date'))
    }
    if (s.kind === 'observations') {
      obs.forEach((o, i) => {
        if (blank(o.text)) add('error', `An observation coded ${o.code} has no description.`, s.id, `obs:${i}`)
        if (!o.item) return
        const sched = form.sections.find((x) => x.kind === 'checklist' && x.outcomes.includes('C1'))
        if (!sched) return
        // where an item has several observations it carries the most serious, and is spoken of once
        const code = codeFor(obs, o.item)
        const v = str(data[chkKey(sched.id, o.item)])
        if (v !== code && obs.findIndex((x) => x.item === o.item) === i) add('warn', `The observation for item ${itemLabel(o.item)} is ${code}, but the inspection schedule shows ${v || 'no outcome'} for that item.`, sched.id, chkKey(sched.id, o.item), { fix: { label: `Mark the item ${code}`, values: { [chkKey(sched.id, o.item)]: code }, says: `Item ${itemLabel(o.item)}: ${code}` } })
      })
      const loose = obs.flatMap((o, i) => (o.item ? [] : [{ o, i }]))
      if (loose.length && form.sections.some((x) => x.kind === 'checklist' && x.outcomes.includes('C1')))
        add('warn', `${loose.length === 1 ? `The ${loose[0].o.code} observation “${short(loose[0].o.text)}” does` : `${loose.length} observations do`} not say which item on the inspection schedule ${loose.length === 1 ? 'it is' : 'they are'} against, so the schedule may show that item as satisfactory. Choose the item.`, s.id, `obs:${loose[0].i}`)
    }
    if (s.kind === 'boards') {
      const scheds = boards(data)
      if (!scheds.length) add('warn', 'There is no schedule of circuit details and test results.', s.id, undefined, { pull: true })
      scheds.forEach((b, bi) => {
        const name = b.f.name || `Schedule ${bi + 1}`
        const head: [string, string][] = [
          ['zdb', 'Zdb'],
          ['ipf', 'Ipf'],
          ['polarity', 'supply polarity'],
        ]
        if (b.f.phases === '3') head.push(['phaseSeq', 'phase sequence'])
        if (!blank(b.f.spdType) && b.f.spdType !== 'N/A') head.push(['spdStatus', 'SPD status'])
        const missing = head.filter(([k]) => blank(b.f[k]))
        if (missing.length) add('warn', `${name}: no ${list(missing.map(([, n]) => n))} recorded.`, s.id, `b${bi}:${missing[0][0]}`)
        if (!b.circuits.length) add('warn', `${name}: no circuits listed.`, s.id, `b${bi}:name`)
        b.circuits.forEach((r, ri) => {
          const c = r.cid ? p.circuits.find((x) => x.id === r.cid) : undefined
          const label = `${name}, circuit ${r.no || ri + 1}${r.desc ? ` ${r.desc}` : ''}`
          const at = (col: string) => `b${bi}:r${ri}:${col}`
          if (isSpare(r)) return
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
          if (gaps.length) add('warn', `${label}: no ${list(gaps)}.`, s.id, at(firstGap))
          // "N/A" against something the circuit has, left from before it had it
          // one put down as not applicable in the project was meant
          const na = (cols: string[]) => cols.find((k) => (r[k] ?? '').trim() === 'N/A' && c?.test?.marks?.[k as ReadingKey] !== 'N/A')
          const hasRcd = c ? !!rcd && !rcd.up : reading(r.rcdIdn) !== undefined
          const wrong: [boolean, string[], string][] = [
            [hasRcd, ['rcdIdn', 'rcdMs', 'rcdBtn'], 'the RCD test is marked N/A, but the circuit has an RCD'],
            [c?.kind === 'ring', ['r1', 'rn', 'r2'], 'the ring readings are marked N/A, but the circuit is a ring'],
            [!!c?.afdd, ['afdd'], 'the AFDD test is marked N/A, but one is fitted'],
          ]
          for (const [here, cols, text] of wrong) if (here && na(cols)) add('warn', `${label}: ${text}.`, s.id, at(na(cols)!))
          const zs = zsVerdict(r.zs, r.maxZs, r.rcdIdn)
          if (zs) add(zs.bad ? fail : 'warn', `${label}: ${zs.text}${zs.bad ? coded : ''}`, s.id, at('zs'))
          for (const k of ['irLL', 'irLE']) {
            const v = reading(r[k])
            if (v !== undefined && v < IR_MIN_MOHM && !r[k].trim().startsWith('>')) add(fail, `${label}: insulation resistance of ${r[k]} MΩ is below the ${IR_MIN_MOHM} MΩ minimum.${coded}`, s.id, at(k))
          }
          if (r.pol === '✗') add(fail, `${label}: polarity is recorded as wrong.${coded}`, s.id, at('pol'))
          const ms = reading(r.rcdMs)
          // the board's own RCD may be a time-delayed one; an RCD of the circuit's own is not
          const delayed = c ? !!rcd?.delayed : !blank(r.rcdIdn) && r.rcdIdn === str(data.mainIdn) && (reading(data.mainDelay) ?? 0) > 0
          const most = delayed ? RCD_S_MAX_MS : RCD_MAX_MS
          if (ms !== undefined && ms > most) add(fail, `${label}: ${slow(r.rcdMs, most)}.${coded}`, s.id, at('rcdMs'))
          for (const [k, name] of [['r1r2', 'R1+R2'], ['r2only', 'R2'], ['r1', 'r1'], ['rn', 'rn'], ['r2', 'r2']]) if (offScale(r[k])) add(fail, `${label}: ${name} reads as an open circuit.${coded}`, s.id, at(k))
          if (r.rcdBtn === '✗') add(fail, `${label}: the RCD test button is recorded as not working.${coded}`, s.id, at('rcdBtn'))
        })
      })
      // readings left in the project from an earlier visit are not this inspection's
      const began = data.inspDateFrom
      const old = isDate(began) ? scheds.flatMap((b, bi) => b.circuits.flatMap((r, ri) => (isDate(r.tested) && r.tested < began ? [`b${bi}:r${ri}:r1r2`] : []))) : []
      if (old.length) add('warn', `${old.length} circuit${old.length === 1 ? ' has' : 's have'} readings taken before this inspection began. Test ${old.length === 1 ? 'it' : 'them'} again, or use “Start readings afresh” on the schedules.`, s.id, old[0])
    }
    if (s.kind === 'signatures') {
      for (const r of s.roles) {
        const name = str(data[sigKey(r.id, 'name')]).trim()
        const sig = str(data[sigKey(r.id, 'signature')])
        const date = data[sigKey(r.id, 'date')]
        if (OPTIONAL_ROLES.has(r.id) && !name && !sig) continue
        const f = `sig:${r.id}`
        if (!name) add('error', `${r.label}: no name.`, s.id, f)
        if (!sig) add('warn', `${r.label}: not signed on screen. Sign here, or accept this and sign the printed copy.`, s.id, f)
        if (!isDate(date)) add('warn', `${r.label}: no date beside the signature.`, s.id, f, { fix: { label: 'Today', values: { [sigKey(r.id, 'date')]: today }, says: `${r.label}: dated today` } })
        else if (date > today) add('warn', `${r.label}: the signature is dated in the future.`, s.id, f)
      }
    }
  }

  // ── a main switch that is an RCD ──
  const mainMs = ids.has('mainTime') ? reading(data.mainTime) : undefined
  const mainMost = (reading(data.mainDelay) ?? 0) > 0 ? RCD_S_MAX_MS : RCD_MAX_MS
  if (mainMs !== undefined && mainMs > mainMost) add(fail, `The main switch RCD took ${str(data.mainTime)} ms, which is above ${mainMost} ms.${coded}`, sec('mainTime'), 'mainTime')

  // ── the verdict against the codes ──
  if (form.assess && ids.has('overall')) {
    const a = form.assess(data)
    const overall = str(data.overall)
    const at = sec('overall')
    const use = a.level === 'ok' || a.level === 'bad' ? { fix: { label: `Use ${a.label}`, values: { overall: a.label }, alone: true } } : {}
    if (!overall) add('error', 'No overall assessment has been chosen.', at, 'overall', use)
    else if (a.level === 'bad' && overall !== 'UNSATISFACTORY') add('error', `C1 or C2 is recorded, so the overall assessment cannot be ${overall}.`, at, 'overall', use)
    else if (a.level === 'ok' && overall === 'UNSATISFACTORY') add('warn', 'Nothing is coded C1 or C2, yet the overall assessment is UNSATISFACTORY. Say why in the summary.', at, 'overall')
    else if (a.level === 'warn' && overall === 'SATISFACTORY') add('warn', 'FI is recorded. Be sure that what could not be established does not affect a SATISFACTORY assessment, and say so in the summary.', at, 'overall')
  }

  // ── dates that cannot be right ──
  const from = data.inspDateFrom
  const to = data.inspDateTo
  if (isDate(from) && isDate(to) && to < from) add('error', 'The inspection ends before it starts.', sec('inspDateTo'), 'inspDateTo')
  for (const id of ['inspDateTo', 'dateCompleted', 'visitDate']) if (ids.has(id) && isDate(data[id]) && (data[id] as string) > today) add('warn', `“${short(where.get(id)!.def.label)}” is in the future.`, sec(id), id)
  const next = data.nextInspectionDate
  if (ids.has('nextInspectionDate') && isDate(next) && next <= (isDate(to) ? to : today)) add('warn', 'The next inspection is recommended for a date that has already passed, or is not after this one.', sec('nextInspectionDate'), 'nextInspectionDate')

  // ── the project has moved on since the certificate was filled from it ──
  if (movedOn(p, cert))
    add('warn', 'Something in the job has changed since this certificate was last filled from it.', form.sections.find((s) => s.kind === 'boards')?.id ?? first, undefined, { pull: true })

  return [...out.filter((r) => r.level === 'error'), ...out.filter((r) => r.level === 'warn' && !cert.away?.includes(r.text))]
}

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
 * Gives the boxes as they would be, and what was done, for the button to say.
 */
export function quickFixes(form: FormDef, cert: Certificate, p: Project, today = localToday()): { data: Record<string, unknown>; done: string[] } {
  const c = { ...cert, data: { ...cert.data } }
  const done: string[] = []
  const tried = new Set<string>()
  // one at a time: putting one thing right can settle another, or change what it needs
  for (;;) {
    const r = checkCertificate(form, c, p, today).find((x) => x.fix && !x.fix.alone && !tried.has(x.text))
    if (!r) break
    tried.add(r.text)
    Object.assign(c.data, r.fix!.values)
    done.push(r.fix!.says ?? r.fix!.label)
  }
  return { data: c.data, done }
}
