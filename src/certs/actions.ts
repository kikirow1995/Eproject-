// What the certificate screens do to the store: saving a PDF, starting a
// certificate, starting one from another.

import { useStore } from '../model/store'
import type { Certificate, ID, Project } from '../model/types'
import { newCertificate } from './autofill'
import { FORM } from './forms'
import { copyCert, type Carry } from './life'
import { parseNumber } from './numbering'

/** `from` is the job it belongs to, where that is not the one open. */
export async function downloadPdf(c: Certificate, from?: Project): Promise<void> {
  const { project, settings, toast } = useStore.getState()
  const form = FORM[c.formId]
  const p = from ?? project
  if (!p || !form) return
  try {
    const m = await import('./pdf')
    await m.exportPdf(c, form, p, settings)
  } catch (e) {
    console.error(e)
    toast('The PDF could not be created on this device.')
  }
}

/** Put a certificate at the top of the list, move this device's count past its number, and open it. */
function take(cert: Certificate) {
  const { mutate, setSettings, setUi } = useStore.getState()
  mutate((d) => void d.certificates.unshift(cert))
  setSettings((x) => void (x.certSeq = Math.max(x.certSeq, (parseNumber(cert.number)?.n ?? 0) + 1)))
  setUi({ certId: cert.id })
}

export function startCertificate(formId: string, scope?: ID[]): void {
  const { project: p, settings } = useStore.getState()
  if (p) take(newCertificate(formId, p, settings, { scope }))
}

export function startFrom(src: Certificate, carry: Carry): void {
  const { project: p, settings, toast } = useStore.getState()
  const form = FORM[src.formId]
  if (!p || !form) return
  const cert = copyCert(src, form, carry, p, settings)
  take(cert)
  toast(`Started ${cert.number}`)
}
