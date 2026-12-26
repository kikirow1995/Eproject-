// Certificates as the Certiphase part knows them, made from the ones here. It is kept apart from the jobs
// because every form there is comes with it.

import type { Issued } from '../certiphase/host'
import { FORM } from '../certs/forms'
import { certTitle } from '../certs/names'
import { certNo } from '../certs/numbering'
import { outcomeOf, stillDue } from '../certs/register'
import type { Certificate, Project } from '../model/types'
import { KIND } from './certiphasePlan'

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
