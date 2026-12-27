// The front of a certificate in a few words: where it is, how it came out, and the dates that count. It is at the top of the
// first page, and in what is said when it is sent. No forms are loaded for it.

import { inOneLine } from '../model/address'
import type { Certificate, Project } from '../model/types'
import { addMonths, nextDue } from './due'
import { REMEDIAL_DONE } from './names'
import { certNo } from './numbering'
import { EICR_ITEMS } from './schedules'
import { allItems, boards, chkKey, CODED, counted, hasReadings, isCode, observations, placeOn, rows, str } from './schema'

export type Codes = Record<'C1' | 'C2' | 'C3' | 'FI', number>

/** How many of each code a condition report has. An item of its schedule that is coded counts too, unless an observation stands for it. */
export function codesOn(data: Record<string, unknown>): Codes {
  const n: Codes = { C1: 0, C2: 0, C3: 0, FI: 0 }
  const list = observations(data)
  for (const o of list) if (isCode(o.code)) n[o.code]++
  const stood = new Set(list.map((o) => o.item))
  for (const it of allItems({ id: CODED, items: EICR_ITEMS }, data)) {
    const v = data[chkKey(CODED, it.no)]
    if (!it.head && isCode(v) && !stood.has(it.no)) n[v]++
  }
  return n
}

const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)
const said = (v: string, o: Intl.DateTimeFormatOptions) => new Date(`${v}T12:00:00`).toLocaleDateString('en-GB', o)
/** A day in full: 24 December 2031. */
export const dayInFull = (v: string): string => (isDay(v) ? said(v, { day: 'numeric', month: 'long', year: 'numeric' }) : v)
/** From one day to another, with what they share said once: 3 to 5 March 2026. */
export function daysInFull(from: string, to: string): string {
  if (!isDay(from) || !isDay(to) || from === to) return dayInFull(from || to)
  const short = from.slice(0, 7) === to.slice(0, 7) ? said(from, { day: 'numeric' }) : from.slice(0, 4) === to.slice(0, 4) ? said(from, { day: 'numeric', month: 'long' }) : dayInFull(from)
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
  result?: { label: string; cls: 'ok' | 'bad' | 'warn' }
  /** Only on a report that codes what was found. */
  codes?: Codes
  /** What it is, and when: a label and what stands under it. */
  facts: [string, string][]
}

type Data = Record<string, unknown>
const day = (d: Data, id: string) => dayInFull(str(d[id]))
const list = (...parts: unknown[]) => parts.map((x) => str(x).trim()).filter(Boolean)
const time = (a: unknown, b: unknown) => [str(a), str(b)].filter(Boolean).join(' to ')

/** What stands on the front of each kind, besides when it was issued. */
const FACTS: Record<string, (d: Data) => [string, string][]> = {
  eicr: (d) => [['Inspected', daysInFull(str(d.inspDateFrom), str(d.inspDateTo))]],
  eic: (d) => [['The work', str(d.workType)]],
  meiwc: (d) => [['Circuit', str(d.circuitRef)], ['Completed', day(d, 'dateCompleted')]],
  remedial: (d) => [['Follows report', str(d.reportNo)], ['Report dated', day(d, 'reportDate')]],
  'fire-install': (d) => [['Category', str(d.fireCategory)]],
  'fire-commission': (d) => [['Category', str(d.fireCategory)]],
  'fire-service': (d) => [['Visited', day(d, 'visitDate')], ['Visit', str(d.visitType)]],
  'fire-domestic': (d) => [['Grade and category', list(d.fireGrade, d.fireCategoryDom).join(', ')]],
  'el-completion': (d) => [['System', str(d.elType)]],
  'el-periodic': (d) => [['Tested', day(d, 'visitDate')], ['Test', str(d.testType)]],
  ev: (d) => [['Charge point', list(d.evMake, d.evModel).join(' ')]],
  pv: (d) => [['Rated power', d.pvRated ? `${str(d.pvRated)} kWp` : ''], ['Commissioned', day(d, 'pvCommissioned')]],
  danger: (d) => [['Found', list(day(d, 'dangerDate'), d.dangerTime).join(', ')], ['Where', str(d.dangerWhere)]],
  isolation: (d) => [['Isolated', list(day(d, 'isoDate'), d.isoTime).join(', ')], ['Circuit', str(d.circuitRef)]],
  risk: (d) => [['Assessed', day(d, 'raDate')]],
  handover: (d) => [['Date', day(d, 'jobDate')], ['On site', time(d.jobArrive, d.jobLeave)], ['Job reference', str(d.jobRef)]],
  pat: (d) => [['Tested', day(d, 'visitDate')], ['Items tested', (counted('patTested', d) ?? str(d.patTested)).replace(/^0$/, '')]],
}
/** What the next one is called. */
const NEXT: Record<string, string> = { eic: 'Next inspection by', eicr: 'Next inspection by', 'fire-service': 'Next service by', 'el-periodic': 'Next test by', pat: 'Next test by' }

/** How it came out, going by what is said on it. */
export function verdictOf(c: Pick<Certificate, 'formId' | 'data'>): Front['result'] {
  const d = c.data
  const v = (id: string) => str(d[id]).trim()
  switch (c.formId) {
    case 'eicr':
      return v('overall') ? { label: v('overall'), cls: /unsat/i.test(v('overall')) ? 'bad' : 'ok' } : undefined
    case 'remedial':
      return v('remedialResult') ? (v('remedialResult') === REMEDIAL_DONE ? { label: 'ALL PUT RIGHT', cls: 'ok' } : { label: 'PART DONE', cls: 'warn' }) : undefined
    case 'fire-service':
      return v('systemOperational') ? (v('systemOperational') === 'No' ? { label: 'NOT FULLY OPERATIONAL', cls: 'bad' } : { label: 'FULLY OPERATIONAL', cls: 'ok' }) : undefined
    case 'el-periodic':
      return v('systemOperational') ? (v('systemOperational') === 'No' ? { label: 'NOT SATISFACTORY', cls: 'bad' } : { label: 'SATISFACTORY', cls: 'ok' }) : undefined
    case 'danger':
      return v('dangerCode') ? { label: /^C1/.test(v('dangerCode')) ? 'C1 DANGER PRESENT' : 'C2 POTENTIALLY DANGEROUS', cls: 'bad' } : undefined
    case 'pat': {
      const [tested, failed] = ['patTested', 'patFailed'].map((id) => Number(counted(id, d) ?? v(id)) || 0)
      return failed ? { label: `${failed} FAILED`, cls: 'bad' } : tested ? { label: 'ALL PASSED', cls: 'ok' } : undefined
    }
  }
  return undefined
}

export function frontOf(c: Certificate, p?: Pick<Project, 'siteAddress' | 'sitePostcode' | 'client'>): Front {
  const d = c.data
  const on = (v: unknown) => str(v).split('\n').map((x) => x.trim().replace(/,+$/, '')).filter(Boolean).join(', ')
  const next = nextDue(c)
  const own = (FACTS[c.formId]?.(d) ?? []).filter(([, v]) => v.trim())
  const issued = c.issued ? dayInFull(c.issued) : ''
  return {
    address: inOneLine(placeOn(d)) || inOneLine(p?.siteAddress, p?.sitePostcode),
    who: on(d.clientName) || p?.client.name.trim() || '',
    result: verdictOf(c),
    ...(c.formId === 'eicr' ? { codes: codesOn(d) } : {}),
    facts: [
      ...own,
      // the same day is not said twice
      ...(issued && !own.some(([, v]) => v.startsWith(issued) || v.endsWith(issued)) ? [['Issued', issued] as [string, string]] : []),
      ...(next ? [[NEXT[c.formId] ?? 'Next due', dayInFull(next)] as [string, string]] : []),
    ],
  }
}

const AGAIN: Record<string, string> = { eic: 'It should next be inspected', eicr: 'It should next be inspected', 'fire-service': 'The next service is due', 'el-periodic': 'The next test is due', pat: 'The next test is due' }

/** How it came out, as it is said to the customer. */
function cameOut(c: Pick<Certificate, 'formId' | 'data'>): string {
  const v = verdictOf(c)
  if (!v) return ''
  const ok = v.cls === 'ok'
  switch (c.formId) {
    case 'eicr': {
      const { C1, C2, FI } = codesOn(c.data)
      const n = C1 + C2 + FI
      return ok ? 'The result is satisfactory.' : `The result is unsatisfactory${n ? `: ${n === 1 ? 'one thing on it needs' : `${n} things on it need`} putting right or looking into` : ''}.`
    }
    case 'remedial':
      return ok ? 'Everything that needed putting right has been done.' : 'Some of it is still to be done, and is listed on it.'
    case 'fire-service':
      return ok ? 'The system was left fully working.' : 'The system is not fully working: what it needs is on the certificate.'
    case 'el-periodic':
      return ok ? 'The result is satisfactory.' : 'The result is not satisfactory: what was found is on the certificate.'
    case 'danger':
      return 'Please read it straight away. It says what is dangerous, and what has to be done about it.'
    case 'pat':
      return ok ? 'Everything tested passed.' : `${v.label.split(' ')[0]} of the things tested failed.`
  }
  return ''
}

/** The few words that go with it when it is sent: what it is, how it came out and when the next one is due. `what`: its name and number; `to`: whom it is sent to, where that is not the client on it. */
export function coverText(c: Certificate, p: Pick<Project, 'siteAddress' | 'sitePostcode' | 'client'>, what: string, company: string, to?: string): string {
  const { address, who: client } = frontOf(c, p)
  const who = (to ?? client).trim()
  const place = address.split(',')[0].trim()
  const issued = c.status === 'issued'
  const next = issued ? nextDue(c) : undefined
  const said = [`${issued ? 'Here is' : 'This is a draft of'} the ${what}${place ? ` for ${place}` : ''}.`, issued && cameOut(c), next && `${AGAIN[c.formId] ?? 'The next one is due'} by ${dayInFull(next)}.`]
  return [who && `Hello ${who},`, said.filter(Boolean).join(' '), company.trim()].filter(Boolean).join('\n\n')
}

/** What its file goes by: what it is first, so that in a folder on a phone each kind is together, then its number and where it is. */
export function fileName(c: Pick<Certificate, 'number' | 'rev'>, short: string, place: string): string {
  const no = certNo(c).trim()
  const what = no.toLowerCase().includes(short.toLowerCase()) ? '' : short
  return [what, no, place].filter(Boolean).join(' ').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 120) || 'Certificate'
}
