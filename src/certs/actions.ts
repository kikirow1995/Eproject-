// What the certificate screens do to the store: saving and sending a PDF,
// starting a certificate, starting one from another, deleting one.

import { original } from 'immer'
import { accountsOn } from '../account/config'
import { madeCalled } from '../features/called'
import { changeJob, openCert, run } from '../features/jobs'
import { makeInvoiceOf, openPaper, startPaper } from '../features/papers'
import { downloadBlob, safeName } from '../model/actions'
import { today } from '../model/ops'
import { paperId } from '../model/papers'
import { readOnly, useStore } from '../model/store'
import { templateFile } from '../model/templates'
import type { Certificate, CertTemplate, ID, Project, Quote, Settings } from '../model/types'
import { calendarFile } from '../platform/calendar'
import { heldPdf } from './again'
import { canSend, sendFile, writeEmail } from '../platform/send'
import { confirmDialog } from '../ui/kit'
import { closePdf, showPdfSoon } from '../ui/pdf'
import { newCertificate, remedialValues, type Start } from './autofill'
import { equipmentAt, toRegister } from './equipment'
import { onThisJob } from './absent'
import { formOf, onNewest, pickId, pickName, pickOf, pickOn } from './forms'
import { coverText, dayInFull, fileName, frontOf, hadBy, noticeTo } from './front'
import { amendCert, amendmentOf, changeForm, copyCert, dropCert, issuer, type Carry } from './life'
import { goesAlong } from './looked'
import { foundOn, landOn, liftOff, onto, putBack } from './moving'
import { called, certShort, certTitle, nameAndNo } from './names'
import { certNo, parseNumber, seqOn } from './numbering'
import { dueEvents, remedialsFor, type RegisterRow } from './register'
import { rows, str } from './schema'
import { said } from './said'
import { sendCert } from './sending'
import { putUsual } from './usualIn'
import { opensQuick } from './way'

/** The certificate as a PDF. `from` is the job it belongs to, where that is not the one open. */
export async function makePdf(c: Certificate, from?: Project): Promise<{ blob: Blob; name: string } | undefined> {
  const { project, settings, toast } = useStore.getState()
  if (c.file) {
    // one from outside is a PDF already, and what it says goes out just as it came in
    const at = from ?? project
    const blob = at && (await heldPdf(c, at))
    if (!blob) return void toast(accountsOn ? 'That PDF is not on this device, and could not be fetched. Try again with a connection.' : 'That PDF is not on this device. It is on the one it was imported on.', 6000)
    return { blob, name: `${fileName(c, certShort(c), str(c.data.siteAddress).split('\n')[0])}.pdf` }
  }
  const form = formOf(c)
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

/** The same, called what it is saved as. */
export async function certPdf(c: Certificate, from?: Project): Promise<{ blob: Blob; name: string } | undefined> {
  const p = from ?? useStore.getState().project
  const made = await makePdf(c, from)
  return made && p ? { ...made, name: `${madeCalled(p, 'certificate', c.id)}.pdf` } : made
}

/** The certificate as it prints, to look through in the app, with Send and Save to hand. */
export async function lookAtPdf(c: Certificate, from?: Project): Promise<void> {
  const p = from ?? useStore.getState().project
  const show = showPdfSoon()
  const file = await certPdf(c, from)
  if (file && p) show({ ...file, ...covering(c, p), send: () => (closePdf(), sendCert({ cert: c, p, file })), sendLabel: canSend() ? 'Send' : 'Email it' })
}

/** The few words that go with a certificate when it is sent. `who`: to whom, where that is not the client on it. */
export function covering(c: Certificate, p: Project, who?: string): { title: string; text: string } {
  const what = `${formOf(c)?.title ?? 'certificate'} ${certNo(c)}`.trim()
  const place = frontOf(c, p).address.split(',')[0].trim()
  return { title: [what, place].filter(Boolean).join(' — '), text: coverText(c, p, what, issuer(c, p, useStore.getState().settings).name, who) }
}

/** Who it goes to: the client on it, or the job's where it does not say. A notice goes to whom it is for first, and once it has gone there the client is next. */
export function goesTo(c: Certificate, p: Project): { name: string; email: string }[] {
  const [client, to] = [{ name: frontOf(c, p).who, email: str(c.data.clientEmail).trim() || p.client.email.trim() }, noticeTo(c)]
  const notice = to ? [{ name: to, email: '' }] : []
  return hadBy(c).some((s) => s.to === to) ? [client, ...notice] : [...notice, client]
}

/** Pass the PDF on with these words: by the phone's Share sheet or, where there is none, saved and with the email to attach it to written. False when it was put away without going anywhere. */
export async function passOn(c: Certificate, p: Project, file: { blob: Blob; name: string }, to: { name: string; email: string }, title: string, text: string): Promise<boolean> {
  const st = useStore.getState()
  // a draft is sent to be looked over, and a copy that was handed over is somebody else's to keep track of
  const keep = c.status === 'issued' && !p.shared && !readOnly(st)
  if (canSend()) {
    if ((await sendFile(file.blob, file.name, title, text)) !== 'sent') return false
    if (keep) await markSent(c, p, to, 'Marked as sent')
    return true
  }
  await writeEmail(file, to.email, title, text)
  const words = 'The PDF is in your downloads: attach it to the email'
  if (keep) await markSent(c, p, to, words)
  else st.toast(words)
  return true
}

/**
 * Kept beside an issued certificate, in its job whether or not that is open, with a way to say that it has not gone after
 * all. The certificate itself is not changed. A job that did not know whose it is, or their email, does now.
 */
export async function markSent(c: Certificate, p: Project, who: { name: string; email: string }, how: string): Promise<void> {
  const st = useStore.getState()
  const [name, email] = [who.name.trim(), who.email.trim()]
  const put = (sent: Certificate['sent']) =>
    changeJob(p.id, (d) => {
      const x = d.certificates.find((y) => y.id === c.id)
      if (!x) return
      if (sent) x.sent = sent
      else delete x.sent
      if (!d.client.name.trim() && name !== noticeTo(x)) d.client.name = name
      if (!d.client.email.trim() && d.client.name.trim() === name) d.client.email = email
    })
  // whoever had it before is kept as well: when the network operator was told is still wanted once the client has a copy
  const [to, before] = [name || email, hadBy(c).filter((s) => s.to !== (name || email)).map(({ at, to }) => ({ at, ...(to ? { to } : {}) }))]
  if (await put({ at: today(), ...(to ? { to } : {}), ...(before.length ? { before } : {}) })) st.toastWith(how, { label: 'It has not been sent', run: () => void put(c.sent) })
}

/** What a certificate that has been issued says of the equipment it is about goes on the records of it, as a step of its own: the certificate is not taken back by Undo. Undefined where there is nothing to put there. */
export function ontoRegister(id: ID): { n: number; back: () => void } | undefined {
  const { project: p, mutate, toastUndo } = useStore.getState()
  const c = p?.certificates.find((x) => x.id === id)
  if (!p || c?.status !== 'issued') return undefined
  const ids = new Set(toRegister({ ...p, assets: JSON.parse(JSON.stringify(p.assets)) as Project['assets'] }, c))
  if (!ids.size) return undefined
  const was = new Map(p.assets.filter((a) => ids.has(a.id)).map((a) => [a.id, a]))
  mutate((d) => void toRegister(d, c))
  const back = () => {
    mutate((d) => void (d.assets = d.assets.map((a) => was.get(a.id) ?? a)))
    toastUndo('Assets put back as they were')
  }
  return { n: ids.size, back }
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
  const text = c.file ? `${no} and its PDF will be taken off this build. You can undo this.` : c.from ? `${no} and the original it was copied from will be taken off this build. You can undo this.` : c.status === 'issued' ? `${no} has been issued. Deleting it takes the only copy kept in this build. You can undo this.` : `${no} will be removed from this build. You can undo this.`
  if (!(await confirmDialog('Delete this certificate?', text))) return false
  const { mutate, setUi, ui, toastUndo } = useStore.getState()
  if (ui.certId === c.id) setUi({ certId: undefined })
  mutate((d) => dropCert(d, c.id))
  toastUndo(`${no} deleted`)
  return true
}

/** What a new one is begun with: on an example it has the number after those that are there, as the next one of this device's own is for a real one. */
const numberedOn = (p: Project, s: Settings): Settings => ({ ...s, certSeq: seqOn(p, s) })

/** Put a certificate at the top of the list, move this device's count past its number, and open it. */
function take(cert: Certificate) {
  const { mutate, project, setSettings, setUi } = useStore.getState()
  const form = formOf(cert)
  // what nearly every one of them says goes in with it, so that taking it back is one step
  if (form && opensQuick()) putUsual(project ? onThisJob(form, project) : form, cert)
  mutate((d) => void d.certificates.unshift(cert))
  // one on an example is as made up as the rest of it, and the next real one has the number still
  if (!project?.example) setSettings((x) => void (x.certSeq = Math.max(x.certSeq, (parseNumber(cert.number)?.n ?? 0) + 1)))
  setUi({ certId: cert.id, certQuick: opensQuick() })
  // the quick way through says which it is at the top, with an Undo of its own
  if (!opensQuick()) said(`${form ? pickName(form) : 'Certificate'} started`)
}

/** `pick`: which form, and in which cut where it has more than one, as in "eicr:full". */
export function startCertificate(pick: string, start: Start = {}): void {
  const { project: p, settings } = useStore.getState()
  if (p && pickOf(pick)) take(newCertificate(pick, p, numberedOn(p, settings), start))
}

/** This should have been another form: make it one, keeping what the two have in common. */
export function putOnForm(cert: Certificate, pick: string): void {
  const { project: p, settings, mutate, setSettings } = useStore.getState()
  const [was, form] = [formOf(cert), pickOf(pick)]
  if (!p || !was || !form || pickId(was) === pick) return
  const same = was.id === form.id
  const fresh = newCertificate(pick, p, numberedOn(p, settings), { ...(cert.covers ? { scope: cert.covers } : {}), of: equipmentAt(p, form.id, str(cert.data.of) || undefined)?.id })
  // the same form in another cut is still the same certificate, and so is one numbered in the one run with it
  const kept = same || was.prefix === form.prefix
  if (kept) fresh.number = cert.number
  mutate((d) => changeForm(d, cert.id, fresh, was, form))
  if (!kept && !p.example) setSettings((x) => void (x.certSeq = Math.max(x.certSeq, (parseNumber(fresh.number)?.n ?? 0) + 1)))
  said(`Changed to ${pickName(form)}`)
}

/** Started before the forms were laid out anew: put it on the new layout, with every tick that has the same item there. */
export function onNewLayout(cert: Certificate): void {
  let left = 0
  useStore.getState().mutate((d) => {
    const c = d.certificates.find((x) => x.id === cert.id)
    if (c && c.status !== 'issued') left = onNewest(c)
  })
  said(left ? `On the newer version now. ${left === 1 ? 'One answer' : `${left} answers`} had no item of the same words there` : 'On the newer version now')
}

/** Started on the wrong job: it goes to the right one with what was typed on it, and takes the rest from there. */
export async function moveCert(cert: Certificate, to: ID, name: string): Promise<void> {
  const st = useStore.getState()
  const [from, form] = [st.project, formOf(cert)]
  if (!from || !form) return
  const [at, found] = [from.certificates.findIndex((c) => c.id === cert.id), foundOn(cert, from)]
  const put = (d: Project) => {
    landOn(d, onto(cert, form, from, original(d) ?? d, st.settings), found)
    goesAlong(cert, from, d)
  }
  if (!(await st.changeOther(to, put))) return st.toast('That build could not be opened, so the certificate has stayed here.')
  st.setUi({ certId: undefined })
  st.mutate((d) => liftOff(d, cert.id))
  st.toastWith(
    `${nameAndNo(cert)} is now on ${name}`,
    { label: 'Open it', run: () => run(openCert(to, cert.id)) },
    {
      label: 'Undo',
      run: () =>
        run(
          (async () => {
            await changeJob(to, (d) => liftOff(d, cert.id))
            await changeJob(from.id, (d) => putBack(d, cert, at, found))
            useStore.getState().toast('Put back')
          })(),
        ),
    },
  )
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

/** What a report found that is still to be put right, on a quote with a line for each of them to put a price to. */
export async function quoteFor(report: Certificate): Promise<void> {
  const { project: p } = useStore.getState()
  if (!p) return
  const left = rows(remedialValues(report, p), 'works').filter((r) => r.done !== '✓')
  await startPaper('quote', {
    job: p.id,
    title: `Putting right what ${certNo(report)} found`,
    details: `To put right what was found on ${formOf(report)?.title ?? 'the report'} ${certNo(report)}${report.issued ? `, dated ${dayInFull(report.issued)}` : ''}.`,
    lines: left.map((r) => [r.code, r.fault].filter(Boolean).join(': ')),
  })
}

/** Charge for it: the quote there is made into an invoice or, with none, an invoice of its own. */
export async function invoiceFor(c: Certificate, quote?: Quote): Promise<void> {
  const { project: p } = useStore.getState()
  if (!p) return
  if (quote) {
    const at = { job: p.id, paper: paperId(quote) }
    // by way of the quote, which keeps the way back to here
    if (await openPaper({ ...at, kind: 'quote' })) await makeInvoiceOf(at)
    return
  }
  const what = `${certTitle(c)} ${certNo(c)}`.trim()
  // work that was drawn is priced from the drawing. An inspection or a visit is what there is to charge for, whatever is drawn
  await startPaper('invoice', { job: p.id, ...(p.only || VISITS.has(c.formId) ? { title: what, lines: [what] } : {}) })
}
const VISITS = new Set(['eicr', 'fire-service', 'el-periodic', 'el-monthly', 'pat', 'fire-domestic-service', 'extinguishers'])

/** Send templates to somebody else in the firm, or keep them, as a file that Import takes in. */
export async function sendTemplates(list: readonly CertTemplate[]): Promise<void> {
  const one = list.length === 1 ? list[0].name : 'Certificate templates'
  await sendFile(new Blob([JSON.stringify(templateFile(list))], { type: 'application/json' }), `${safeName(one)}.templates.eproject.json`, one)
}

/** Start one from another, on the same form or on one that asks for some of the same things. */
export function startFrom(src: Certificate, carry: Carry, pick = pickOn(src)): void {
  const { project: p, settings } = useStore.getState()
  const form = pickOf(pick)
  if (!p || !form) return
  // a Minor Works is for one circuit
  const scope = form.id === 'meiwc' && src.covers?.length !== 1 ? undefined : src.whole ? undefined : src.covers
  const fresh = form.id === src.formId ? undefined : newCertificate(pick, p, numberedOn(p, settings), { scope, afresh: !carry.results })
  take(copyCert(src, form, carry, p, numberedOn(p, settings), fresh, formOf(src)))
}
