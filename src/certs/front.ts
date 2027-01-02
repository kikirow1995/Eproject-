// The front of a certificate in a few words: where it is, how it came out, and the dates that count. It is at the top of the
// first page, and in what is said when it is sent. No forms are loaded for it.

import { inOneLine } from '../model/address'
import { dayWriter } from '../model/basics'
import type { Certificate, Project } from '../model/types'
import { addMonths, laidOn, nextDue } from './due'
import { nextKind, saysReference } from './names'
import { certNo } from './numbering'
import { boards, counted, hasReadings, manyOf, placeOn, rows, str } from './schema'
import { codesOn, isCoded, verdictOf, type Codes, type Judged, type Verdict } from './verdict'

export { hadBy } from './due'
export { codesOn, isCoded, judged, resultOf, tellBy, verdictOf } from './verdict'
export type { Codes } from './verdict'

const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)
const at = (v: string) => new Date(`${v}T12:00:00`)
// one of each is kept: a certificate asks for its days again at every letter that is typed in it
const [full, ofMonth, ofYear] = [dayWriter({ day: 'numeric', month: 'long', year: 'numeric' }), dayWriter({ day: 'numeric' }), dayWriter({ day: 'numeric', month: 'long' })]
/** A day in full: 24 December 2031. */
export const dayInFull = (v: string): string => (isDay(v) ? full(at(v)) : v)
/** From one day to another, with what they share said once: 3 to 5 March 2026. */
export function daysInFull(from: string, to: string): string {
  if (!isDay(from) || !isDay(to) || from === to) return dayInFull(from || to)
  const short = from.slice(0, 7) === to.slice(0, 7) ? ofMonth(at(from)) : from.slice(0, 4) === to.slice(0, 4) ? ofYear(at(from)) : dayInFull(from)
  return `${short} to ${dayInFull(to)}`
}

/** The first and the last day that what is on it was tested. Where some of it is from a visit long before, only the days of the last one. */
export function testedOn(d: Record<string, unknown>): [string, string] | undefined {
  const days = [...boards(d).flatMap((b) => b.circuits.filter(hasReadings).map((r) => r.tested)), ...rows(d, 'items').map((r) => r.date)].filter(isDay).sort()
  const last = days[days.length - 1]
  return last ? [days.find((x) => addMonths(x, 1) >= last)!, last] : undefined
}

export interface Front {
  /** On one line. */
  address: string
  /** Who it is for. */
  who: string
  /** How it came out, in the words of the certificate. */
  result?: Verdict
  /** Only on a report that codes what was found. */
  codes?: Codes
  /** What it is, and when: a label and what stands under it. */
  facts: [string, string][]
}

type Data = Record<string, unknown>
const day = (d: Data, id: string) => dayInFull(str(d[id]))
const list = (...parts: unknown[]) => parts.map((x) => str(x).trim()).filter(Boolean)
const time = (a: unknown, b: unknown) => [str(a), str(b)].filter(Boolean).join(' to ')
/** How many lines a table has, where it has any. */
const many = (d: Data, id: string) => (rows(d, id).length ? String(rows(d, id).length) : '')
const fireKind = (d: Data): [string, string][] => [['Category', manyOf(d.fireCategory).join(', ')]]

/** What stands on the front of each kind, besides when it was issued. */
const FACTS: Record<string, (d: Data) => [string, string][]> = {
  eicr: (d) => [['Inspected', daysInFull(str(d.inspDateFrom), str(d.inspDateTo))]],
  eic: (d) => [['The work', str(d.workType)]],
  meiwc: (d) => [['Circuit', list(d.circuitNo, d.circuitRef).join('. ')], ['Completed', day(d, 'dateCompleted')]],
  'meiwc-many': (d) => [['Completed', day(d, 'dateCompleted')]],
  visual: (d) => [['Inspected', day(d, 'inspDateFrom')]],
  remedial: (d) => [['Follows report', str(d.reportNo)], ['Report dated', day(d, 'reportDate')]],
  'fire-design': fireKind,
  'fire-install': fireKind,
  'fire-commission': fireKind,
  'fire-accept': fireKind,
  'fire-verify': fireKind,
  'fire-modify': fireKind,
  'fire-devices': (d) => [['Devices', many(d, 'devices')]],
  'fire-service': (d) => [['Visited', day(d, 'visitDate')], ['Visit', str(d.visitType)]],
  'fire-domestic': (d) => [['Grade and category', list(d.fireGrade, d.fireCategoryDom).join(', ')]],
  'fire-domestic-service': (d) => [['Visited', day(d, 'visitDate')], ['Grade and category', list(d.fireGrade, d.fireCategoryDom).join(', ')]],
  extinguishers: (d) => [['Serviced', day(d, 'visitDate')], ['Extinguishers', many(d, 'extinguishers')]],
  'el-completion': (d) => [['System', str(d.elType)]],
  'el-small': (d) => [['System', str(d.elType)]],
  'el-existing': (d) => [['System', str(d.elType)]],
  // one that could not be got at is on the list, and was not tested
  'el-monthly': (d) => [['Tested', day(d, 'visitDate')], ['Fittings tested', String(rows(d, 'fittings').filter((r) => [r.normal, r.charge, r.lamp].some((v) => v === '✓' || v === '✗')).length || '')]],
  'el-devices': (d) => [['Fittings', many(d, 'fittings')]],
  'el-periodic': (d) => [['Tested', day(d, 'visitDate')], ['Test', str(d.testType)]],
  ev: (d) => [['Charge point', list(d.evMake, d.evModel).join(' ')]],
  // one of a system that has been there for years is known by the day it was looked at: when it was put in may not be known
  pv: (d) => [['Rated power', d.pvRated ? `${str(d.pvRated)} kWp` : ''], d.pvVerify === 'Periodic verification' ? ['Inspected', day(d, 'visitDate')] : ['Commissioned', day(d, 'pvCommissioned').replace(/^N\/A$/, '')]],
  'pv-array': (d) => [['Tested', day(d, 'visitDate')], ['Strings', many(d, 'strings')]],
  'pv-inspect': (d) => [['Inspected', day(d, 'visitDate')]],
  'pv-check': (d) => [['Checked', day(d, 'visitDate')]],
  'pv-handover': (d) => [['Commissioned', day(d, 'pvCommissioned')]],
  sseg: (d) => [['Commissioned', day(d, 'pvCommissioned')], ['MPAN', str(d.mpan)]],
  danger: (d) => [['Found', list(day(d, 'dangerDate'), d.dangerTime).join(', ')], ['Where', str(d.dangerWhere)]],
  isolation: (d) => [['Isolated', list(day(d, 'isoDate'), d.isoTime).join(', ')], ['Circuit', str(d.circuitRef)]],
  risk: (d) => [['Assessed', day(d, 'raDate')]],
  handover: (d) => [['Date', day(d, 'jobDate')], ['On site', time(d.jobArrive, d.jobLeave)], ['Job number', str(d.jobRef)]],
  pat: (d) => [['Tested', day(d, 'visitDate')], ['Items tested', (counted('patTested', d) ?? str(d.patTested)).replace(/^0$/, '')]],
  'sheet-board': (d) => [['Belongs with', str(d.belongsTo)]],
  'sheet-deviations': (d) => [['Belongs with', str(d.belongsTo)]],
  'sheet-comments': (d) => [['Belongs with', str(d.belongsTo)]],
  'sheet-observations': (d) => [['Belongs with', str(d.belongsTo)]],
}
/** The periodic one for emergency lighting is the same, but that those on the layouts before this one went out with "test" on them. */
const nextIs = (c: Judged) => (c.formId === 'el-periodic' && laidOn(c) < 3 ? 'test' : nextKind(c.formId))

export function frontOf(c: Certificate, p?: Pick<Project, 'siteAddress' | 'sitePostcode' | 'client'> & { ref?: string }): Front {
  const d = c.data
  // one that has gone out says what it did on the day, and one from before it was on them says nothing
  const job = (c.status === 'issued' ? c.snapshot?.job : c.from ? '' : p?.ref)?.trim()
  const on = (v: unknown) => str(v).split('\n').map((x) => x.trim().replace(/,+$/, '')).filter(Boolean).join(', ')
  const next = nextDue(c)
  const own = (FACTS[c.formId]?.(d) ?? []).filter(([, v]) => v.trim()).map(([k, v]): [string, string] => [k === 'Job number' && saysReference(c) ? 'Job reference' : k, v])
  const issued = c.issued ? dayInFull(c.issued) : ''
  return {
    address: inOneLine(placeOn(d)) || inOneLine(p?.siteAddress, p?.sitePostcode),
    who: on(d.clientName) || p?.client.name.trim() || '',
    result: verdictOf(c),
    ...(c.formId === 'eicr' || (isCoded(c.formId) && Object.values(codesOn(d)).some(Boolean)) ? { codes: codesOn(d) } : {}),
    facts: [
      ...own,
      // the same day is not said twice
      ...(issued && !own.some(([, v]) => v.startsWith(issued) || v.endsWith(issued)) ? [['Issued', issued] as [string, string]] : []),
      ...(next ? [[nextIs(c) ? `Next ${nextIs(c)} by` : 'Next due', dayInFull(next)] as [string, string]] : []),
      ...(job && !own.some(([k]) => k === 'Job number') ? [['Job number', job] as [string, string]] : []),
    ],
  }
}

/** "10 years or change of occupancy": the date is only the last day for it. */
const CHANGES_HANDS = /occup|tenan/i
const again = (c: Judged): string => (nextIs(c) === 'inspection' ? 'It should next be inspected' : `The next ${nextIs(c) ?? 'one'} is due`)

/** How it came out, as it is said to the customer. */
function cameOut(c: Judged): string {
  const v = verdictOf(c)
  if (!v) return ''
  const ok = v.cls === 'ok'
  switch (c.formId) {
    case 'eicr':
    case 'visual': {
      const { C1, C2, FI } = codesOn(c.data)
      const n = C1 + C2 + FI
      return ok ? 'The result is satisfactory.' : `The result is unsatisfactory${n ? `: ${n === 1 ? 'one thing on it needs' : `${n} things on it need`} putting right or looking into` : ''}.`
    }
    case 'remedial':
      return ok ? 'Everything that needed putting right has been done.' : 'Some of it is still to be done, and is listed on it.'
    case 'fire-service':
      if (v.label === 'FULLY OPERATIONAL') return 'The system was left fully working.'
      if (v.label === 'NOT FULLY OPERATIONAL') return 'The system is not fully working: what it needs is on the certificate.'
      break
    case 'el-periodic':
      return ok ? 'The result is satisfactory.' : 'The result is not satisfactory: what was found is on the certificate.'
    case 'danger':
      return 'Please read it straight away. It says what is dangerous, and what has to be done about it.'
    case 'pat':
      return ok ? 'Everything tested passed.' : `${v.label.split(' ')[0]} of the things tested failed.`
  }
  return ok ? 'The result is satisfactory.' : 'The result is not satisfactory: what was found is on it.'
}

/** Who it is a notice for, where that is not the client: the network operator is told of generation by it, and the client has a copy. */
export const noticeTo = (c: Pick<Certificate, 'formId' | 'data'>): string => (c.formId !== 'sseg' ? '' : str(/^Independent/.test(str(c.data.dno)) ? c.data.dnoOther : c.data.dno).trim())
/** What they look it up by. */
function noticeSays(d: Data): string {
  const [on, no] = [day(d, 'pvCommissioned'), str(d.mpan).trim()]
  return `It is the notice under ${str(d.gUnder) || 'G98'}${on ? ` of what was commissioned on ${on}` : ''}.${no ? ` The supply number is ${no}.` : ''}`
}

/** The few words that go with it when it is sent: what it is, how it came out and when the next one is due. `what`: its name and number; `to`: whom it is sent to, where that is not the client on it. */
export function coverText(c: Certificate, p: Pick<Project, 'siteAddress' | 'sitePostcode' | 'client'>, what: string, company: string, to?: string): string {
  const { address, who: client } = frontOf(c, p)
  const who = (to ?? client).trim()
  const place = address.split(',')[0].trim()
  const issued = c.status === 'issued'
  const next = issued ? nextDue(c) : undefined
  const said = [`${issued ? 'Here is' : 'This is a draft of'} the ${what}${place ? ` for ${place}` : ''}.`, who && who === noticeTo(c) && noticeSays(c.data), issued && cameOut(c), next && `${again(c)} by ${dayInFull(next)}${CHANGES_HANDS.test(str(c.data.nextInspection ?? c.data.nextInterval ?? c.data.nextInspectionDate)) ? ', or when the occupier changes if that is sooner' : ''}.`]
  return [who && `Hello ${who},`, said.filter(Boolean).join(' '), company.trim()].filter(Boolean).join('\n\n')
}

/** What its file goes by: what it is first, so that in a folder on a phone each kind is together, then its number and where it is. */
export function fileName(c: Pick<Certificate, 'number' | 'rev'>, short: string, place: string): string {
  const no = certNo(c).trim()
  const what = no.toLowerCase().includes(short.toLowerCase()) ? '' : short
  return [what, no, place].filter(Boolean).join(' ').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 120) || 'Certificate'
}
