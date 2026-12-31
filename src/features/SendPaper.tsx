// Sending a quote or an invoice: as a PDF by email or message to anybody, or into the account of a customer
// who has one. Nothing is marked as sent until it has gone, and that can be taken back as well. And asking after one
// that has been sent already: for an answer, or for the money.

import { Check, Download, Eye, Mail, Send } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { downloadBlob } from '../model/actions'
import { invoiceStep, quoteStep, setInvoiceStep, setQuoteStep } from '../model/papers'
import { localToday } from '../model/progress'
import { addDays, byOthers, goesOn, hold, money, paidTo, saysHow, tradeOf } from '../model/quote'
import { useStore } from '../model/store'
import type { Project, Quote } from '../model/types'
import { canSend, sendFile, writeEmail } from '../platform/send'
import { twice } from '../ui/lazy'
import { closePdf, showPdf } from '../ui/pdf'
import { Field, Modal, Text, Toggle } from '../ui/kit'
import { askedToday, askingOf, changePaper, coverOf, doneSending, makePaper, openPaper, paperNo, readPaper, setTrade, sumOf, trade, useSending, type PaperAt } from './papers'
import { PayBoxes } from './PayBoxes'
import { SendWords } from './Words'
import './work.css'

const ToAccount = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/PaperTo'))) : undefined

/** Say that it has gone, and leave a way to say that it has not, or whatever else goes with how it went. */
export async function markSent(at: PaperAt, how: string, more?: { label: string; run: () => void }): Promise<void> {
  const st = useStore.getState()
  const got = await readPaper(at)
  if (!got) return
  const now = sumOf(got.p, got.q, at.kind)
  const was = at.kind === 'invoice' ? invoiceStep(got.q, now.total) : quoteStep(got.q)
  const step = (to: 'sent' | 'draft') => changePaper(at, (q, job) => (at.kind === 'invoice' ? setInvoiceStep(job, q, to, now, trade()) : setQuoteStep(job, q, to, now, trade())))
  if (was !== 'draft') {
    // sent again after a change: what it comes to is what they have been told now
    await changePaper(at, (q, job) => {
      if (at.kind === 'invoice') q.invoice!.total = now.total
      else if (q.sent) q.sent.total = now.total
      hold(job, q, sumOf(job, q), trade())
    })
    return more ? st.toastWith(how, more) : st.toast(how)
  }
  await step('sent')
  st.toastWith(how, more ?? { label: 'It has not been sent', run: () => void step('draft') })
}

/** They have had it. A few polite words, and the PDF again if it helps. */
function Ask({ at }: { at: PaperAt }) {
  const [got, setGot] = useState<{ p: Project; q: Quote }>()
  const [text, setText] = useState('')
  const [longer, setLonger] = useState(false)
  const [file, setFile] = useState<{ blob: Blob; name: string }>()
  const own = useRef(false)
  const over = got && at.kind === 'quote' && addDays(got.q.date, got.q.validDays) < localToday()
  useEffect(() => {
    void readPaper(at).then((x) => {
      if (!x) return doneSending()
      const old = at.kind === 'quote' && addDays(x.q.date, x.q.validDays) < localToday()
      setGot(x)
      setLonger(old)
      setText(askingOf(x.p, x.q, at.kind, old).text)
      void makePaper(x.p, x.q, at.kind).then(setFile)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!got) return null
  const { p, q } = got
  const no = paperNo(q, at.kind)
  const { title } = askingOf(p, q, at.kind)
  const done = () => {
    doneSending()
    void askedToday(at, no, longer)
  }
  return (
    <Modal title={at.kind === 'invoice' ? `Remind them about invoice ${no}` : `Ask about quote ${no}`} onClose={doneSending}>
      <SendWords
        name={p.client.name}
        text={text}
        onText={(v) => {
          own.current = true
          setText(v)
        }}
        phone={p.client.phone}
        email={p.client.email}
        subject={title}
        onSent={done}
      >
        {over && (
          <Toggle
            label="Let it stand for another 30 days"
            checked={longer}
            onChange={(on) => {
              setLonger(on)
              if (!own.current) setText(askingOf(p, q, 'quote', on).text)
            }}
          />
        )}
        <div className="row wrap gap8">
          <button className="btn ghost" disabled={!file} onClick={() => file && showPdf({ ...file, title, text, send: closePdf, sendLabel: 'Go on and ask' })}>
            <Eye size={16} /> See the PDF
          </button>
          <button
            className="btn ghost"
            disabled={!file}
            onClick={() =>
              file &&
              void (canSend() ? sendFile(file.blob, file.name, title, text) : writeEmail(file, p.client.email, title, text).then(() => 'sent' as const)).then((how) => how !== 'cancelled' && done())
            }
          >
            <Send size={16} /> Send it with the PDF again
          </button>
        </div>
      </SendWords>
    </Modal>
  )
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
  const turn = useRef(0)
  const settings = useStore((s) => s.settings)
  const mine = useMemo(() => tradeOf(settings), [settings])
  /** It did not say how to pay when this was opened. The boxes stay while they are being filled in. */
  const [asks, setAsks] = useState(false)

  // made while the sheet is being read: a phone will only open its own Share sheet straight after a tap
  const load = async (first: boolean) => {
    const mine = ++turn.current
    setFile(undefined)
    const x = await readPaper(at)
    if (!x) return doneSending()
    if (first) {
      kept.current = { name: x.p.client.name, email: x.p.client.email }
      setWho(kept.current)
      setAsks(at.kind === 'invoice' && !x.p.example && !byOthers(x.p, x.q) && !saysHow(paidTo(x.p, x.q, trade())))
    }
    if (!own.current) setText(coverOf(x.p, x.q, at.kind).text)
    // as it will be once it has gone: with the date of the day it goes on it
    setGot({ p: x.p, q: goesOn(x.q, at.kind, localToday()) })
    const made = await makePaper(x.p, x.q, at.kind)
    // changed again while it was being made: there is another on the way
    if (mine === turn.current) setFile(made)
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
  // the same once their bank details have been put in here
  const paid = `${JSON.stringify(mine.bank)}${mine.payTo}`
  const drawn = useRef(paid)
  useEffect(() => {
    if (!got || drawn.current === paid) return
    setFile(undefined)
    const soon = setTimeout(() => {
      drawn.current = paid
      void load(false)
    }, 600)
    return () => clearTimeout(soon)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paid])
  if (!got) return null
  const { p, q } = got
  const { total, unpriced } = sumOf(p, q, at.kind)
  const title = coverOf(p, q, at.kind).title
  const step = at.kind === 'invoice' ? invoiceStep(q, total) : quoteStep(q)
  // a name typed and not on the PDF yet: it is not to be sent until it is
  const wait = !file || who.name.trim() !== p.client.name.trim() || who.email.trim() !== p.client.email.trim()

  const pass = async () => {
    if (!file || wait) return
    const how = await sendFile(file.blob, file.name, title, text)
    // put away without choosing anywhere: it has not gone
    if (how === 'cancelled') return
    await markSent(at, `Marked as sent`)
    doneSending()
  }
  const email = async () => {
    if (!file || wait) return
    await writeEmail(file, who.email, title, text)
    await markSent(at, `The PDF is in your downloads: attach it to the email`)
    doneSending()
  }
  const shut = () => {
    void keep()
    doneSending()
  }
  return (
    <Modal
      title={`Send ${word} ${paperNo(q, at.kind)}`}
      onClose={shut}
      footer={
        <>
          {step === 'draft' && (
            <button
              className="btn ghost"
              onClick={() => {
                void markSent(at, 'Marked as sent')
                doneSending()
              }}
            >
              <Check size={16} /> I have sent it another way
            </button>
          )}
          <span className="grow" />
          <button className="btn" onClick={shut}>
            Close
          </button>
        </>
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
        {(!total || unpriced > 0) && (
          <div className="note-line soft">
            <span>{!total ? `Nothing on this ${word} has a price yet.` : unpriced === 1 ? 'One thing on it has no price yet.' : `${unpriced} things on it have no price yet.`}</span>
            <button
              className="btn sm"
              onClick={() => {
                shut()
                void openPaper(at)
              }}
            >
              Put prices in
            </button>
          </div>
        )}
        {asks && step !== 'paid' && (
          <div className="card tight col gap8">
            <div>
              <b>How are they to pay you?</b>
              <div className="small muted">It is printed on the invoice, and on every one after it.</div>
            </div>
            <PayBoxes value={mine} onChange={setTrade} />
          </div>
        )}
        <div className="grid c2">
          <Text label="Who it is for" value={who.name} onChange={(v) => setWho({ ...who, name: v })} />
          <Text label="Their email" type="email" value={who.email} onChange={(v) => setWho({ ...who, email: v })} />
        </div>
        {/* what is on an example is made up, and goes into nobody's account */}
        {ToAccount && !p.example && (
          <Suspense fallback={<p className="small muted">One moment…</p>}>
            <ToAccount at={at} p={p} q={q} total={total} email={who.email} name={who.name} file={wait ? undefined : file} onPick={(c) => setWho(c)} />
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
      </div>
    </Modal>
  )
}

export default function SendPaperHost() {
  const at = useSending((s) => s.at)
  if (!at) return null
  const key = `${at.job}:${at.paper}:${at.kind}`
  return at.again ? <Ask key={`${key}:again`} at={at} /> : <Sheet key={key} at={at} />
}
