// Certificates as the Certiphase part knows them, made from the ones here. It is kept apart from the jobs
// because every form there is comes with it.

import type { Issued } from '../certiphase/host'
import { FORM } from '../certs/forms'
import { certTitle } from '../certs/names'
import { certNo } from '../certs/numbering'
import { outcomeOf, stillDue } from '../certs/register'
import type { Certificate, Project } from '../model/types'

/** What the ones on the list there are called. Anything else goes by its own name. */
const KIND: Record<string, string> = {
  eic: 'Electrical Installation Certificate (EIC)',
  meiwc: 'Minor Works Certificate (MEIWC)',
  eicr: 'Condition Report (EICR)',
  'fire-install': 'Fire alarm certificate',
  'fire-commission': 'Fire alarm certificate',
  'fire-service': 'Fire alarm certificate',
  'fire-domestic': 'Fire alarm certificate',
  'el-completion': 'Emergency lighting certificate',
  'el-periodic': 'Emergency lighting certificate',
  ev: 'EV charger certificate',
  pv: 'Solar PV certificate',
  pat: 'PAT test report',
}
const outcome = (c: Certificate): Issued['outcome'] => {
  const form = FORM[c.formId]
  const cls = form && outcomeOf(form, c)?.cls
  return cls === 'bad' ? 'unsatisfactory' : cls === 'ok' ? 'satisfactory' : null
}
/** The ones that have gone out, as they stand: not a draft, nor one that has been amended since. */
export const issuedOn = (p: Project): Issued[] =>
  p.certificates
    .filter((c) => c.status === 'issued' && !c.replacedBy)
    .map((c) => ({ id: c.id, kind: KIND[c.formId] ?? certTitle(c), number: certNo(c), issued: c.issued?.slice(0, 10) || null, next: stillDue(p, c)?.slice(0, 10) ?? null, outcome: outcome(c) }))
