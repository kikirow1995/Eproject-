// Sending a quote or an invoice: as a PDF by email or message to anybody, or into the account of a customer
// who has one. Nothing is marked as sent until it has gone, and that can be taken back as well.

import { Check, Download, Eye, Mail, Send } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { downloadBlob } from '../model/actions'
import { invoiceStep, quoteStep, setInvoiceStep, setQuoteStep } from '../model/papers'
import { money } from '../model/quote'
import { useStore } from '../model/store'
import type { Project, Quote } from '../model/types'
import { canSend, sendFile } from '../platform/send'
import { twice } from '../ui/lazy'
import { closePdf, showPdf } from '../ui/pdf'
import { Field, Modal, Text } from '../ui/kit'
import { changePaper, coverOf, doneSending, makePaper, paperNo, readPaper, totalOf, useSending, type PaperAt } from './papers'

const ToAccount = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/PaperTo'))) : undefined

/** Say that it has gone, and leave a way to say that it has not. */
export async function markSent(at: PaperAt, how: string): Promise<void> {
  const st = useStore.getState()
  const got = await readPaper(at)
  if (!got) return
  const total = totalOf(got.p, got.q)
  const was = at.kind === 'invoice' ? invoiceStep(got.q, total) : quoteStep(got.q)
  if (was === 'draft') await changePaper(at, (q, job) => (at.kind === 'invoice' ? setInvoiceStep(job, q, 'sent', total) : setQuoteStep(job, q, 'sent', total)))
  // sent again after a change: what it came to is what they have been told now
  else if (at.kind === 'quote' && was === 'sent') await changePaper(at, (q) => void (q.sent && (q.sent.total = total)))
  if (was === 'draft') st.toastWith(how, { label: 'It has not been sent', run: () => void changePaper(at, (q, job) => (at.kind === 'invoice' ? setInvoiceStep(job, q, 'draft', total) : setQuoteStep(job, q, 'draft', total))) })
  else st.toast(how)
}

function Sheet({ at }: { at: PaperAt }) {
  const [got, setGot] = useState<{ p: Project; q: Quote }>()
  const [file, setFile] = useState<{ blob: Blob; name: string }>()
  const [who, setWho] = useState({ name: '', email: '' })
  const [text, setText] = useState('')
  const own = useRef(false)
  const kept = useRef({ name: '', email: '' })
  const word = at.kind === 'invoice' ? 'invoice' : 'quote'
  const share = canSend()

  // made while the sheet is being read: a phone will only open its own Share sheet straight after a tap
  const load = async (first: boolean) => {
    const x = await readPaper(at)
    if (!x) return doneSending()
    if (first) {
      kept.current = { name: x.p.client.name, email: x.p.client.email }
      setWho(kept.current)
    }
    if (!own.current) setText(coverOf(x.p, x.q, at.kind).text)
    setGot(x)
    setFile(await makePaper(x.p, x.q, at.kind))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void load(true), [])

  /** Who it is for is kept with the job, and printed at the top. */
  const keep = async () => {
    const [name, email] = [who.name.trim(), who.email.trim()]
    if (name === kept.current.name && email === kept.current.email) return
    kept.current = { name, email }
    await changePaper(at, (_, job) => void Object.assign(job.client, { name, email }))
    await load(false)
  }
  // as they stop typing, so that the PDF is ready again by the time it is asked for
  useEffect(() => {
    if (!got) return
    const soon = setTimeout(() => void keep(), 600)
    return () => clearTimeout(soon)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who])
  if (!got) return null
  const { p, q } = got
  const total = totalOf(p, q)
  const title = coverOf(p, q, at.kind).title
  const step = at.kind === 'invoice' ? invoiceStep(q, total) : quoteStep(q)
  const wait = !file

  const pass = async () => {
    if (!file) return
    await keep()
    const how = await sendFile(file.blob, file.name, title, text)
    // put away without choosing anywhere: it has not gone
    if (how === 'cancelled') return
    await markSent(at, `Marked as sent`)
    doneSending()
  }
  const email = async () => {
    if (!file) return
    await keep()
    await downloadBlob(file.blob, file.name)
    const a = document.createElement('a')
    a.href = `mailto:${encodeURIComponent(who.email.trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`
    a.click()
    await markSent(at, `The PDF is in your downloads: attach it to the email`)
    doneSending()
  }
  return (
    <Modal
      title={`Send ${word} ${paperNo(q, at.kind)}`}
      onClose={() => {
        void keep()
        doneSending()
      }}
      footer={
        <button
          className="btn"
          onClick={() => {
            void keep()
            doneSending()
          }}
        >
          Close
        </button>
      }
    >
      <div className="col gap12">
        <div className="row wrap gap8">
          <div className="grow">
            <b className="price-big" style={{ fontSize: 22 }}>{money(total)}</b>
            <div className="tiny muted">{q.title || p.name}</div>
          </div>
          <button className="btn" disabled={wait} onClick={() => file && showPdf({ ...file, title, text, send: closePdf, sendLabel: 'Go on and send it' })}>
            <Eye size={16} /> {wait ? 'Getting it ready…' : 'See the PDF'}
          </button>
        </div>
        <div className="grid c2">
          <Text label="Who it is for" value={who.name} onChange={(v) => setWho({ ...who, name: v })} />
          <Text label="Their email" type="email" value={who.email} onChange={(v) => setWho({ ...who, email: v })} />
        </div>
        {ToAccount && (
          <Suspense fallback={<p className="small muted">One moment…</p>}>
            <ToAccount at={at} p={p} q={q} total={total} email={who.email} file={file} onPick={(c) => setWho(c)} onKeep={keep} />
          </Suspense>
        )}
        <div className="card tight col gap8">
          <div>
            <b>As a PDF, to anybody</b>
            <div className="small muted">{share ? 'By email, WhatsApp, text or however you like. They do not need an account.' : 'They do not need an account.'}</div>
          </div>
          <Field label="The message with it">
            <textarea
              rows={4}
              value={text}
              onChange={(e) => {
                own.current = true
                setText(e.target.value)
              }}
            />
          </Field>
          <div className="row wrap gap8">
            {share ? (
              <button className="btn primary" disabled={wait} onClick={() => void pass()}>
                <Send size={16} /> {wait ? 'Getting it ready…' : 'Send the PDF'}
              </button>
            ) : (
              <button className="btn primary" disabled={wait} onClick={() => void email()} title="Saves the PDF and opens an email to them, for you to attach it to">
                <Mail size={16} /> {wait ? 'Getting it ready…' : 'Save it and write the email'}
              </button>
            )}
            <button className="btn" disabled={wait} onClick={() => file && void downloadBlob(file.blob, file.name)}>
              <Download size={16} /> Save the PDF
            </button>
          </div>
          {!share && <div className="tiny muted">Your email opens with the words in. A web page cannot attach a file for you, so attach the PDF from your downloads.</div>}
        </div>
        {step === 'draft' && (
          <button
            className="btn ghost"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => {
              void markSent(at, 'Marked as sent')
              doneSending()
            }}
          >
            <Check size={16} /> I have sent it another way
          </button>
        )}
      </div>
    </Modal>
  )
}

export default function SendPaperHost() {
  const at = useSending((s) => s.at)
  return at ? <Sheet key={`${at.job}:${at.paper}:${at.kind}`} at={at} /> : null
}
