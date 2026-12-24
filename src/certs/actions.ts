// What the certificate screens do to the store: saving and sending a PDF,
// starting a certificate, starting one from another, deleting one.

import { accountsOn } from '../account/config'
import { downloadBlob, safeName } from '../model/actions'
import { useStore } from '../model/store'
import { templateFile } from '../model/templates'
import type { Certificate, CertTemplate, ID, Project } from '../model/types'
import { calendarFile } from '../platform/calendar'
import { getPdf } from '../platform/pictures'
import { sendFile } from '../platform/send'
import { confirmDialog, fmtDate } from '../ui/kit'
import { showPdf } from '../ui/pdf'
import { newCertificate, type Start } from './autofill'
import { FORM, formOf } from './forms'
import { amendCert, amendmentOf, changeForm, copyCert, dropCert, issuer, type Carry } from './life'
import { called, certShort } from './names'
import { certNo, parseNumber } from './numbering'
import { dueEvents, remedialsFor, type RegisterRow } from './register'
import { str } from './schema'
import { said } from './said'

/** The certificate as a PDF. `from` is the job it belongs to, where that is not the one open. */
export async function makePdf(c: Certificate, from?: Project): Promise<{ blob: Blob; name: string } | undefined> {
  const { project, settings, toast } = useStore.getState()
  if (c.file) {
    // one from outside is a PDF already: it goes out just as it came in
    const blob = await getPdf(c.file.id).catch(() => undefined)
    if (!blob) return void toast(accountsOn ? 'That PDF is not on this device, and could not be fetched. Try again with a connection.' : 'That PDF is not on this device. It is on the one it was imported on.', 6000)
    return { blob, name: `${safeName([called(c), called(c) === certShort(c) ? '' : certShort(c)].filter(Boolean).join('-'))}.pdf` }
  }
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

/** The certificate as it prints, to look through in the app, with Send and Save to hand. */
export async function lookAtPdf(c: Certificate, from?: Project): Promise<void> {
  const p = from ?? useStore.getState().project
  const file = await makePdf(c, from)
  if (file && p) showPdf({ ...file, ...covering(c, p) })
}

/** The few words that go with a certificate when it is sent. */
export function covering(c: Certificate, p: Project): { title: string; text: string } {
  const form = formOf(c)
  const { name } = issuer(c, p, useStore.getState().settings)
  const at = str(c.data.siteAddress).split('\n')[0].trim()
  const what = `${form?.title ?? 'certificate'} ${certNo(c)}`.trim()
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
  const no = called(c)
  const text = c.file ? `${no} and its PDF will be taken off this project. You can undo this.` : c.status === 'issued' ? `${no} has been issued. Deleting it takes the only copy kept in this project. You can undo this.` : `${no} will be removed from this project. You can undo this.`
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
  said(`${FORM[cert.formId]?.short ?? 'Certificate'} started`)
}

export function startCertificate(formId: string, start: Start = {}): void {
  const { project: p, settings } = useStore.getState()
  if (p) take(newCertificate(formId, p, settings, start))
}

/** This should have been another form: make it one, keeping what the two have in common. */
export function putOnForm(cert: Certificate, formId: string): void {
  const { project: p, settings, mutate, setSettings } = useStore.getState()
  const [was, form] = [FORM[cert.formId], FORM[formId]]
  if (!p || !was || !form || was === form) return
  const fresh = newCertificate(formId, p, settings, { ...(cert.covers ? { scope: cert.covers } : {}) })
  mutate((d) => changeForm(d, cert.id, fresh, was, form))
  setSettings((x) => void (x.certSeq = Math.max(x.certSeq, (parseNumber(fresh.number)?.n ?? 0) + 1)))
  said(`Now ${/^[aeiou]/i.test(form.short) ? 'an' : 'a'} ${form.short}`)
}

/** Started on the wrong job: it goes to the right one as it stands. The circuits it was for are this job's, so there it is for the whole of it. */
export async function moveCert(cert: Certificate, to: ID, name: string): Promise<void> {
  const st = useStore.getState()
  const from = st.project?.id
  const sent: Certificate = { ...cert, updated: new Date().toISOString() }
  delete sent.covers
  delete sent.pulled
  delete sent.about
  if (!(await st.changeOther(to, (d) => void d.certificates.unshift(sent)))) return st.toast('That job could not be opened, so the certificate has stayed here.')
  st.setUi({ certId: undefined })
  st.mutate((d) => dropCert(d, cert.id))
  st.toastWith(`${called(cert)} is now on ${name}`, {
    label: 'Undo',
    run: () =>
      void useStore.getState().changeOther(to, (d) => dropCert(d, cert.id)).then(() => {
        const now = useStore.getState()
        if (now.project?.id === from) now.mutate((d) => void d.certificates.unshift(cert))
        now.toast('Put back')
      }),
  })
}

/** Open the amendment to an issued certificate, starting it if there is none yet. */
export function amend(id: ID): void {
  const { project: p, mutate, setUi } = useStore.getState()
  const open = p && amendmentOf(p, id)
  if (open) return setUi({ certId: open.id })
  let next: ID | undefined
  mutate((d) => void (next = amendCert(d, id)?.id))
  if (!next) return
  setUi({ certId: next })
  said('Amendment started')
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
  const { project: p, settings } = useStore.getState()
  const form = FORM[src.formId]
  if (!p || !form) return
  const cert = copyCert(src, form, carry, p, settings)
  take(cert)
}
