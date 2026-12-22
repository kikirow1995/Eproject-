// The check before issue: what is missing from a certificate, and what on it
// does not agree with itself. Errors have to be put right before it can be
// issued; warnings are for the person issuing it to look at and accept.

import { today as localToday } from '../model/ops'
import type { Certificate, Project } from '../model/types'
import { fieldIds, supplyOffer, supplyState } from './autofill'
import { readingsMark, takesCircuits } from './covers'
import { duplicateNumbers, isDuplicate } from './numbering'
import { allItems, blank, boards, chkKey, isAdded, isCode, itemLabel, observations, reading, rows, sigKey, str, type FieldDef, type FormDef, type ObsRow } from './schema'

export interface CheckRow {
  level: 'error' | 'warn'
  text: string
  /** Where to go to put it right: the section, and the box in it (the editor marks boxes with the same names). */
  section: string
  field?: string
  /** A remedy in one tap: boxes to fill, and what with. */
  fix?: { label: string; values: Record<string, unknown> }
  /** Opens the pull from the project rather than a box. */
  pull?: boolean
}

/** Boxes a form cannot go out without, and ones it should not. The rest of the forms fall back on a short general list. */
const NEED: Record<string, { must: string[]; should: string[] }> = {
  eic: { must: ['siteAddress', 'workType', 'extent'], should: ['clientName', 'departures', 'nextInspection', 'zeHow', 'mainLocation', 'mainBs', 'mainRating'] },
  eicr: { must: ['siteAddress', 'extent'], should: ['clientName', 'reason', 'inspDateFrom', 'inspDateTo', 'agreedLimitations', 'generalCondition', 'nextInspectionDate', 'zeHow', 'mainLocation', 'mainBs', 'mainRating'] },
  meiwc: { must: ['siteAddress', 'extent'], should: ['clientName', 'dateCompleted', 'earthingAdequate', 'dbRef', 'circuitRef', 'devBs', 'devRating', 'liveCsa', 'cpcCsa'] },
}
const GENERAL = { must: ['siteAddress'], should: ['clientName', 'extent', 'circuitRef', 'dangerWhat', 'dangerAction', 'visitDate', 'isoDate', 'raDate', 'jobDate', 'dangerDate'] }

const OPTIONAL_ROLES = new Set(['customer', 'authoriser', 'restored'])

const short = (label: string) => (label.length > 64 ? `${label.slice(0, 61).trimEnd()}…` : label)
const list = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

export function checkCertificate(form: FormDef, cert: Certificate, p: Project, today = localToday()): CheckRow[] {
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

  // ── boxes that have to be filled in ──
  const need = NEED[form.id] ?? GENERAL
  for (const id of need.must) if (empty(id)) add('error', `Nothing entered for “${short(where.get(id)!.def.label)}”.`, where.get(id)!.section, id)
  for (const id of need.should) if (empty(id)) add('warn', `Nothing entered for “${short(where.get(id)!.def.label)}”.`, where.get(id)!.section, id, id === 'departures' ? { fix: { label: 'None', values: { departures: 'None' } } } : {})

  // ── the supply: nothing is carried across unless it was entered, so say what is still to be confirmed ──
  const st = supplyState(p)
  const offer = supplyOffer(p)
  const sec = (id: string) => where.get(id)?.section ?? first
  const unconfirmed = st.known ? '' : ' The project still holds the figures a new job starts with, which nobody has confirmed: use them only if they are what you found.'
  const reading2 = (id: 'ze' | 'ipf', name: string, unit: string, known: boolean) => {
    if (!ids.has(id)) return
    const startOnly = `The project only holds the figure a new job starts with (${offer[id]} ${unit}); use it only if it is what you measured or were told.`
    if (blank(data[id])) add('warn', `${name} is empty. ${known ? `The project has ${offer[id]} ${unit}.` : startOnly}`, sec(id), id, { fix: { label: `Use ${offer[id]} ${unit}`, values: { [id]: offer[id] } } })
    // a certificate from before unconfirmed figures were held back may be carrying one
    else if (!known && !cert.pulled && takesCircuits(form.id) && str(data[id]) === offer[id]) add('warn', `${name} ${offer[id]} ${unit} is the figure a new job starts with. Check it is what you measured or were told.`, sec(id), id)
  }
  reading2('ze', form.id === 'meiwc' ? 'Ze (or Zdb)' : 'Ze', 'Ω', st.ze)
  reading2('ipf', 'Ipf', 'kA', st.pfc)
  if (empty('earthing')) add('warn', `No earthing arrangement is given.${unconfirmed}`, sec('earthing'), 'earthing', { fix: { label: `Use ${offer.earthing}`, values: { earthing: offer.earthing, ...(empty('meansEarthing') ? { meansEarthing: offer.meansEarthing } : {}) } } })
  if (empty('polaritySupply')) add('warn', 'Supply polarity is not confirmed.', sec('polaritySupply'), 'polaritySupply', { fix: { label: 'Confirmed', values: { polaritySupply: 'Yes' } } })
  if (empty('supplyBs') || empty('supplyRating'))
    add('warn', `The supply protective device is not filled in.${unconfirmed}`, sec('supplyBs'), empty('supplyBs') ? 'supplyBs' : 'supplyRating', {
      fix: { label: `Use ${[offer.supplyBs, offer.supplyType, `${offer.supplyRating} A`].filter(Boolean).join(' ')}`, values: { supplyBs: offer.supplyBs, supplyType: offer.supplyType, supplyRating: offer.supplyRating } },
    })
  if (empty('earthCsa') || empty('bondCsa'))
    add('warn', `The earthing and main bonding conductor sizes are not filled in.${unconfirmed}`, sec('earthCsa'), empty('earthCsa') ? 'earthCsa' : 'bondCsa', {
      fix: { label: `Use ${offer.earthCsa} mm² and ${offer.bondCsa} mm² copper`, values: { earthCsa: offer.earthCsa, bondCsa: offer.bondCsa, ...(ids.has('earthMaterial') ? { earthMaterial: offer.earthMaterial, bondMaterial: offer.bondMaterial } : {}) } },
    })
  if (ids.has('bondWater')) {
    const ticks = ['bondWater', 'bondGas', 'bondOil', 'bondSteel', 'bondLightning'].filter((k) => ids.has(k))
    if (!ticks.some((k) => data[k] === true || data[k] === 'Yes') && blank(data.bondOther)) {
      const mine = ticks.filter((k) => offer[k] === true)
      const names: Record<string, string> = { bondWater: 'water', bondGas: 'gas', bondOil: 'oil', bondSteel: 'structural steel' }
      add('warn', 'No main protective bonding is ticked. Tick what is bonded, or write under “other” that there is nothing to bond.', sec('bondWater'), 'bondWater', mine.length ? { fix: { label: `Tick ${list(mine.map((k) => names[k]))}, as in the project`, values: Object.fromEntries(mine.map((k) => [k, true])) } } : {})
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
    const zs = reading(data.zs)
    const max = reading(data.maxZs)
    if (zs !== undefined && max !== undefined && zs > max) add('error', `Zs ${str(data.zs)} Ω is above the maximum of ${str(data.maxZs)} Ω.`, 'circuit', 'zs')
    for (const k of ['irLL', 'irLE'] as const) {
      const v = reading(data[k])
      if (v !== undefined && v < 1 && !str(data[k]).trim().startsWith('>')) add('error', `Insulation resistance of ${str(data[k])} MΩ is below the 1 MΩ minimum.`, 'circuit', k)
    }
    if (data.polarity === 'No') add('error', 'Polarity is recorded as not satisfactory.', 'circuit', 'polarity')
    if (data.earthingAdequate === 'No') add('error', 'The earthing and bonding are recorded as not adequate for the work.', 'earthing', 'earthingAdequate')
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
            add('warn', `Item ${itemLabel(i.no)} is coded ${v} on the inspection schedule, but there is no observation for it.`, s.id, chkKey(s.id, i.no), { fix: { label: 'Add the observation', values: { obs: [...obs, row] } } })
          }
        }
    }
    if (s.kind === 'table' && !rows(data, s.id).length) add('warn', `${s.title}: nothing entered.`, s.id)
    if (s.kind === 'observations') {
      obs.forEach((o, i) => {
        if (blank(o.text)) add('error', `An observation coded ${o.code} has no description.`, s.id, `obs:${i}`)
        if (!o.item) return
        const sched = form.sections.find((x) => x.kind === 'checklist' && x.outcomes.includes('C1'))
        if (!sched) return
        const v = str(data[chkKey(sched.id, o.item)])
        if (v !== o.code) add('warn', `The observation for item ${itemLabel(o.item)} is ${o.code}, but the inspection schedule shows ${v || 'no outcome'} for that item.`, sched.id, chkKey(sched.id, o.item), { fix: { label: `Mark the item ${o.code}`, values: { [chkKey(sched.id, o.item)]: o.code } } })
      })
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
          // a spare way has nothing to test
          if (/^spare\b/i.test((r.desc ?? '').trim()) && blank(r.zs) && blank(r.r1r2)) return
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
          if (!blank(r.rcdIdn) && r.rcdIdn !== 'N/A') {
            miss(['rcdMs'], 'RCD time')
            miss(['rcdBtn'], 'RCD test button')
          }
          if (gaps.length) add('warn', `${label}: no ${list(gaps)}.`, s.id, at(firstGap))
          const zs = reading(r.zs)
          const max = reading(r.maxZs)
          if (zs !== undefined && max !== undefined && zs > max) add(fail, `${label}: Zs ${r.zs} Ω is above the maximum of ${r.maxZs} Ω.${coded}`, s.id, at('zs'))
          for (const k of ['irLL', 'irLE']) {
            const v = reading(r[k])
            if (v !== undefined && v < 1 && !r[k].trim().startsWith('>')) add(fail, `${label}: insulation resistance of ${r[k]} MΩ is below the 1 MΩ minimum.${coded}`, s.id, at(k))
          }
          if (r.pol === '✗') add(fail, `${label}: polarity is recorded as wrong.${coded}`, s.id, at('pol'))
          const ms = reading(r.rcdMs)
          if (ms !== undefined && ms > 300) add(fail, `${label}: RCD time of ${r.rcdMs} ms is above 300 ms.${coded}`, s.id, at('rcdMs'))
          if (r.rcdBtn === '✗') add(fail, `${label}: the RCD test button is recorded as not working.${coded}`, s.id, at('rcdBtn'))
        })
      })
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
        if (!isDate(date)) add('warn', `${r.label}: no date beside the signature.`, s.id, f, { fix: { label: 'Today', values: { [sigKey(r.id, 'date')]: today } } })
        else if (date > today) add('warn', `${r.label}: the signature is dated in the future.`, s.id, f)
      }
    }
  }

  // ── the verdict against the codes ──
  if (form.assess && ids.has('overall')) {
    const a = form.assess(data)
    const overall = str(data.overall)
    const at = sec('overall')
    const use = a.level === 'ok' || a.level === 'bad' ? { fix: { label: `Use ${a.label}`, values: { overall: a.label } } } : {}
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
  if (cert.pulled && takesCircuits(form.id) && cert.pulled.mark !== readingsMark(p, cert.covers))
    add('warn', 'The project’s circuits or readings have changed since this certificate was last filled from it.', form.sections.find((s) => s.kind === 'boards')?.id ?? first, undefined, { pull: true })

  return [...out.filter((r) => r.level === 'error'), ...out.filter((r) => r.level === 'warn')]
}

export const checkCounts = (list: readonly CheckRow[]) => ({ errors: list.filter((r) => r.level === 'error').length, warnings: list.filter((r) => r.level === 'warn').length })
