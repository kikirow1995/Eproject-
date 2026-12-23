// What the certificate screens do to the store: saving and sending a PDF,
// starting a certificate, starting one from another, deleting one.

import { downloadBlob, safeName } from '../model/actions'
import { useStore } from '../model/store'
import { templateFile } from '../model/templates'
import type { Certificate, CertTemplate, Project } from '../model/types'
import { calendarFile } from '../platform/calendar'
import { sendFile } from '../platform/send'
import { confirmDialog, fmtDate } from '../ui/kit'
import { newCertificate, type Start } from './autofill'
import { FORM } from './forms'
import { copyCert, dropCert, issuer, type Carry } from './life'
import { certNo, parseNumber } from './numbering'
import { dueEvents, remedialsFor, type RegisterRow } from './register'
import { str } from './schema'

/** The certificate as a PDF. `from` is the job it belongs to, where that is not the one open. */
export async function makePdf(c: Certificate, from?: Project): Promise<{ blob: Blob; name: string } | undefined> {
  const { project, settings, toast } = useStore.getState()
  const form = FORM[c.formId]
  const p = from ?? project
  if (!p || !form) return undefined
  try {
    const m = await import('./pdf')
    return await m.pdfFile(c, form, p, settings)
  } catch (e) {
    console.error(e)
    toast('The PDF could not be created on this device.')
    return undefined
  }
}

export async function downloadPdf(c: Certificate, from?: Project): Promise<void> {
  const file = await makePdf(c, from)
  if (file) await downloadBlob(file.blob, file.name)
}

/** The few words that go with a certificate when it is sent. */
export function covering(c: Certificate, p: Project): { title: string; text: string } {
  const form = FORM[c.formId]
  const { name } = issuer(c, p, useStore.getState().settings)
  const at = str(c.data.siteAddress).split('\n')[0].trim()
  const what = `${form.title} ${certNo(c)}`
  return { title: what, text: `${c.status === 'issued' ? 'Here is' : 'This is a draft of'} the ${what}${at ? ` for ${at}` : ''}.${c.status === 'issued' && c.issued ? ` Issued ${fmtDate(c.issued)}.` : ''}${name ? `\n\n${name}` : ''}` }
}

/** Hand the PDF to the phone's Share sheet. `ready`: made beforehand, which a phone likes better than being kept waiting. */
export async function sendPdf(c: Certificate, from?: Project, ready?: { blob: Blob; name: string }): Promise<void> {
  const p = from ?? useStore.getState().project
  const file = ready ?? (await makePdf(c, from))
  if (!p || !file) return
  const { title, text } = covering(c, p)
  await sendFile(file.blob, file.name, title, text)
}

/** Put the next inspections on these certificates in the phone's or the computer's own calendar. */
export function toCalendar(list: readonly RegisterRow[], name: string): void {
  const events = dueEvents(list)
  if (!events.length) return useStore.getState().toast('Nothing here has a date for its next inspection.')
  void downloadBlob(new Blob([calendarFile(events)], { type: 'text/calendar' }), `${safeName(name)}.ics`)
}

/** Ask, then take a certificate out of the open job. True when it went. */
export async function deleteCertificate(c: Certificate): Promise<boolean> {
  const no = certNo(c)
  const text = c.status === 'issued' ? `${no} has been issued. Deleting it takes the only copy kept in this project. You can undo this.` : `${no} will be removed from this project. You can undo this.`
  if (!(await confirmDialog('Delete this certificate?', text))) return false
  const { mutate, setUi, ui, toastUndo } = useStore.getState()
  if (ui.certId === c.id) setUi({ certId: undefined })
  mutate((d) => dropCert(d, c.id))
  toastUndo(`${no} deleted`)
  return true
}

/** Put a certificate at the top of the list, move this device's count past its number, and open it. */
function take(cert: Certificate) {
  const { mutate, setSettings, setUi } = useStore.getState()
  mutate((d) => void d.certificates.unshift(cert))
  setSettings((x) => void (x.certSeq = Math.max(x.certSeq, (parseNumber(cert.number)?.n ?? 0) + 1)))
  setUi({ certId: cert.id })
}

export function startCertificate(formId: string, start: Start = {}): void {
  const { project: p, settings } = useStore.getState()
  if (p) take(newCertificate(formId, p, settings, start))
}

/** Start the confirmation that a report's faults have been put right, or go on with one already started. */
export function startRemedial(report: Certificate): void {
  const { project: p, setUi } = useStore.getState()
  if (!p) return
  const open = remedialsFor(p, report).find((c) => c.status !== 'issued')
  if (open) setUi({ certId: open.id })
  else startCertificate('remedial', { about: report })
}

/** Start a certificate in the open job from a template. */
export const startFromTemplate = (t: CertTemplate, start: Start = {}): void => startCertificate(t.formId, { ...start, template: t })

/** Send templates to somebody else in the firm, or keep them, as a file that Import takes in. */
export async function sendTemplates(list: readonly CertTemplate[]): Promise<void> {
  const one = list.length === 1 ? list[0].name : 'Certificate templates'
  await sendFile(new Blob([JSON.stringify(templateFile(list))], { type: 'application/json' }), `${safeName(one)}.templates.eproject.json`, one)
}

export function startFrom(src: Certificate, carry: Carry): void {
  const { project: p, settings, toast } = useStore.getState()
  const form = FORM[src.formId]
  if (!p || !form) return
  const cert = copyCert(src, form, carry, p, settings)
  take(cert)
  toast(`Started ${cert.number}`)
}
