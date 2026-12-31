// A certificate as it is listed, without opening the job it is in: kept with the job's own line in the list of jobs, so that
// what is due, waiting or just issued can be shown for every job at once. No forms are loaded for it.

import { isSamePlace } from '../model/address'
import type { CertLine, Project } from '../model/types'
import { coverSummary, movedOn } from './covers'
import { stillDue } from './follow'
import { certNo } from './numbering'
import { placeOn, str } from './schema'
import { resultOf, tellBy } from './verdict'

export function certLines(p: Project): CertLine[] {
  return p.certificates.map((c) => {
    const due = c.status === 'issued' ? stillDue(p, c) : undefined
    const result = resultOf(c)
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
      ...(due ? { due } : {}),
      ...(result ? { result } : {}),
      // whether the fire alarm was left working is all that some of its services say, and the rest give the whole of it a result
      ...(result && c.formId === 'fire-service' && str(c.data.overall).trim() && c.data.systemOperational !== 'No' ? { says: result === 'bad' ? 'UNSATISFACTORY' : 'SATISFACTORY' } : {}),
      ...(covers ? { covers } : {}),
      // only where they are not simply the job's
      ...(client && client !== p.client.name.trim() ? { client } : {}),
      ...(address && !isSamePlace({ address }, { address: p.siteAddress, postcode: p.sitePostcode }) ? { address } : {}),
      ...(c.replacedBy ? { old: true as const } : {}),
      ...(c.file ? { file: c.file.kind || true, by: c.file.by ?? '' } : {}),
      ...(c.from ? { from: true as const } : {}),
      ...(c.status !== 'issued' && !c.replacedBy && movedOn(p, c) ? { moved: true as const } : {}),
      ...(tellBy(c) || (c.status === 'issued' && !c.replacedBy && c.notice?.needed && !c.notice.sent) ? { notify: true as const } : {}),
      // only whom it went to last: the others are on the certificate
      ...(c.sent ? { sent: { at: c.sent.at, ...(c.sent.to ? { to: c.sent.to } : {}) } } : {}),
    }
  })
}
