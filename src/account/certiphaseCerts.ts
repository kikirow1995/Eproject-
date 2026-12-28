// Certificates as the Certiphase part knows them, made from the ones here. It is kept apart from the jobs
// because every form there is comes with it.

import type { CertRead, Issued } from '../certiphase/host'
import { readIn } from '../certs/bring'
import { EASYCERT } from '../certs/easycert'
import { FORM } from '../certs/forms'
import { certTitle, OTHER } from '../certs/names'
import { certNo } from '../certs/numbering'
import { outcomeOf, stillDue } from '../certs/register'
import { splitAddress } from '../model/address'
import type { Certificate, Project } from '../model/types'
import { KIND, kindSaid } from './certiphasePlan'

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

/** What a certificate from other software says of itself, read in the same way as one that is brought in here. */
export async function readCertificate(pdf: File): Promise<CertRead | undefined> {
  const { said: d, pdf: got, copy } = await readIn([pdf])
  if (!got) return undefined
  return {
    // nothing, and not "Certificate", where it does not say what it is
    kind: d.formId && d.formId !== OTHER ? kindSaid({ formId: d.formId }) : d.kind.trim(),
    number: d.number.trim(),
    issued: d.issued || null,
    next: d.due || null,
    outcome: d.result === 'bad' ? 'unsatisfactory' : d.result === 'ok' ? 'satisfactory' : null,
    client: d.client.trim(),
    ...splitAddress(d.address),
    pdf: got.blob,
    ...(copy ? { from: EASYCERT } : {}),
  }
}
