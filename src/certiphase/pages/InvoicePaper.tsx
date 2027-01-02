// An invoice, to be looked at and sent: the day it is to be paid by, what it says that it is for, and how it is to be paid. The
// PDF is made as soon as this is open, and again whenever something in it is changed, so that it can be sent at once.

import { Download, Eye, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { moved } from '../data/doing'
import { canShare, handOver } from '../data/files'
import { change, putChoices, theHost, useChoices, useCp, useHas, useRow } from '../data/store'
import { bankLines, type Invoice, lateSaid, saysHow, toldOn, usualWords } from '../model/invoice'
import { placeOf } from '../model/jobs'
import { goesTo, peopleOf, wordsFor } from '../model/message'
import { penceSaid } from '../model/money'
import type { Day, ID } from '../model/types'
import { daysBetween, full } from '../model/when'
import { Tag } from '../ui/brand'
import { Btn, Card, Field, Live, Note, Pill, Sheet, Toggle, useDay } from '../ui/kit'
import { LiveDay } from '../ui/liveday'
import { useClientOf } from '../ui/jobbits'
import { close, oops, open, say } from '../ui/nav'
import { useInvoices, usePaying } from '../ui/owing'
import { PayBoxes } from '../ui/payboxes'
import { canRead } from '../ui/Pdf'
import { readPdf } from '../ui/photos'
import { SendBy } from '../ui/send'
import { ClientForm, MessageSheet } from './later'

/** What is the same on every invoice, without going to the settings for it. */
function Details() {
  const { company } = useChoices()
  return (
    <Sheet title="On every invoice" foot={<Btn as="lead" onClick={close}>Done</Btn>} loses={false}>
      <Field label="Company name">{(id) => <Live id={id} value={company.name} save={(name) => putChoices((c) => ({ company: { ...c.company, name } }))} />}</Field>
      <label className="cp-field"><span className="cp-label">Address</span><Live area value={company.address} save={(address) => putChoices((c) => ({ company: { ...c.company, address } }))} /></label>
      <PayBoxes />
      <p className="cp-hint">These are kept under Settings, Company.</p>
    </Sheet>
  )
}

export function InvoicePaper({ job, charge }: { job: ID; /** Which one, on a job that is charged by the hour. */ charge?: ID }) {
  const x = useInvoices(job).find((i) => i.charge === charge)
  // deleted on another device while it was open here
  return x ? <Paper x={x} /> : <Sheet mid title="Invoice"><p className="cp-2">This invoice has been deleted.</p></Sheet>
}

function Paper({ x }: { x: Invoice }) {
  const all = useCp((s) => s.all)
  const pay = usePaying()
  const has = useHas('invoices')
  const on = useDay()
  const { company } = useChoices()
  const j = useRow('jobs', x.job)!
  const c = useClientOf(j)
  const raw = x.charge ? all.charges[x.charge].words : all.money[x.job].invoice_words
  const days = x.charge ? toldOn(all, all.charges[x.charge]) : undefined
  const [whole, setWhole] = useState(false)
  const [made, setMade] = useState<{ blob: Blob; name: string; of: string }>()
  // everything that is on it. One that has been made from the same is as good as another
  const of = JSON.stringify([x, pay, company, c, placeOf(j, c), j.site, j.finished_at, all.money[x.job].po_number, whole])
  useEffect(() => {
    let gone = false
    void import('../data/invoice')
      .then((m) => m.invoicePdf(x, pay, whole))
      .then((is) => !gone && setMade({ ...is, of }), oops)
    return () => void (gone = true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `of` is all of it, in one
  }, [of])
  const ready = made?.of === of ? made : undefined
  const put = (row: { on?: Day; due_on?: Day | null; words?: string; reverse_rate?: number | null }) => {
    const { on: day, words, ...rest } = row
    const due = day ? moved(x.on, x.charge ? all.charges[x.charge].due_on : all.money[x.job].due_on, day) : {}
    const undo = x.charge
      ? change('charges', x.charge, { ...rest, ...due, ...(day ? { on_day: day } : {}), ...(words === undefined ? {} : { words }) })
      : change('money', x.job, { ...rest, ...due, ...(day ? { invoiced_on: day } : {}), ...(words === undefined ? {} : { invoice_words: words }) })
    say('Invoice updated', { name: 'Undo', act: undo })
  }
  const to = goesTo('invoice', peopleOf(j, c))
  const { subject, words } = wordsFor('invoice', { company, me: '', to, job: j, client: c, invoice: x, pay })
  const share = canShare()
  const settings = () => open(<Details />)
  const usual = usualWords(j)
  const more = j.about.trim() && !raw.includes(j.about.trim()) ? `${raw.trim() || usual}\n${j.about.trim()}`.slice(0, 2000) : ''
  const late = daysBetween(x.due, on)
  return (
    <Sheet
      title={`Invoice ${x.number}`.trim()}
      more={j.number !== x.number && <Tag>{j.number}</Tag>}
      loses={false}
      foot={
        <>
          {canRead() && <Btn big disabled={!ready} onClick={() => readPdf(ready!.blob, ready!.name)}><Eye size={16} />View</Btn>}
          <Btn as="lead" big disabled={!ready} onClick={() => void handOver(ready!.blob, ready!.name, subject, words)}>{share ? <Send size={16} /> : <Download size={16} />}{share ? 'Send' : 'Download PDF'}</Btn>
        </>
      }
    >
      <dl className="cp-dl cp-sums cp-sum" style={{ marginTop: 0 }}>
        <dt>Total{x.vat > 0 && ', including VAT'}</dt><dd>{penceSaid(x.total)}</dd>
        {x.paid > 0 && <><dt>Paid</dt><dd>−{penceSaid(x.paid)}</dd></>}
        <dt className="cp-h">{x.settled ? 'Paid in full' : 'Amount due'}</dt><dd className="cp-h">{penceSaid(x.left)}</dd>
      </dl>
      <div className="cp-two half">
        <Field label="Invoice date">{(id) => <LiveDay id={id} must value={x.on} save={(d) => d && put({ on: d })} />}</Field>
        {has && <Field label="Payment due" hint={x.settled ? undefined : <span className={late > 0 ? 'cp-late' : undefined}>{lateSaid(late)}</span>}>{(id) => <LiveDay id={id} must value={x.due} save={(d) => d && put({ due_on: d })} />}</Field>}
      </div>
      {has && (
        <div className="cp-field">
          <label className="cp-field">
            <span className="cp-label">What it is for</span>
            <Live area value={raw} save={(w) => put({ words: w })} placeholder={usual} />
          </label>
          {more && <div className="cp-btns"><Btn small onClick={() => put({ words: more })}>Add the description of work</Btn></div>}
        </div>
      )}
      {days && <Toggle on={whole} set={setWhole} hint="The hours on each date, and the materials with what is charged for each. No names, and not what you paid.">Show the dates, hours and materials</Toggle>}
      {has && !x.vat && (!!pay.vat_no || !!x.reverse) && (
        <Toggle on={!!x.reverse} set={(yes) => put({ reverse_rate: yes ? (theHost().eproject?.rates?.()?.reverse ?? 20) : null })} hint="For building work for another VAT-registered business that will sell it on. The invoice then says that the customer accounts for the VAT to HMRC.">Domestic reverse charge</Toggle>
      )}
      {late > 0 && !x.settled && <Note more={<Btn small onClick={() => open(<MessageSheet job={x.job} as="remind" charge={x.charge} />)}>Remind</Btn>}>{x.reminded ? `Overdue. The last reminder was sent on ${full(x.reminded)}.` : 'This invoice is overdue, and no reminder has been noted.'}</Note>}
      {!x.settled && (
        <Card title="How to pay" more={<Btn small as="plain" onClick={settings}>{saysHow(pay) ? 'Change' : 'Add'}</Btn>}>
          {saysHow(pay) ? (
            <>
              {pay.account.trim() && <dl className="cp-dl">{[...bankLines(pay), ['Reference', x.number]].map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd className="cp-num">{v}</dd></div>)}</dl>}
              {pay.words.trim() && <p className="cp-2 cp-words" style={{ marginTop: pay.account.trim() ? 12 : 0 }}>{pay.words.trim()}</p>}
            </>
          ) : (
            <p className="cp-2">No bank details have been added, so the invoice does not say how to pay.</p>
          )}
        </Card>
      )}
      {x.vat > 0 && !pay.vat_no && <Note more={<Btn small onClick={settings}>Add</Btn>}>There is VAT on this invoice, and no VAT number has been added. An invoice with VAT has to show it.</Note>}
      {!company.name.trim() || !company.address.trim() ? <Note more={<Btn small onClick={settings}>Add</Btn>}>An invoice has to show your company’s name and address.</Note> : null}
      {!c ? <Note>No client has been assigned to this job, so the invoice does not say who it is for.</Note> : !c.address.trim() && <Note more={<Btn small onClick={() => open(<ClientForm was={c} />)}>Add</Btn>}>An invoice has to show the customer’s address, and none has been recorded for {c.name}.</Note>}
      {!share && (
        <div className="cp-field">
          <span className="cp-label">Send it to {to?.name || 'the customer'}</span>
          <div className="cp-btns"><SendBy small mail to={to} subject={subject} words={words} /></div>
          <span className="cp-hint">Attach the PDF to the email once it has been downloaded.</span>
        </div>
      )}
      {x.settled && <div><Pill look="good">Paid in full</Pill></div>}
    </Sheet>
  )
}
