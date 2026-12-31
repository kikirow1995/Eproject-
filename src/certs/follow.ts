// Which certificate takes over from which, and so which dates still stand, and when the whole of it was last looked at. Kept
// apart from the forms, so that the list of jobs can say when the next inspection is due without loading them.

import { isSamePlace } from '../model/address'
import type { Certificate, Project } from '../model/types'
import { coveredBy } from './covers'
import { nextDue } from './due'
import { OTHER } from './names'
import { str } from './schema'

/** Forms that keep the same date going: a report takes over from the certificate the work was done under, a service visit from the one before. */
const FAMILY: Record<string, string> = {
  eic: 'circuits', eicr: 'circuits', visual: 'circuits',
  'fire-install': 'fire', 'fire-commission': 'fire', 'fire-service': 'fire', 'fire-domestic': 'home', 'fire-domestic-service': 'home',
  'el-completion': 'emergency', 'el-small': 'emergency', 'el-existing': 'emergency', 'el-periodic': 'emergency', 'el-monthly': 'emergency',
  pv: 'solar', 'pv-inspect': 'solar',
}
const plain = (v: unknown) => str(v).toLowerCase().replace(/[^a-z0-9]/g, '')
const family = (c: Certificate) => FAMILY[c.formId] ?? (c.formId === OTHER ? `other:${plain(c.file?.kind)}` : c.formId)

/**
 * The later certificate that did what this one said was next due. It has to be
 * of a kind that does so, for the same address, and for a report cover every
 * circuit this one covers. A monthly test does not stand in for the annual one,
 * nor a call-out for a service.
 */
export function followedBy(p: Project, c: Certificate): Certificate | undefined {
  if (c.status !== 'issued' || c.replacedBy) return undefined
  const mine = coveredBy(p, c)
  return p.certificates
    .filter((n) => {
      if (n.id === c.id || n.status !== 'issued' || n.replacedBy || family(n) !== family(c) || (n.issued ?? '') <= (c.issued ?? '')) return false
      const [a, b] = [c, n].map((x) => ({ address: str(x.data.siteAddress) }))
      if (a.address.trim() && b.address.trim() && !isSamePlace(a, b)) return false
      // what was only looked at has not been inspected, and a monthly test does for nothing but the monthly test before it
      if (n.formId === 'visual' && c.formId !== 'visual') return false
      if ((n.formId === 'el-monthly' || /monthly/i.test(str(n.data.testType))) && c.formId !== 'el-monthly' && !/monthly/i.test(str(c.data.testType))) return false
      if (c.formId === 'visual') return n.formId === 'visual' || n.formId === 'eicr'
      if (family(c) === 'circuits') {
        // one from outside does not say which circuits are on it, and a report is on all there was, unless somebody has said otherwise
        if (n.whole || ((n.file || n.from) && n.formId === 'eicr' && !n.covers)) return true
        const theirs = new Set(coveredBy(p, n))
        return mine.length ? mine.every((id) => theirs.has(id)) : n.formId === 'eicr'
      }
      if (/annual/i.test(str(c.data.testType)) && !/annual/i.test(str(n.data.testType))) return false
      return !/call-out/i.test(str(n.data.visitType)) || !!nextDue(n)
    })
    .sort((a, b) => (b.issued ?? '').localeCompare(a.issued ?? ''))[0]
}

/** When a certificate says the next inspection is due, unless a later one has done it. */
export const stillDue = (p: Project, c: Certificate): string | undefined => (c.replacedBy || followedBy(p, c) ? undefined : nextDue(c))

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
/** The day a certificate says the installation was looked at, or failing that the day it went out. */
const lookedAt = (c: Certificate): string | undefined => [c.data.inspDateTo, c.data.inspDateFrom, c.firstIssued, c.issued].find(isDate)

/**
 * The dates off the latest certificate for the whole installation: when it was
 * last inspected, and when it is next due. One for an extra circuit says
 * nothing about when the rest was looked at.
 */
export function lastInspection(p: Project, board?: string): { last?: string; next?: string } {
  // of one board, a certificate that has every circuit on it is for the whole of it: each house on a site has one of its own
  const on = board ? p.circuits.filter((x) => x.boardId === board) : p.circuits
  const whole = (c: Certificate) => !!c.whole || (!!c.covers && on.length > 0 && on.every((x) => c.covers!.includes(x.id)))
  const all = p.certificates.filter((c) => (c.formId === 'eicr' || c.formId === 'eic') && c.status === 'issued' && !c.replacedBy && lookedAt(c)).sort((a, b) => lookedAt(b)!.localeCompare(lookedAt(a)!))
  // a report brought in is taken to be for all of it, unless somebody has said otherwise; so is anything that does not say, where there is nothing better
  const c = all.find((x) => whole(x) || (x.formId === 'eicr' && !x.covers)) ?? all.find((x) => !x.covers)
  return c ? { last: lookedAt(c), next: nextDue(c) } : {}
}

/** What a new report on the installation can say about the one before it: that there is one, and when it was. */
export function inspectedBefore(p: Project): Record<string, unknown> {
  const { last } = lastInspection(p)
  return last ? { lastInspection: last, recordsAvailable: 'Yes' } : {}
}
