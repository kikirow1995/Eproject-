// A certificate as it is listed, without opening the job it is in: kept with the job's own line in the list of jobs, so that
// what is due, waiting or just issued can be shown for every job at once. No forms are loaded for it.

import { isSamePlace } from '../model/address'
import type { Certificate, CertLine, Project } from '../model/types'
import { coverSummary, movedOn } from './covers'
import { stillDue } from './follow'
import { REMEDIAL_DONE } from './names'
import { certNo } from './numbering'
import { observations, placeOn, str } from './schema'

/** The result as far as it can be told without the form: what was said on it, or the codes on it, whichever is worse. */
export function resultOf(c: Certificate): CertLine['result'] {
  if (c.file) return c.file.result
  if (c.formId === 'remedial') {
    const v = str(c.data.remedialResult)
    return v ? (v === REMEDIAL_DONE ? 'ok' : 'warn') : undefined
  }
  const codes = observations(c.data).map((o) => o.code)
  if (c.formId === 'eicr' && codes.some((k) => k === 'C1' || k === 'C2' || k === 'FI')) return 'bad'
  const said = str(c.data.overall)
  return said ? (/unsat|fail/i.test(said) ? 'bad' : 'ok') : undefined
}

export function certLines(p: Project): CertLine[] {
  return p.certificates.map((c) => {
    const due = c.status === 'issued' ? stillDue(p, c) : undefined
    const result = resultOf(c)
    const covers = coverSummary(p, c)
    const client = str(c.data.clientName).trim()
    const address = placeOn(c.data)
    return {
      id: c.id,
      formId: c.formId,
      no: certNo(c),
      status: c.status,
      updated: c.updated,
      ...(c.issued ? { issued: c.issued } : {}),
      ...(due ? { due } : {}),
      ...(result ? { result } : {}),
      ...(covers ? { covers } : {}),
      // only where they are not simply the job's
      ...(client && client !== p.client.name.trim() ? { client } : {}),
      ...(address && !isSamePlace({ address }, { address: p.siteAddress, postcode: p.sitePostcode }) ? { address } : {}),
      ...(c.replacedBy ? { old: true as const } : {}),
      ...(c.file ? { file: c.file.kind || true, by: c.file.by ?? '' } : {}),
      ...(c.from ? { from: true as const } : {}),
      ...(c.status !== 'issued' && !c.replacedBy && movedOn(p, c) ? { moved: true as const } : {}),
      ...(c.status === 'issued' && !c.replacedBy && c.notice?.needed && !c.notice.sent ? { notify: true as const } : {}),
      ...(c.sent ? { sent: c.sent } : {}),
    }
  })
}
