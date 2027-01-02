// A quote: writing one, for a client who may be new and with no build and no job needed, and then looking at it, sending it, and
// turning it into a job once the customer has said yes.

import { ArrowUp, Check, CheckCheck, Copy, Download, Eye, Pencil, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { acceptQuote, BLANK, type ClientDraft, freshQuote, saveQuote } from '../data/doing'
import { canShare, handOver } from '../data/files'
import { add, change, del, theHost, useChoices, useCp, useMe, useRow } from '../data/store'
import { ratesThere } from '../data/usual'
import type { Drawn } from '../host'
import { inOneLine, whoIs } from '../model/jobs'
import { goesTo, peopleOf, wordsFor } from '../model/message'
import { penceSaid, pounds } from '../model/money'
import { lineSum, quotePlace, quoteSaid, quoteSum, quoteTitle } from '../model/quote'
import { cutTo } from '../model/there'
import type { Day, ID, Job, Quote, QuoteLine } from '../model/types'
import { addDays, daysBetween, full, today } from '../model/when'
import { Area, Btn, Choose, Field, Note, numberIn, Pill, Pounds, Sheet, sure, Text, Toggle, useDay } from '../ui/kit'
import { JobNo } from '../ui/jobbits'
import { LiveDay } from '../ui/liveday'
import { close, go, oops, open, say } from '../ui/nav'
import { usePaying } from '../ui/owing'
import { canRead } from '../ui/Pdf'
import { readPdf } from '../ui/photos'
import { SendBy } from '../ui/send'
import { percent } from './Charges'
import { Entry } from './DoneJob'
import { type For, ForJob } from './ForJob'
import { PickClient, showWrong } from './JobForm'
import { ClientForm } from './later'

/** A line as it is typed. */
type Line = Omit<QuoteLine, 'qty' | 'pence'> & { qty: string; pence: number | null }
let last = 0
const blank = (): Line => ({ id: `l${Date.now().toString(36)}${++last}`, words: '', qty: '1', pence: null })
const VATS: [string, string][] = [['none', 'No VAT'], ['20', 'Add VAT at 20%'], ['5', 'Add VAT at 5%'], ['reverse', 'No VAT (reverse charge)']]

/** `like`: one to start from. `job`: the job that it is a price for, where there is one already. */
export function QuoteForm({ was, client, job, like }: { was?: Quote; client?: ID; job?: Job; like?: Quote }) {
  const from = was ?? like
  const [fresh] = useState(freshQuote)
  const host = theHost()
  // one that has been changed stays with its job. A second like it is for another, until it is said to be for the same
  const [on, setOn] = useState<For>(() => (job ? { job: job.id, no: job.number } : was ? { ...(was.job_id ? { job: was.job_id } : {}), no: was.job_no } : { no: '' }))
  const rates = ratesThere()
  const [who, setWho] = useState<ID | null>(from?.client_id ?? job?.client_id ?? client ?? null)
  const [draft, setDraft] = useState<ClientDraft>()
  const typed = useState('')
  const [x, setX] = useState(() => ({
    title: from?.title ?? job?.title ?? '', about: from?.about ?? job?.about ?? '', address: from?.address ?? job?.address ?? '', postcode: from?.postcode ?? job?.postcode ?? '', terms: from?.terms ?? fresh.terms,
    vat_rate: from ? from.vat_rate : fresh.vat_rate, reverse_rate: from ? from.reverse_rate : fresh.reverse_rate, made_on: was?.made_on ?? fresh.made_on, until_on: was ? was.until_on : fresh.until_on,
  }))
  const put = (y: Partial<typeof x>) => setX((z) => ({ ...z, ...y }))
  const [elsewhere, setElsewhere] = useState(!!(x.address || x.postcode))
  const [lines, setLines] = useState<Line[]>(() => (from?.lines.length ? from.lines.map((l) => ({ ...l, qty: String(Number(l.qty)) })) : [blank()]))
  const [tried, setTried] = useState(false)
  const putLine = (id: ID, y: Partial<Line>) => setLines(lines.map((l) => (l.id === id ? { ...l, ...y } : l)))
  const real = lines.map((l) => ({ ...l, qty: numberIn(l.qty) ?? 0, pence: l.pence ?? 0 }))
  const sum = quoteSum({ lines: real, vat_rate: x.vat_rate, reverse_rate: x.reverse_rate })
  const vat = x.reverse_rate && !x.vat_rate ? 'reverse' : x.vat_rate ? String(Number(x.vat_rate)) : 'none'
  const said = lines.some((l) => l.words.trim() || l.pence)
  const ready = (!!x.title.trim() || said) && (draft ? !!draft.name.trim() : !!who || !typed[0].trim())
  /** What is known of the job goes in where nothing has been put yet. */
  const pick = (to: For, of?: { job?: Job; build?: Drawn }) => {
    setOn(to)
    const j = of?.job
    const b = of?.build
    if (j) {
      if (!who && !draft) setWho(j.client_id)
      put({ title: x.title || j.title, about: x.about || j.about, ...(x.address || x.postcode ? {} : { address: j.address, postcode: j.postcode }) })
      if (j.address || j.postcode) setElsewhere(true)
    }
    if (!b) return
    put({ title: x.title || b.name })
    if (who || draft) return
    // whoever it is for there is a client here already, or is somebody new with what is known of them
    void host.eproject?.client(b.id).catch(() => undefined).then((c) => {
      const name = (c?.name || b.client).trim()
      const at = c?.address ? c : b
      const { all } = useCp.getState()
      const known = name ? whoIs(name, at.postcode, Object.values(all.clients), Object.values(all.jobs)) : undefined
      if (known) setWho((w) => w ?? known.id)
      else if (name) setDraft((d) => d ?? { ...BLANK, ...cutTo({ name, phone: c?.phone ?? '', email: c?.email ?? '', address: at.address, postcode: at.postcode }) })
    })
  }
  const save = () => {
    if (!ready) {
      setTried(true)
      return showWrong()
    }
    const done = saveQuote({ ...x, title: x.title.trim(), about: x.about.trim(), terms: x.terms.trim(), ...(elsewhere ? {} : { address: '', postcode: '' }), lines: real, ...(was?.state === 'accepted' ? {} : { job_id: on.job ?? null, job_no: on.no }) }, draft ?? who, was)
    close()
    if (!was && done) open(<QuotePaper id={done.id} />)
    if (done) say(was ? 'Quote updated' : `${useCp.getState().all.quotes[done.id]?.number || 'Quote'} created`, { name: 'Undo', act: done.back })
  }
  return (
    <Sheet wide title={was ? `Edit quote ${was.number}` : 'New quote'} foot={<><span className="cp-grow cp-num"><span className="cp-2 cp-sm">Total </span><b className="cp-b">{pounds(sum.total)}</b></span><Btn as="lead" big onClick={save}>{was ? 'Save' : 'Create quote'}</Btn></>}>
      {was?.state !== 'accepted' && <ForJob value={on} set={pick} client={who} fresh={was ? 'It goes on everything made for this job.' : undefined} />}
      <PickClient value={who} set={setWho} draft={draft} setDraft={setDraft} tried={tried} typed={typed} />
      <Text label="What it is for" value={x.title} set={(title) => put({ title: title.slice(0, 200) })} placeholder="For example, garden lighting" bad={tried && !x.title.trim() && !said && 'Say what it is for.'} />
      <Area label="Description" optional value={x.about} set={(about) => put({ about })} placeholder="What is included, and anything that is not" />
      <Toggle on={elsewhere} set={setElsewhere}>Site address is different from the client address</Toggle>
      {elsewhere && (
        <div className="cp-card cp-col">
          <Area label="Site address" rows={2} value={x.address} set={(address) => put({ address })} />
          <div className="cp-two"><Text label="Postcode" value={x.postcode} set={(postcode) => put({ postcode: postcode.toUpperCase() })} /></div>
        </div>
      )}
      <h3 className="cp-part">Prices</h3>
      <ul className="cp-entries">
        {lines.map((l, i) => (
          <Entry key={l.id} what="line" out={lines.length > 1 ? () => setLines(lines.filter((y) => y !== l)) : undefined} more={i > 0 && <Btn small as="plain" icon="Move up" onClick={() => setLines([...lines.slice(0, i - 1), l, lines[i - 1], ...lines.slice(i + 1)])}><ArrowUp size={17} /></Btn>}>
            <div className="all"><Area label={`Line ${i + 1}`} rows={2} value={l.words} set={(words) => putLine(l.id, { words })} placeholder={i ? 'Labour, materials or a discount' : 'Supply and fit six spike lights'} /></div>
            <Text label="Quantity" inputMode="decimal" value={l.qty} set={(qty) => /^\d*\.?\d*$/.test(qty) && putLine(l.id, { qty })} />
            <Pounds label="Price of each" below value={l.pence} set={(pence) => putLine(l.id, { pence })} />
            <div className="cp-field cp-entry-sum"><span className="cp-label">Comes to</span><b className="cp-b cp-num">{pounds(lineSum(real[i]))}</b></div>
          </Entry>
        ))}
      </ul>
      <div className="cp-row wrap">
        <Btn small onClick={() => setLines([...lines, blank()])}><Plus size={16} />Add line</Btn>
        <span className="cp-hint">Before VAT. For a discount, press ± to make the price less than nothing.</span>
      </div>
      <Choose label="VAT" value={vat} set={(v) => put(v === 'reverse' ? { vat_rate: null, reverse_rate: rates?.reverse ?? 20 } : { vat_rate: v === 'none' ? null : Number(v), reverse_rate: null })} options={VATS.some(([v]) => v === vat) ? VATS : [...VATS, [vat, `Add VAT at ${vat}%`]]} />
      <dl className="cp-dl cp-sums cp-sum">
        {sum.vat > 0 && <><dt>Before VAT</dt><dd>{pounds(sum.net)}</dd><dt>VAT at {percent(x.vat_rate)}</dt><dd>{pounds(sum.vat)}</dd></>}
        <dt className="cp-h">Total</dt><dd className="cp-h">{pounds(sum.total)}</dd>
      </dl>
      <h3 className="cp-part">Dates and terms</h3>
      <div className="cp-two half">
        <Text label="Quote date" type="date" value={x.made_on} set={(v) => v && put({ made_on: v, ...(x.until_on ? { until_on: addDays(x.until_on, daysBetween(x.made_on, v)) } : {}) })} />
        <Text label="Valid until" optional type="date" value={x.until_on ?? ''} set={(v) => put({ until_on: v || null })} bad={!!x.until_on && x.until_on < x.made_on && 'This is before the quote date.'} />
      </div>
      <Area label="Terms" optional value={x.terms} set={(terms) => put({ terms: terms.slice(0, 4000) })} placeholder="Deposit, payment and guarantee" hint="Kept for the next quote." />
    </Sheet>
  )
}

/** One that is there: what it comes to and how it stands, with the PDF made and ready to send. */
export function QuotePaper({ id }: { id: ID }) {
  const q = useRow('quotes', id)
  // deleted on another device while it was open here
  return q ? <Paper q={q} /> : <Sheet mid title="Quote"><p className="cp-2">This quote has been deleted.</p></Sheet>
}
function Paper({ q }: { q: Quote }) {
  const on = useDay()
  const pay = usePaying()
  const { company } = useChoices()
  const c = useRow('clients', q.client_id)
  const job = useRow('jobs', q.job_id)
  const me = useMe()
  // somebody else's is theirs to change
  const mine = me.boss || q.by_id === me.id
  const sum = quoteSum(q)
  const [made, setMade] = useState<{ blob: Blob; name: string; of: string }>()
  const of = JSON.stringify([q, pay, company, c])
  useEffect(() => {
    let gone = false
    void import('../data/quote')
      .then((m) => m.quotePdf(q, c, pay))
      .then((is) => !gone && setMade({ ...is, of }), oops)
    return () => void (gone = true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `of` is all of it, in one
  }, [of])
  const ready = made?.of === of ? made : undefined
  const to = goesTo('quote', peopleOf(undefined, c))
  const { subject, words } = wordsFor('quote', { company, me: '', to, client: c, quote: { number: q.number, job_no: q.job_no, title: quoteTitle(q), until_on: q.until_on, total: sum.total, vat: sum.vat } })
  const share = canShare()
  const put = (row: Partial<Quote>, name: string) => say(name, { name: 'Undo', act: change('quotes', q.id, row) })
  /** Once it has gone it is waiting for an answer, which nobody has to say for themselves. */
  const sent = () => {
    if (q.state === 'draft' && mine) put({ state: 'sent', sent_on: today() }, 'Quote marked as sent')
  }
  const accept = () => {
    try {
      const { job: id, made: new_, back } = acceptQuote(q.id)
      const { number } = useCp.getState().all.jobs[id]
      close()
      go('job', { id })
      say(new_ ? `Quote accepted. It is now job ${number}` : `Quote accepted, and is now the price of ${number}`, {
        name: 'Undo',
        act: () => {
          try {
            back()
            go('documents')
          } catch (e) {
            oops(e)
          }
        },
      })
    } catch (e) {
      oops(e)
    }
  }
  const drop = () => sure({
    title: `Delete quote ${q.number}?`, children: job ? `Job ${job.number} is kept.` : 'Its number is not used again.', yes: 'Delete quote', as: 'stop',
    act: () => (del('quotes', q.id), close(), say('Quote deleted', { name: 'Undo', act: () => add('quotes', q) })),
  })
  const is = quoteSaid(q, on)
  const site = quotePlace(q, c)
  const waits = q.state === 'draft' || q.state === 'sent'
  return (
    <Sheet
      title={`Quote ${q.number}`}
      more={<Pill look={is.look}>{is.name}</Pill>}
      loses={false}
      foot={
        <>
          {canRead() && <Btn big disabled={!ready} onClick={() => readPdf(ready!.blob, ready!.name)}><Eye size={16} />View</Btn>}
          <Btn as="lead" big disabled={!ready} onClick={() => void handOver(ready!.blob, ready!.name, subject, words).then((went) => went && sent())}>{share ? <Send size={16} /> : <Download size={16} />}{share ? 'Send' : 'Download PDF'}</Btn>
        </>
      }
    >
      <div>
        <div className="cp-h">{quoteTitle(q)}</div>
        <div className="cp-2 cp-sm">{[c?.name ?? 'No client', inOneLine(site)].filter(Boolean).join(' · ')}</div>
        {q.job_no && <div className="cp-row tight wrap" style={{ marginTop: 7 }}><span className="cp-2 cp-sm">Job number</span><JobNo no={q.job_no} /></div>}
      </div>
      {q.state === 'accepted' && (
        <Note as="good" more={job && <Btn small onClick={() => go('job', { id: job.id })}>Open job</Btn>}>Accepted{q.decided_on && ` on ${full(q.decided_on)}`}{job ? `. It is job ${job.number}.` : ', and its job has been deleted.'}</Note>
      )}
      {waits && mine && (
        <div className="cp-btns">
          <Btn as="soft" onClick={accept}><CheckCheck size={16} />{job ? 'Accepted' : 'Accepted: create job'}</Btn>
          <Btn onClick={() => put({ state: 'declined', decided_on: today() }, 'Quote marked as declined')}><X size={16} />Declined</Btn>
          {q.state === 'draft' && <Btn onClick={sent}><Check size={16} />Mark as sent</Btn>}
        </div>
      )}
      <dl className="cp-dl cp-sums cp-sum">
        {q.lines.map((l) => <div key={l.id} style={{ display: 'contents' }}><dt className="cp-cut2">{Number(l.qty) !== 1 && `${Number(l.qty)} × `}{l.words.split('\n')[0] || (l.pence < 0 ? 'Discount' : 'Work')}</dt><dd>{penceSaid(lineSum(l))}</dd></div>)}
        {sum.vat > 0 && <><dt>VAT at {percent(q.vat_rate)}</dt><dd>{penceSaid(sum.vat)}</dd></>}
        <dt className="cp-h">Total</dt><dd className="cp-h">{penceSaid(sum.total)}</dd>
      </dl>
      {!mine ? <p className="cp-2 cp-sm">Dated {full(q.made_on)}{q.until_on && `, valid until ${full(q.until_on)}`}</p> : <div className="cp-two half">
        <Field label="Quote date">{(id) => <LiveDay id={id} must value={q.made_on} save={(d: Day | null) => d && put({ made_on: d }, 'Quote updated')} />}</Field>
        <Field label="Valid until" hint={q.state === 'sent' && q.until_on ? (q.until_on < on ? <span className="cp-late">This has passed</span> : `${daysBetween(on, q.until_on)} days left`) : undefined}>{(id) => <LiveDay id={id} value={q.until_on} save={(d: Day | null) => put({ until_on: d }, 'Quote updated')} />}</Field>
      </div>}
      {!sum.total && <Note>Nothing has been priced on this quote yet.</Note>}
      {me.boss && (!company.name.trim() || !company.address.trim()) && <Note more={<Btn small onClick={() => go('settings', { tab: 'company' })}>Add</Btn>}>A quote should show your company’s name and address.</Note>}
      {!mine ? null : !c ? <Note more={<Btn small onClick={() => (close(), open(<QuoteForm was={q} />))}>Add</Btn>}>No client has been chosen, so the quote does not say who it is for.</Note> : me.boss && !c.address.trim() && !site.own && <Note more={<Btn small onClick={() => open(<ClientForm was={c} />)}>Add</Btn>}>No address has been recorded for {c.name}.</Note>}
      {!share && (
        <div className="cp-field">
          <span className="cp-label">Send it to {to?.name || 'the customer'}</span>
          <div className="cp-btns"><SendBy small mail to={to} subject={subject} words={words} sent={sent} /></div>
          <span className="cp-hint">Attach the PDF to the email once it has been downloaded.</span>
        </div>
      )}
      <div className="cp-btns">
        {mine && <Btn onClick={() => (close(), open(<QuoteForm was={q} />))}><Pencil size={16} />Edit</Btn>}
        <Btn onClick={() => (close(), open(<QuoteForm like={q} />))}><Copy size={16} />Duplicate</Btn>
        {mine && !waits && <Btn onClick={() => put({ state: 'sent', decided_on: null }, 'Quote is waiting for an answer again')}><RotateCcw size={16} />{q.state === 'accepted' ? 'Not accepted' : 'Not declined'}</Btn>}
        {mine && <Btn as="bad" onClick={drop}><Trash2 size={16} />Delete quote</Btn>}
      </div>
    </Sheet>
  )
}
