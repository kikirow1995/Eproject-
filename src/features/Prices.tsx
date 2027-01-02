// Materials and prices: what the drawing takes, what each thing costs and how long it takes to fit,
// and from those the quote for the customer and the invoices after it.

import { CalendarClock, Check, ChevronRight, Copy, DraftingCompass, Eye, FileText, HandHelping, Landmark, Plus, ReceiptText, Send, Trash2, TriangleAlert, X } from 'lucide-react'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { billExtras, logToBill } from '../model/extras'
import { addPaper, addPart, billHours, billOf, invoiceStep, paperId, paperIn, paperRows, papersOf, partsOf, quoteStep, setInvoiceStep, setPaid, setQuoteStep, usedTwice, type Bill, type InvoiceStep, type PaperKind, type QuoteStep } from '../model/papers'
import { fmtDate, localToday } from '../model/progress'
import { addDays, byOthers, chargeAgreed, differs, goesOn, hold, howToPay, isOut, money, paidTo, priceNow, priceUp, quoteRows, saysHow, tradeOf, type Sums } from '../model/quote'
import { hasPlaces, unquoted } from '../model/quotefor'
import { useProject, useStore, useUi } from '../model/store'
import type { ID, Project, Quote, Trade } from '../model/types'
import { twice } from '../ui/lazy'
import { Empty, Field, Fold, Modal, Num, Seg, Select, Text } from '../ui/kit'
import { BookedFor } from './Booking'
import { DateBox, edit, Figures } from './Figures'
import { run } from './jobs'
import { Materials } from './Materials'
import { anotherMonth, deletePaper, lookAtPaper, makeInvoiceOf, newNumber, sameAgain, sendPaper, setTrade, took, tradeNext, type PaperAt } from './papers'
import { NewPaper } from './Papers'
import { PayBoxes } from './PayBoxes'
import { quoteThem, showIt } from './showing'
import './work.css'

const InAccount = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/PaperIn'))) : undefined

const act = () => useStore.getState()
type Page = 'materials' | PaperKind
const PART = { deposit: 'Deposit', part: 'Part payment' } as const

/** Show another of the ones on this job. */
const show = (kind: PaperKind, id: ID) => act().setUi({ pricePage: kind, paperId: id })
const spot = (p: Project, q: Quote, kind: PaperKind): PaperAt => ({ job: p.id, paper: paperId(q), kind })

export function PricesView() {
  const p = useProject()
  const settings = useStore((s) => s.settings)
  const t = useMemo(() => tradeOf(settings), [settings])
  const ui = useUi()
  const papers = papersOf(p)
  const q = paperIn(p, ui.paperId)
  const [adding, setAdding] = useState<PaperKind>()
  // with nothing drawn there is nothing to count, and the quote is what somebody has come for
  const drawn = !p.only && p.circuits.length + p.points.length > 0
  // here for a quote or an invoice alone, there is no job to get things in for
  const gets = p.only !== 'paper' || !!p.extras?.length
  const asked: Page = ui.pricePage ?? (drawn ? 'materials' : 'quote')
  const page: Page = !gets && asked === 'materials' ? 'quote' : asked
  // counted again only when the drawing or what is covered has changed, not for every figure typed
  const covers = q?.covers
  const proposes = q?.proposes
  const plain = !!q?.plain
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => (p.only === 'paper' ? [] : quoteRows(p, {})), [p.only, p.cables, p.points, p.circuits, p.boards, p.buildings, p.switching, p.slackPct])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mine = useMemo(() => (plain ? [] : proposes ? quoteRows(p, { proposes }) : covers ? quoteRows(p, { covers }) : all), [all, covers, plain, proposes, proposes && p.wishes])
  const sum = useMemo(() => (q ? priceUp(p, q, t.prices, mine) : undefined), [p, q, t.prices, mine])
  // what it would come to now, where it goes by something else: how things were when it was sent, or somebody else's prices
  const now = useMemo(() => (q && (isOut(q) || byOthers(p, q)) ? priceNow(p, q, t.prices, mine) : undefined), [p, q, t.prices, mine])
  const bill = useMemo(() => (q?.invoice && sum ? billOf(p, q, sum, t.prices) : undefined), [p, q, sum, t.prices])
  const shown: PaperKind = q?.direct ? 'invoice' : page === 'invoice' ? 'invoice' : 'quote'
  const names = papers.flatMap((x) => [
    ...(x.direct ? [] : [{ value: `q:${paperId(x)}`, label: `Quote ${x.number}${x.title ? ` — ${x.title}` : ''}` }]),
    ...(x.invoice ? [{ value: `i:${paperId(x)}`, label: `Invoice ${x.invoice.number}${x.part ? ` — ${PART[x.part].toLowerCase()}` : x.title ? ` — ${x.title}` : ''}` }] : []),
  ])
  const tabs: { value: Page; label: string }[] = [
    ...(gets ? [{ value: 'materials' as const, label: 'Materials' }] : []),
    ...(q?.direct && page !== 'materials' ? [] : [{ value: 'quote' as const, label: 'Quote' }]),
    { value: 'invoice', label: 'Invoice' },
  ]

  return (
    <>
      {(tabs.length > 1 || page !== 'materials') && (
        <div className="row" style={{ gap: 8 }}>
          {tabs.length > 1 && <Seg<Page> value={page === 'materials' ? 'materials' : shown} onChange={(v) => act().setUi({ pricePage: v })} options={tabs} />}
          <span className="grow" />
          {page !== 'materials' && papers.length > 0 && (
            <button className="btn sm ghost" onClick={() => setAdding(shown)} title={`Another quote or invoice for ${p.name}`} aria-label={`Another quote or invoice for ${p.name}`}>
              <Plus size={16} /> <span className="price-another">Another</span>
            </button>
          )}
        </div>
      )}
      {page === 'materials' && <Materials rows={all} t={t} />}
      {page !== 'materials' && names.length > 1 && <Select label="Showing" value={`${shown === 'invoice' && q?.invoice ? 'i' : 'q'}:${q ? paperId(q) : ''}`} options={names} onChange={(id) => show(id[0] === 'i' ? 'invoice' : 'quote', id.slice(2))} />}
      {page !== 'materials' &&
        (q && sum ? (
          shown === 'quote' ? (
            <QuotePage key={paperId(q)} q={q} sum={sum} now={now} t={t} />
          ) : bill ? (
            <InvoicePage key={paperId(q)} q={q} sum={sum} bill={bill} now={now} t={t} />
          ) : (
            <ToInvoice q={q} sum={sum} t={t} />
          )
        ) : (
          <Start kind={page} />
        ))}
      {adding && <NewPaper kind={adding} job={p.id} onClose={() => setAdding(undefined)} />}
    </>
  )
}

/** Nothing has been made for this job yet. */
function Start({ kind }: { kind: PaperKind }) {
  const p = useProject()
  const shown = unquoted(p).length
  const start = (what: PaperKind) => {
    let id: ID | undefined
    const t = tradeNext()
    act().mutate((d) => void (id = paperId(addPaper(d, what, t))))
    if (!id) return
    took(what, t)
    show(what, id)
  }
  return kind === 'invoice' ? (
    <Empty icon={<ReceiptText size={30} />} title="No invoice yet" text="Make one now, with or without a quote before it.">
      <div className="row wrap gap8" style={{ justifyContent: 'center' }}>
        <button className="btn primary" onClick={() => start('invoice')}>
          <Plus size={16} /> Start an invoice
        </button>
        <button className="btn" onClick={() => start('quote')}>
          Quote first
        </button>
      </div>
    </Empty>
  ) : (
    <Empty
      icon={<FileText size={30} />}
      title="No quote yet"
      text={`${p.circuits.length > 0 ? 'It is made from the drawing: everything counted, at your prices, with the time to fit it.' : 'Type in what the work is and what it costs.'}${hasPlaces(p) ? ' Or propose the work in 3D first, and that is what is priced.' : ''} You choose how much of that the client sees.`}
    >
      <div className="row wrap gap8" style={{ justifyContent: 'center' }}>
        {shown > 0 && (
          <button className="btn primary" onClick={quoteThem}>
            <HandHelping size={16} /> Quote for what is proposed
          </button>
        )}
        <button className={`btn ${shown ? '' : 'primary'}`} onClick={() => start('quote')}>
          <Plus size={16} /> Start a quote
        </button>
        {!shown && hasPlaces(p) && (
          <button className="btn" onClick={() => showIt()} data-tour="show-work">
            <HandHelping size={16} /> Propose the work in 3D
          </button>
        )}
        <button className="btn" onClick={() => start('invoice')}>
          Straight to an invoice
        </button>
      </div>
    </Empty>
  )
}

function PdfButton({ at }: { at: PaperAt }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      className="btn"
      disabled={busy}
      onClick={() => {
        setBusy(true)
        void lookAtPaper(at).finally(() => setBusy(false))
      }}
    >
      <Eye size={16} /> {busy ? 'Opening…' : 'See the PDF'}
    </button>
  )
}

/** What they have been told, where the figures have been changed since. */
function Moved({ now, told, children, keep, onKeep, onFine }: { now: number; told: number; children: ReactNode; keep: string; onKeep: () => void; onFine: () => void }) {
  return (
    <div className="note-line warn">
      <TriangleAlert size={16} />
      <span>{children}</span>
      <button className="btn sm" onClick={onKeep}>
        {keep} {money(told)}
      </button>
      <button className="btn sm" onClick={onFine}>
        {money(now)} is right
      </button>
    </div>
  )
}

/** It stays at what it was sent at, or goes by the prices of whoever made it: what it would come to otherwise, and a way to have it so. */
function Behind({ q, sum, now, t, kind }: { q: Quote; sum: Sums; now?: Sums; t: Trade; kind: PaperKind }) {
  const p = useProject()
  if (!now || !differs(now.total, sum.total)) return null
  const theirs = byOthers(p, q)
  // without a price of one's own there is nothing to put in the place of theirs
  if (theirs && !now.rows.some((r) => r.cost !== undefined)) return null
  return (
    <div className="note-line soft">
      <span>{theirs ? `This goes by the prices of whoever made it. At yours it would come to ${money(now.total)}.` : `It stays at what you ${kind === 'invoice' && q.invoice?.total === undefined ? 'quoted' : 'sent'}. With the drawing and your prices as they are now it would come to ${money(now.total)}.`}</span>
      <button
        className="btn sm"
        onClick={() => {
          edit((d, job) => {
            hold(job, d, now, t, true)
            if (d.sent) d.sent.total = now.total
            if (d.invoice?.total !== undefined) d.invoice.total = billOf(job, d, now, t.prices).total
          })
          act().toastUndo(`Changed to ${money(now.total)}`)
        }}
      >
        Change it to {money(now.total)}
      </button>
    </div>
  )
}

/** Things that are in it with nothing put against them. One line, however many of them there are. */
function Unpriced({ sum, q }: { sum: Sums; q: Quote }) {
  const p = useProject()
  const n = sum.unpriced
  if (n) {
    const them = n === 1 ? 'it' : 'them'
    return (
      <div className="note-line soft">
        <span>{sum.cost ? `${n === 1 ? 'One thing' : `${n} things`} from the drawing ${n === 1 ? 'has' : 'have'} no price yet, so only the time to fit ${them} is in this.` : 'None of the materials has a price yet, so this is the labour alone.'}</span>
        {!p.only && (
          <button className="btn sm" onClick={() => act().setUi({ pricePage: 'materials' })}>
            Put prices in
          </button>
        )}
      </div>
    )
  }
  const typed = q.direct ? q.lines.filter((l) => l.text.trim() && !l.price).length : 0
  if (!typed) return null
  return (
    <div className="note-line soft">
      <span>
        {typed === 1 ? 'One line has' : `${typed} lines have`} no price. The client sees “Included” beside {typed === 1 ? 'it' : 'them'}.
      </span>
    </div>
  )
}

/** Another has the same number: two devices that had no signal can each give out the same one. */
function Twice({ at, no }: { at: PaperAt; no: string }) {
  const index = useStore((s) => s.index)
  const same = useMemo(() => usedTwice(paperRows(index)).has(`${at.job}:${at.paper}:${at.kind}`), [index, at.job, at.paper, at.kind])
  if (!same) return null
  return (
    <div className="note-line soft">
      <span>
        Another {at.kind} is number {no} too.
      </span>
      <button className="btn sm" onClick={() => run(newNumber(at, no))}>
        Give this one a new number
      </button>
    </div>
  )
}

/** The deposits and part payments asked for on a quote, each to be gone to. */
function Parts({ q, t }: { q: Quote; t: Trade }) {
  const p = useProject()
  const parts = partsOf(p, q)
  if (!parts.length) return null
  return (
    <div className="part-list">
      {parts.map((x) => {
        const { total } = priceUp(p, x, t.prices)
        const step = invoiceStep(x, total)
        return (
          <button key={paperId(x)} className="part-row" onClick={() => show('invoice', paperId(x))}>
            <span className="grow ellipsis">
              {x.part ? PART[x.part] : 'Invoice'} <span className="muted">· {x.invoice!.number}</span>
            </span>
            <b>{money(total)}</b>
            <span className={`chip ${step === 'paid' ? 'ok' : step === 'sent' ? 'warn' : ''}`}>{step === 'paid' ? 'Paid' : step === 'sent' ? 'To be paid' : 'Not sent'}</span>
            <ChevronRight size={16} color="var(--muted)" />
          </button>
        )
      })}
    </div>
  )
}

/** Ask for some of it now, on an invoice of its own: before the work starts, or as it goes. */
function AskPart({ q, sum, t, onClose }: { q: Quote; sum: Sums; t: Trade; onClose: () => void }) {
  const p = useProject()
  const left = billOf(p, q, sum, t.prices)
  const [part, setPart] = useState<NonNullable<Quote['part']>>(left.less.length || p.status === 'on' || p.status === 'finished' ? 'part' : 'deposit')
  const cut = (share: number) => Math.round(sum.net * share) / 100
  const [share, setShare] = useState<number | undefined>(30)
  const [net, setNet] = useState<number | undefined>(cut(30))
  const [own, setOwn] = useState<string>()
  const words = own ?? `${PART[part]}${share ? `, ${share}%` : ''} ${part === 'deposit' ? 'on' : 'for'} quote ${q.number}`
  const vat = q.vat === undefined || q.reverse ? 0 : Math.round((net ?? 0) * q.vat) / 100
  const make = () => {
    const next = tradeNext()
    let id: ID | undefined
    edit((d, job) => void (id = paperId(addPart(job, d, part, net ?? 0, words, next))))
    onClose()
    if (!id) return
    took('invoice', next)
    show('invoice', id)
    act().toastUndo(`${PART[part]} put on an invoice of its own`)
  }
  return (
    <Modal
      title="Ask for some of it now"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!net} onClick={make}>
            Make the invoice
          </button>
        </>
      }
    >
      <div className="col gap12">
        <Seg
          value={part}
          onChange={setPart}
          options={[
            { value: 'deposit', label: 'A deposit' },
            { value: 'part', label: 'A part of it' },
          ]}
        />
        <div className="grid c2 day-two">
          <Num
            label="How much of the quote"
            unit="%"
            value={share}
            min={0}
            onChange={(v) => {
              setShare(v)
              if (v !== undefined) setNet(cut(v))
            }}
          />
          <Num
            label={q.vat === undefined ? 'Or how much' : 'Or how much, before VAT'}
            unit="£"
            value={net}
            min={0}
            onChange={(v) => {
              setNet(v)
              setShare(undefined)
            }}
          />
        </div>
        <Text label="What it says on the invoice" value={words} onChange={setOwn} />
        <p className="small" style={{ margin: 0 }}>
          They pay <b>{money((net ?? 0) + vat)}</b>
          {vat > 0 ? `, with ${money(vat)} VAT in it` : ''}. That leaves {money(Math.max(0, left.net - (net ?? 0)))}
          {q.vat === undefined ? '' : ' before VAT'} for the last invoice, which takes this off by itself.
        </p>
      </div>
    </Modal>
  )
}

/** Now that they have said yes: a day for it, and what to do with a job that is only a quote so far. */
function SaidYes() {
  const p = useProject()
  const started = !!p.status && p.status !== 'quoted' && p.status !== 'booked'
  if (started && p.only !== 'paper') return null
  return (
    <div className="row wrap gap8">
      {!started && <BookedFor m={p} />}
      {p.only === 'paper' && (
        <>
          <button
            className="btn"
            onClick={() => {
              act().mutate((d) => void delete d.only)
              act().jump({ tab: 'model' })
            }}
          >
            <DraftingCompass size={16} /> Draw it
          </button>
          <button className="btn" onClick={() => act().jump({ tab: 'certs', certId: undefined })}>
            <FileText size={16} /> Start the certificate
          </button>
        </>
      )}
    </div>
  )
}

function QuotePage({ q, sum, now, t }: { q: Quote; sum: Sums; now?: Sums; t: Trade }) {
  const p = useProject()
  const [asking, setAsking] = useState(false)
  const step = quoteStep(q)
  const at = spot(p, q, 'quote')
  const until = addDays(goesOn(q, 'quote', localToday()).date, q.validDays)
  const old = step === 'sent' && until < localToday()
  const some = partsOf(p, q).length > 0
  const said: Record<QuoteStep, string> = { draft: 'Marked as not sent', sent: 'Marked as sent', accepted: 'Marked as accepted', declined: 'Marked: they said no' }
  const invoice = (first: boolean) =>
    q.invoice ? (
      <button className={`btn ${first ? 'primary' : ''}`} onClick={() => show('invoice', paperId(q))}>
        <ReceiptText size={16} /> See its invoice
      </button>
    ) : (
      <button className={`btn ${first ? 'primary' : ''}`} onClick={() => run(makeInvoiceOf(at))}>
        <ReceiptText size={16} /> {some ? 'Invoice what is left' : 'Make the invoice'}
      </button>
    )
  return (
    <>
      <div className="card col gap12">
        <div className="row wrap gap12">
          <div className="grow">
            <div className="tiny muted">
              {q.number} · {p.ref && `Job ${p.ref} · `}{q.accepted ? `accepted ${fmtDate(q.accepted)}` : q.declined ? `they said no on ${fmtDate(q.declined)}` : q.sent ? `sent ${fmtDate(q.sent.at)}${q.asked ? `, asked again ${fmtDate(q.asked)}` : ''}` : 'not sent yet'}
            </div>
            <div className="price-big">{money(sum.total)}</div>
            <div className="tiny muted">{q.vat === undefined ? 'No VAT' : q.reverse ? `plus ${money(sum.vat)} VAT for them to account for` : `${money(sum.net)} + ${money(sum.vat)} VAT`}</div>
          </div>
          <div className="paper-do">
            <PdfButton at={at} />
            {step === 'draft' && (
              <button className="btn primary" onClick={() => sendPaper(at)}>
                <Send size={16} /> Send the quote
              </button>
            )}
            {step === 'sent' && (
              <button className={`btn ${old ? 'primary' : ''}`} onClick={() => sendPaper({ ...at, again: true })}>
                <Send size={16} /> Ask them
              </button>
            )}
            {step === 'accepted' && invoice(true)}
          </div>
        </div>
        <Unpriced sum={sum} q={q} />
        <Twice at={at} no={q.number} />
        {old && (
          <div className="note-line soft">
            <span>It stood until {fmtDate(until)}.</span>
            <button className="btn sm" onClick={() => run(anotherMonth(at, q.number))}>
              <CalendarClock size={15} /> Give it another 30 days
            </button>
          </div>
        )}
        {q.sent && differs(q.sent.total, sum.total) && (
          <Moved now={sum.total} told={q.sent.total} keep="Keep it at" onKeep={() => edit((d) => chargeAgreed(d, sum))} onFine={() => edit((d) => void (d.sent && (d.sent.total = sum.total)))}>
            This was {money(q.sent.total)} when you sent it, and now comes to {money(sum.total)}.
          </Moved>
        )}
        <Behind q={q} sum={sum} now={now} t={t} kind="quote" />
        <div className="step-line">
          <span className="small muted">Where it has got to</span>
          <Seg<QuoteStep>
            value={step}
            onChange={(v) => {
              if (v === step) return
              edit((d, job) => setQuoteStep(job, d, v, sum, t))
              act().toastUndo(said[v])
            }}
            options={[
              { value: 'draft', label: 'Not sent' },
              { value: 'sent', label: 'Sent' },
              { value: 'accepted', label: 'Accepted' },
              { value: 'declined', label: 'Said no' },
            ]}
          />
        </div>
        {InAccount && (
          <Suspense>
            <InAccount at={at} />
          </Suspense>
        )}
        {step === 'accepted' && <SaidYes />}
        <Parts q={q} t={t} />
        <div className="row wrap gap8">
          {step !== 'accepted' && invoice(false)}
          {!q.invoice && (step === 'sent' || step === 'accepted') && (
            <button className="btn" onClick={() => setAsking(true)}>
              <Plus size={16} /> {some ? 'Ask for another part' : 'Ask for a deposit'}
            </button>
          )}
          {step !== 'draft' && (
            <button className="btn ghost" onClick={() => sendPaper(at)}>
              <Send size={16} /> Send it again
            </button>
          )}
          <button className="btn ghost" onClick={() => run(sameAgain(at))}>
            <Copy size={16} /> Copy
          </button>
          <button className="btn ghost" onClick={() => run(deletePaper(at))}>
            <Trash2 size={16} /> Delete{q.invoice ? ', with its invoice' : ''}
          </button>
        </div>
      </div>
      <Figures q={q} sum={sum} t={t} kind="quote" />
      {asking && <AskPart q={q} sum={sum} t={t} onClose={() => setAsking(false)} />}
    </>
  )
}

/** A quote with no invoice made from it yet. */
function ToInvoice({ q, sum, t }: { q: Quote; sum: Sums; t: Trade }) {
  const p = useProject()
  const [asking, setAsking] = useState(false)
  const bill = billOf(p, q, sum, t.prices)
  const some = bill.less.length > 0
  return (
    <>
      <Empty
        icon={<ReceiptText size={30} />}
        title={`${money(bill.total)} ${some ? 'left ' : ''}to invoice`}
        text={some ? `Of ${money(sum.total)}, ${money(sum.total - bill.total)} has been asked for already.` : q.accepted ? `They accepted your quote on ${fmtDate(q.accepted)}.` : 'The invoice uses the same figures as the quote. Check those first.'}
      >
        <div className="row wrap gap8" style={{ justifyContent: 'center' }}>
          <button className="btn primary" onClick={() => run(makeInvoiceOf(spot(p, q, 'quote')))}>
            <Plus size={16} /> {some ? 'Invoice what is left' : 'Make the invoice'}
          </button>
          <button className="btn" onClick={() => setAsking(true)}>
            {some ? 'Ask for another part' : 'Ask for a deposit'}
          </button>
          <button className="btn ghost" onClick={() => show('quote', paperId(q))}>
            Look at the quote
          </button>
        </div>
      </Empty>
      <Parts q={q} t={t} />
      {asking && <AskPart q={q} sum={sum} t={t} onClose={() => setAsking(false)} />}
    </>
  )
}

/** What has been written down on the job and is on no invoice yet: the hours in the daily log, and what was used. */
function FromLog({ q, t }: { q: Quote; t: Trade }) {
  const p = useProject()
  if (!q.direct || q.part || q.invoice?.sent || byOthers(p, q)) return null
  const { hours, used } = logToBill(p)
  const one = hours === 1
  return (
    <>
      {hours > 0 && (
        <div className="note-line soft">
          <span>
            The daily log has {hours} hour{one ? ' that is' : 's that are'} on no invoice.
          </span>
          <button
            className="btn sm"
            onClick={() => {
              edit((d, job) => billHours(job, d))
              act().toastUndo(`${hours} hour${one ? '' : 's'} put on it`)
            }}
          >
            Use {one ? 'it' : 'them'}
          </button>
          <button
            className="icon-btn sm"
            aria-label="Leave the hours off"
            title="Leave them off"
            onClick={() => {
              edit((d, job) => billHours(job, d, false))
              act().toastUndo('Left off')
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {used.length > 0 && (
        <div className="note-line soft">
          <span>
            Used on the build: {used.slice(0, 3).map((x) => x.text).join(', ')}
            {used.length > 3 ? ` and ${used.length - 3} more` : ''}.
          </span>
          <button
            className="btn sm"
            onClick={() => {
              edit((d, job) => billExtras(job, d, t))
              act().toastUndo(used.length === 1 ? 'Put on as a line of its own' : 'Put on, each as a line of its own')
            }}
          >
            Add {used.length === 1 ? 'it' : 'them'}
          </button>
        </div>
      )}
    </>
  )
}

function InvoicePage({ q, sum, bill, now, t }: { q: Quote; sum: Sums; bill: Bill; now?: Sums; t: Trade }) {
  const p = useProject()
  const inv = q.invoice!
  const at = spot(p, q, 'invoice')
  const step = invoiceStep(q, bill.total)
  const left = Math.max(0, Math.round((bill.total - (inv.paid ?? 0)) * 100) / 100)
  const { date } = goesOn(q, 'invoice', localToday()).invoice!
  const due = addDays(date, inv.dueDays)
  const paid = step === 'paid'
  const late = step === 'sent' && due < localToday()
  const set = (fn: (x: NonNullable<Quote['invoice']>) => void, key?: string) => edit((d) => void (d.invoice && fn(d.invoice)), key)
  // what they have been told: on the invoice once it has gone, and on the quote until then, less what was asked for on the way
  const less = Math.round((sum.total - bill.total) * 100) / 100
  const told = inv.total ?? (q.sent && Math.round((q.sent.total - less) * 100) / 100)
  const pay = paidTo(p, q, t)
  // one's own are on every real invoice as well: on an example they are only shown, so that nothing that is tried there is on one of those
  const shown = !!p.example && !byOthers(p, q)
  const [paying, setPaying] = useState(false)
  const from = q.of ? papersOf(p).find((x) => paperId(x) === q.of) : undefined
  const said: Record<InvoiceStep, string> = { draft: 'Marked as not sent', sent: 'Marked as sent', paid: 'Marked as paid' }
  const boxes = (
    <PayBoxes
      value={pay}
      onChange={(fn) =>
        byOthers(p, q)
          ? edit((d) => {
              const to = { bank: d.held?.bank, payTo: d.held?.payTo ?? '' }
              fn(to)
              d.held = { rows: [], ...d.held, ...to }
            }, 'payto')
          : setTrade(fn)
      }
    />
  )
  return (
    <>
      <div className="card col gap12">
        <div className="row wrap gap12">
          <div className="grow">
            <div className="tiny muted">
              {inv.number} · {p.ref && p.ref !== inv.number && `Job ${p.ref} · `}{paid ? 'paid' : step === 'draft' ? 'not sent yet' : late ? `overdue since ${fmtDate(due)}` : `to be paid by ${fmtDate(due)}`}
              {inv.asked && !paid ? `, reminded ${fmtDate(inv.asked)}` : ''}
            </div>
            <div className="price-big" style={{ color: paid ? 'var(--ok)' : late ? 'var(--bad)' : undefined }}>
              {money(paid ? bill.total : left)}
            </div>
            <div className="tiny muted">{paid ? 'Paid in full' : inv.paid ? `left of ${money(bill.total)}` : less ? `left of the ${money(sum.total)} quoted` : 'to pay'}</div>
          </div>
          <div className="paper-do">
            <PdfButton at={at} />
            {step === 'draft' && (
              <button className="btn primary" onClick={() => sendPaper(at)}>
                <Send size={16} /> Send the invoice
              </button>
            )}
            {step === 'sent' && (
              <button className={`btn ${late ? 'primary' : ''}`} onClick={() => sendPaper({ ...at, again: true })}>
                <Send size={16} /> Remind them
              </button>
            )}
          </div>
        </div>
        {from && (
          <button className="part-row" onClick={() => show('quote', paperId(from))}>
            <span className="grow ellipsis">
              {q.part ? PART[q.part] : 'Part'} of quote {from.number}
            </span>
            <ChevronRight size={16} color="var(--muted)" />
          </button>
        )}
        <FromLog q={q} t={t} />
        <Unpriced sum={sum} q={q} />
        {!paid && !shown && !saysHow(pay) && (
          <div className="note-line soft">
            <span>It does not say how to pay you yet.</span>
            <button className="btn sm" onClick={() => setPaying(true)}>
              <Landmark size={15} /> Put in your bank details
            </button>
          </div>
        )}
        <Twice at={at} no={inv.number} />
        {told !== undefined && differs(told, bill.total) && (
          <Moved
            now={bill.total}
            told={told}
            keep={inv.total === undefined ? 'Charge' : 'Keep it at'}
            onKeep={() =>
              edit((d, job) => {
                chargeAgreed(d, sum, Math.round((told + less) * 100) / 100)
                // with VAT there may be no sum that comes to it to the penny: the nearest is what it is
                if (d.invoice?.total !== undefined) d.invoice.total = billOf(job, d, priceUp(job, d, t.prices), t.prices).total
              })
            }
            onFine={() =>
              edit((d) => {
                if (d.sent) d.sent.total = sum.total
                if (d.invoice?.total !== undefined) d.invoice.total = bill.total
              })
            }
          >
            {inv.total === undefined ? `Your quote was ${money(told + less)}. It now comes to ${money(sum.total)}.` : `This was ${money(told)} when you sent it, and now comes to ${money(bill.total)}.`}
          </Moved>
        )}
        <Behind q={q} sum={sum} now={now} t={t} kind="invoice" />
        <div className="step-line">
          <span className="small muted">Where it has got to</span>
          <Seg<InvoiceStep>
            value={step}
            onChange={(v) => {
              if (v === step) return
              edit((d, job) => setInvoiceStep(job, d, v, bill, t))
              act().toastUndo(said[v])
            }}
            options={[
              { value: 'draft', label: 'Not sent' },
              { value: 'sent', label: 'Sent' },
              { value: 'paid', label: 'Paid' },
            ]}
          />
        </div>
        {InAccount && (
          <Suspense>
            <InAccount at={at} />
          </Suspense>
        )}
        {!q.part && <Parts q={q} t={t} />}
        <div className="row wrap gap8">
          {step !== 'draft' && (
            <button className="btn ghost" onClick={() => sendPaper(at)}>
              <Send size={16} /> Send it again
            </button>
          )}
          {q.direct && !q.part && (
            <button className="btn ghost" onClick={() => run(sameAgain(at))}>
              <Copy size={16} /> Copy
            </button>
          )}
          <button className="btn ghost" onClick={() => run(deletePaper(at))}>
            <Trash2 size={16} /> Delete the invoice
          </button>
        </div>
      </div>
      {q.direct ? (
        <Figures q={q} sum={sum} t={t} kind="invoice" />
      ) : (
        <div className="figures-fold">
          <Fold title="The figures and the words" say="Extra work, hours, VAT and what it says. They are the quote’s own, so changing them here changes both">
            <Figures q={q} sum={sum} t={t} kind="invoice" />
          </Fold>
        </div>
      )}
      <div className="card col gap12">
        <div className="section-title">Paying it</div>
        <div className="grid c2">
          <Text label="Invoice number" value={inv.number} onChange={(v) => set((x) => void (x.number = v), 'ino')} />
          <DateBox value={date} own={!!inv.dated || !!inv.sent} onChange={(v) => set((x) => void Object.assign(x, { date: v, dated: true }), 'idate')} />
          <Num label="To be paid within" unit="days" value={inv.dueDays} min={0} required onChange={(v) => set((x) => void (x.dueDays = v ?? 14), 'idue')} />
          <Num label="Paid so far" unit="£" value={inv.paid} min={0} onChange={(v) => edit((d, job) => setPaid(job, d, v, bill, t), 'ipaid')} />
        </div>
        {inv.dueDays !== t.dueDays && !byOthers(p, q) && !p.example && (
          <div>
            <button className="btn sm" onClick={() => act().changeSettings(`${inv.dueDays} days is now your usual`, (s) => void ((s.trade = tradeOf(s)).dueDays = inv.dueDays))}>
              <Check size={15} /> Give {inv.dueDays} days on every new one
            </button>
          </div>
        )}
      </div>
      <div className="card col gap12">
        <div>
          <div className="section-title">Payment details</div>
          <p className="small muted" style={{ margin: 0 }}>{byOthers(p, q) ? 'As whoever made the invoice has them. Changed here, they change on this one alone.' : shown ? 'Yours are kept in Settings, and printed on every invoice. On an example they are only shown.' : 'Printed on every invoice. You only type them once.'}</p>
        </div>
        {shown ? <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{howToPay(pay, inv.number) || 'None are filled in yet.'}</p> : boxes}
      </div>
      {paying && (
        <Modal
          title="Payment details"
          onClose={() => setPaying(false)}
          footer={
            <button className="btn primary" onClick={() => setPaying(false)}>
              <Check size={16} /> Done
            </button>
          }
        >
          <div className="col gap12">
            <p className="small muted" style={{ margin: 0 }}>Printed on every invoice. You only type them once.</p>
            {boxes}
          </div>
        </Modal>
      )}
    </>
  )
}
