// How a certificate came out, and whether somebody has still to be told of it: all that a list of certificates says of what is
// on them. The list of jobs is on the first page of the app, so nothing else of the front of a certificate is brought in with it.

import type { Certificate, CertLine } from '../model/types'
import { hadBy, laidOn } from './due'
import { REMEDIAL_DONE } from './names'
import { codedOn, counted, extraItems, isAdded, isCode, noResult, observations, rows, str } from './schema'

export type Codes = Record<'C1' | 'C2' | 'C3' | 'FI', number>

/** How many of each code a condition report has. An item of its schedule that is coded counts too, unless an observation stands for it. */
export function codesOn(data: Record<string, unknown>): Codes {
  const n: Codes = { C1: 0, C2: 0, C3: 0, FI: 0 }
  const list = observations(data)
  for (const o of list) if (isCode(o.code)) n[o.code]++
  const stood = new Set(list.map((o) => o.item))
  const sec = codedOn(data)
  // one that was added and taken off again may have left its mark behind
  const added = new Set(extraItems(data, sec).map((x) => x.no))
  for (const [k, v] of Object.entries(data)) {
    if (!isCode(v) || !k.startsWith(`chk:${sec}:`)) continue
    const no = k.slice(sec.length + 5)
    if (!stood.has(no) && (!isAdded(no) || added.has(no))) n[v]++
  }
  return n
}

/** In the words of the certificate. */
export type Verdict = { label: string; cls: 'ok' | 'bad' | 'warn' }

/** The reports that code what was found, as a condition report does: C1 or C2 on one means that it is not satisfactory. */
export const isCoded = (formId: string): boolean => formId === 'eicr' || formId === 'visual' || formId === 'fire-service'

/** How it came out, going by what is said on it. */
export type Judged = Pick<Certificate, 'formId' | 'data'> & Partial<Pick<Certificate, 'status' | 'laid' | 'from'>>
export function verdictOf(c: Judged): Verdict | undefined {
  const d = c.data
  const v = (id: string) => str(d[id]).trim()
  switch (c.formId) {
    case 'remedial':
      return v('remedialResult') ? (v('remedialResult') === REMEDIAL_DONE ? { label: 'ALL PUT RIGHT', cls: 'ok' } : { label: 'PART DONE', cls: 'warn' }) : undefined
    // whether it was left working is said in a box of its own. Where the whole of it is given a result too, that is what it came to, unless it was left not working
    case 'fire-service':
      if (v('systemOperational') === 'No') return { label: 'NOT FULLY OPERATIONAL', cls: 'bad' }
      if (v('systemOperational') && !v('overall')) return { label: 'FULLY OPERATIONAL', cls: 'ok' }
      break
    case 'el-periodic':
      if (v('systemOperational') === 'No' && !/unsat/i.test(v('overall'))) return { label: 'NOT SATISFACTORY', cls: 'bad' }
      // whether it is satisfactory has a box of its own on the third layout, and is not taken from another one. On those before it, this was that box
      if (v('systemOperational') && !v('overall') && laidOn(c) < 3) return { label: 'SATISFACTORY', cls: 'ok' }
      break
    case 'danger':
      return v('dangerCode') ? { label: /^C1/.test(v('dangerCode')) ? 'C1 DANGER PRESENT' : 'C2 POTENTIALLY DANGEROUS', cls: 'bad' } : undefined
    case 'pat': {
      const [tested, failed] = ['patTested', 'patFailed'].map((id) => Number(counted(id, d) ?? v(id)) || 0)
      // the round is still going on, and what is left of it may fail. One that has gone out says what it said that day
      if (!failed && c.status && c.status !== 'issued' && rows(d, 'items').some(noResult)) return undefined
      return failed ? { label: `${failed} FAILED`, cls: 'bad' } : tested ? { label: 'ALL PASSED', cls: 'ok' } : undefined
    }
  }
  // a report says it in a box of its own, and a copy of somebody else's in whatever words theirs had
  return v('overall') ? { label: v('overall'), cls: NOT_RIGHT.test(v('overall')) ? 'bad' : 'ok' } : undefined
}
const NOT_RIGHT = /unsat|^(unacc|unsafe|unsuit|no$|fail|not\b(?! app))/i

/**
 * What it came to, for everything that lists certificates: here, on the customer's page and in the other app. What is said on it,
 * but that a C1 or C2 on it settles the matter, and one with something still to look into is marked as that.
 */
export function judged(c: Judged & Pick<Certificate, 'file'>): Verdict | undefined {
  if (c.file) return c.file.result && (c.file.result === 'bad' ? { label: 'UNSATISFACTORY', cls: 'bad' } : { label: 'SATISFACTORY', cls: 'ok' })
  const v = verdictOf(c)
  if (c.formId === 'remedial') return v && { label: v.cls === 'ok' ? 'Put right' : 'Part done', cls: v.cls }
  if (!isCoded(c.formId)) return v
  const n = codesOn(c.data)
  if (n.C1 + n.C2) return { label: 'UNSATISFACTORY', cls: 'bad' }
  return v?.cls === 'ok' && n.FI ? { ...v, cls: 'warn' } : v
}
export const resultOf = (c: Judged & Pick<Certificate, 'file'>): CertLine['result'] => judged(c)?.cls

/**
 * The last day for a notice to reach the network operator, while nobody but the client has had it. The 28 days begin with the
 * one it was commissioned on, and in Northern Ireland there are 30 after it. One on an older form was never kept track of.
 */
export function tellBy(c: Certificate): string | undefined {
  const [on, under] = [str(c.data.pvCommissioned), str(c.data.gUnder)]
  if (c.formId !== 'sseg' || c.status !== 'issued' || c.replacedBy || laidOn(c) < 3 || !/^G9/.test(under) || !/^\d{4}-\d\d-\d\d$/.test(on)) return undefined
  if (hadBy(c).some((s) => s.to !== str(c.data.clientName).trim())) return undefined
  return new Date(Date.parse(`${on}T12:00:00Z`) + (under === 'G98/NI' ? 30 : 27) * 86_400_000).toISOString().slice(0, 10)
}
