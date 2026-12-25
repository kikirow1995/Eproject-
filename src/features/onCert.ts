// From the tests, or from something on the job, to the certificate it is for.

import { inHand } from '../certs/covers'
import { aboutThis, isAboutOne } from '../certs/equipment'
import { useStore } from '../model/store'
import type { Certificate, ID, Project } from '../model/types'

/** The certificate with any of these circuits on it that is still being filled in. */
export function certFor(p: Project, circuits: readonly ID[]): Certificate | undefined {
  const hand = inHand(p)
  return circuits.map((id) => hand.get(id)).find(Boolean)
}

/** On to the one being filled in, or to the choice of a new one. */
export function toCertificate(circuits: readonly ID[]) {
  const { project: p, jump } = useStore.getState()
  const cert = p && certFor(p, circuits)
  jump(cert ? { tab: 'certs', certId: cert.id } : { tab: 'certs', certId: undefined, certStart: { formId: '' } })
}

/** On to a certificate, notice or record about one thing: the one there is, or a new one with what is known of it filled in. */
export function toForm(formId: string, of?: ID) {
  const { project: p, jump } = useStore.getState()
  const cert = p && aboutThis(p, formId, of)
  jump(cert ? { tab: 'certs', certId: cert.id } : { tab: 'certs', certId: undefined, certStart: { formId, ...(isAboutOne(formId) ? { of } : {}) } })
}
