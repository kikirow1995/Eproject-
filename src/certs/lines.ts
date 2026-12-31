// A certificate as it is listed, without opening the job it is in: kept with the job's own line in the list of jobs, so that
// what is due, waiting or just issued can be shown for every job at once. No forms are loaded for it.

import { isSamePlace } from '../model/address'
import type { CertLine, Project } from '../model/types'
import { coverSummary, movedOn } from './covers'
import { laidOn } from './due'
import { stillDue } from './follow'
import { certNo } from './numbering'
import { placeOn, str } from './schema'
import { resultWord } from './standing'
import { judged, tellBy } from './verdict'

export function certLines(p: Project): CertLine[] {
  return p.certificates.map((c) => {
    const due = c.status === 'issued' ? stillDue(p, c) : undefined
    const came = judged(c)
    const result = came?.cls
    const covers = coverSummary(p, c)
    const client = str(c.data.clientName).trim()
    const address = placeOn(c.data)
    const variant = str(c.data.variant)
    return {
      id: c.id,
      formId: c.formId,
      ...(variant ? { variant } : {}),
      no: certNo(c),
      status: c.status,
      updated: c.updated,
      ...(c.issued ? { issued: c.issued } : {}),
      ...(c.issued && c.firstIssued && c.firstIssued !== c.issued ? { first: c.firstIssued } : {}),
      ...(due ? { due } : {}),
      ...(result ? { result } : {}),
      // in its own words wherever those are others than its kind has: how many failed, which danger it is. One that went out before they were kept is listed as it was
      ...(came && (laidOn(c) === 3 || c.formId === 'fire-service') && came.label !== resultWord({ formId: c.formId, result })!.label ? { says: came.label } : {}),
      ...(covers ? { covers } : {}),
      // only where they are not simply the job's
      ...(client && client !== p.client.name.trim() ? { client } : {}),
      ...(address && !isSamePlace({ address }, { address: p.siteAddress, postcode: p.sitePostcode }) ? { address } : {}),
      ...(c.replacedBy ? { old: true as const } : {}),
      ...(c.file ? { file: c.file.kind || true, by: c.file.by ?? '' } : {}),
      ...(c.from ? { from: true as const } : {}),
      ...(c.status !== 'issued' && !c.replacedBy && movedOn(p, c) ? { moved: true as const } : {}),
      ...(tellBy(c) || (c.status === 'issued' && !c.replacedBy && c.notice?.needed && !c.notice.sent) ? { notify: true as const } : {}),
      // with whoever had it before the last of them: whether the network has been told is looked for down the list
      ...(c.sent ? { sent: { at: c.sent.at, ...(c.sent.to ? { to: c.sent.to } : {}), ...(c.sent.before?.length ? { before: c.sent.before } : {}) } } : {}),
    }
  })
}
