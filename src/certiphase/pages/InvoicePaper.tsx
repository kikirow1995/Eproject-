// An invoice, to be looked at and sent: the day it is to be paid by, what it says that it is for, and how it is to be paid. The
// PDF is made as soon as this is open, and again whenever something in it is changed, so that it can be sent at once.

import { Download, Eye, Pencil, Send, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { moved } from '../data/doing'
import { canShare, handOver } from '../data/files'
import { add, change, del, putChoices, set, useChoices, useCp, useFull, useHas, useMe, useRow } from '../data/store'
import { ratesThere } from '../data/usual'
import { bankLines, type Invoice, lateSaid, saysHow, toldOn, usualWords } from '../model/invoice'
import { placeOf } from '../model/jobs'
import { goesTo, peopleOf, wordsFor } from '../model/message'
import { penceSaid, pounds, rateOf, VAT_RATES, vatAt } from '../model/money'
import type { Day, ID } from '../model/types'
import { daysBetween, full } from '../model/when'
import { Tag } from '../ui/brand'
import { Btn, Card, Choose, Field, Live, Note, Pill, Pounds, Sheet, sure, Toggle, useDay } from '../ui/kit'
import { LiveDay } from '../ui/liveday'
import { useClientOf } from '../ui/jobbits'
import { close, go, oops, open, say } from '../ui/nav'
import { useInvoices, usePaying } from '../ui/owing'
import { PayBoxes } from '../ui/payboxes'
import { canRead } from '../ui/Pdf'
import { readPdf } from '../ui/photos'
import { SendBy } from '../ui/send'
import { InvoiceSheet } from './Charges'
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

/** What one at an agreed price comes to, to be put right where it is looked at. */
function Amount({ job }: { job: ID }) {
  const m = useRow('money', job)
  const full_ = useFull()
  // the amount can be cleared to put in another, and the rate is still the same
  const is = rateOf(m)
  const [last, setLast] = useState(is)
  if (is !== undefined && is !== last) setLast(is)
  if (!m) return null
  const rate = is ?? ((m.vat_pence ?? null) === null ? last : undefined)
  const put = (pence: number | null, at: number | undefined) => set('money', job, { invoice_pence: pence, ...(full_ && at !== undefined ? { vat_pence: pence ? vatAt(pence, at) : null } : {}) })
  const own = rate === undefined && (m.vat_pence ?? null) !== null
  const rates: [string, string][] = VAT_RATES.map((r) => [String(r), r ? `VAT at ${r}%` : 'No VAT'])
  return (
    <div className="cp-two half">
      <Pounds label="Amount" value={m.invoice_pence ?? null} set={(v) => put(v, rate)} hint="Before VAT" />
      {full_ && <Choose label="VAT" value={own ? 'own' : String(rate ?? 0)} set={(v) => v !== 'own' && put(m.invoice_pence, Number(v))} options={own ? [...rates, ['own', pounds(m.vat_pence)]] : rates} />}
    </div>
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
  const me = useMe()
  /** Whoever made it can change it, and so can the creator. To anybody else on the job it is only there to be seen and sent. */
  const mine = me.boss || (!x.charge && all.money[x.job].billed_by === me.id)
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
  const drop = () => sure({
    title: `Delete invoice ${x.number}?`, children: `The job is kept, and goes back to being ready to invoice.${x.paid > 0 ? ' Payments that have been recorded are kept.' : ''}`, yes: 'Delete invoice', as: 'stop',
    act: () => {
      const [row, m] = [all.charges[x.charge ?? ''], all.money[x.job]]
      if (row) del('charges', row.id)
      // what it was for is the price of the job, where nobody had put one
      const undo = row ? () => void add('charges', row) : change('money', x.job, { invoiced_on: null, due_on: null, reminded_on: null, invoice_number: '', invoice_pence: null, vat_pence: null, quote_pence: m.quote_pence ?? m.invoice_pence })
      close()
      say('Invoice deleted', { name: 'Undo', act: undo })
    },
  })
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
      {!mine ? <p className="cp-2 cp-sm">Dated {full(x.on)}, {x.settled ? 'and paid in full' : `to be paid by ${full(x.due)}`}</p> : x.charge ? (
        <div className="cp-btns"><Btn small onClick={() => open(<InvoiceSheet job={x.job} was={all.charges[x.charge!]} />)}><Pencil size={15} />Change the amounts</Btn></div>
      ) : <Amount job={x.job} />}
      {mine && <div className="cp-two half">
        <Field label="Invoice date">{(id) => <LiveDay id={id} must value={x.on} save={(d) => d && put({ on: d })} />}</Field>
        {has && <Field label="Payment due" hint={x.settled ? undefined : <span className={late > 0 ? 'cp-late' : undefined}>{lateSaid(late)}</span>}>{(id) => <LiveDay id={id} must value={x.due} save={(d) => d && put({ due_on: d })} />}</Field>}
      </div>}
      {has && mine && (
        <div className="cp-field">
          <label className="cp-field">
            <span className="cp-label">What it is for</span>
            <Live area value={raw} save={(w) => put({ words: w })} placeholder={usual} />
          </label>
          {more && <div className="cp-btns"><Btn small onClick={() => put({ words: more })}>Add the description of work</Btn></div>}
        </div>
      )}
      {days && <Toggle on={whole} set={setWhole} hint="The hours on each date, and the materials with what is charged for each. No names, and not what you paid.">Show the dates, hours and materials</Toggle>}
      {has && mine && !x.vat && (!!pay.vat_no || !!x.reverse) && (
        <Toggle on={!!x.reverse} set={(yes) => put({ reverse_rate: yes ? (ratesThere()?.reverse ?? 20) : null })} hint="For building work for another VAT-registered business that will sell it on. The invoice then says that the customer accounts for the VAT to HMRC.">Domestic reverse charge</Toggle>
      )}
      {mine && late > 0 && !x.settled && <Note more={<Btn small onClick={() => open(<MessageSheet job={x.job} as="remind" charge={x.charge} />)}>Remind</Btn>}>{x.reminded ? `Overdue. The last reminder was sent on ${full(x.reminded)}.` : 'This invoice is overdue, and no reminder has been noted.'}</Note>}
      {!x.settled && (
        <Card title="How to pay" more={me.boss && <Btn small as="plain" onClick={settings}>{saysHow(pay) ? 'Change' : 'Add'}</Btn>}>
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
      {me.boss && x.vat > 0 && !pay.vat_no && <Note more={<Btn small onClick={settings}>Add</Btn>}>There is VAT on this invoice, and no VAT number has been added. An invoice with VAT has to show it.</Note>}
      {me.boss && (!company.name.trim() || !company.address.trim()) ? <Note more={<Btn small onClick={settings}>Add</Btn>}>An invoice has to show your company’s name and address.</Note> : null}
      {!c ? <Note>No client has been assigned to this job, so the invoice does not say who it is for.</Note> : me.boss && !c.address.trim() && <Note more={<Btn small onClick={() => open(<ClientForm was={c} />)}>Add</Btn>}>An invoice has to show the customer’s address, and none has been recorded for {c.name}.</Note>}
      {!share && (
        <div className="cp-field">
          <span className="cp-label">Send it to {to?.name || 'the customer'}</span>
          <div className="cp-btns"><SendBy small mail to={to} subject={subject} words={words} /></div>
          <span className="cp-hint">Attach the PDF to the email once it has been downloaded.</span>
        </div>
      )}
      {x.settled && <div><Pill look="good">Paid in full</Pill></div>}
      <div className="cp-btns">
        <Btn onClick={() => go('job', { id: x.job, tab: 'money' })}>Open job {j.number}</Btn>
        {mine && (me.boss || !x.paid) && <Btn as="bad" onClick={drop}><Trash2 size={16} />Delete invoice</Btn>}
      </div>
    </Sheet>
  )
}
