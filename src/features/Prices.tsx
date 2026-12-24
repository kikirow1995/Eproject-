// Materials and prices: what the drawing takes, what each thing costs and how long it takes to fit,
// and from those the quote for the customer and the invoice after it.

import { Check, ChevronDown, Copy, Download, Eye, FileText, Plus, ReceiptText, Send, Trash2, TriangleAlert, Undo2 } from 'lucide-react'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { safeName, saveCsv } from '../model/actions'
import { MAT_GROUPS, orderText, type MatRow } from '../model/materials'
import { circuitRef } from '../model/ops'
import { addPaper, copyPaper, invoiceStep, paperId, paperIn, papersOf, quoteStep, setInvoiceStep, setPaid, setQuoteStep, type InvoiceStep, type PaperKind, type QuoteStep } from '../model/papers'
import { fmtDate, localToday } from '../model/progress'
import { addDays, byOthers, chargeAgreed, differs, hold, isOut, makeInvoice, money, newLine, paidTo, priceNow, priceUp, quoteRows, recount, tradeOf, usualMins, type Sums } from '../model/quote'
import { useProject, useStore, useUi } from '../model/store'
import type { Project, Quote, Trade } from '../model/types'
import { sendFile } from '../platform/send'
import { twice } from '../ui/lazy'
import { useCompany } from '../ui/Company'
import { Empty, Field, Num, NumInput, Seg, Select, Text, Toggle } from '../ui/kit'
import { deletePaper, lookAtPaper, sendPaper, setTrade, type PaperAt } from './papers'
import { NewPaper } from './Papers'
import './work.css'

const InAccount = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/PaperIn'))) : undefined

const act = () => useStore.getState()
type Page = 'materials' | PaperKind

export function PricesView() {
  const p = useProject()
  const settings = useStore((s) => s.settings)
  const t = useMemo(() => tradeOf(settings), [settings])
  const ui = useUi()
  const papers = papersOf(p)
  const q = paperIn(p, ui.paperId)
  const [adding, setAdding] = useState<PaperKind>()
  // here for a quote or an invoice alone, there is nothing drawn to count
  const counts = p.only !== 'paper'
  const asked: Page = ui.pricePage ?? (counts ? 'materials' : 'quote')
  const page: Page = !counts && asked === 'materials' ? 'quote' : asked
  const go = (v: Page) => act().setUi({ pricePage: v })
  const pick = (id: string) => {
    const [kind, one] = [id.slice(0, 1) === 'i' ? ('invoice' as const) : ('quote' as const), id.slice(2)]
    act().setUi({ pricePage: kind, paperId: one })
  }
  // counted again only when the drawing or what is covered has changed, not for every figure typed
  const covers = q?.covers
  const plain = !!q?.plain
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => (counts ? quoteRows(p, {}) : []), [counts, p.cables, p.points, p.circuits, p.boards, p.buildings, p.switching, p.slackPct])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mine = useMemo(() => (plain ? [] : covers ? quoteRows(p, { covers }) : all), [all, covers, plain])
  const sum = useMemo(() => (q ? priceUp(p, q, t.prices, mine) : undefined), [p, q, t.prices, mine])
  // what it would come to now, where it goes by something else: how things were when it was sent, or somebody else's prices
  const now = useMemo(() => (q && (isOut(q) || byOthers(p, q)) ? priceNow(p, q, t.prices, mine) : undefined), [p, q, t.prices, mine])
  const shown: PaperKind = q?.direct ? 'invoice' : page === 'invoice' ? 'invoice' : 'quote'
  const names = papers.flatMap((x) => [...(x.direct ? [] : [{ value: `q:${paperId(x)}`, label: `Quote ${x.number}${x.title ? ` — ${x.title}` : ''}` }]), ...(x.invoice ? [{ value: `i:${paperId(x)}`, label: `Invoice ${x.invoice.number}${x.title ? ` — ${x.title}` : ''}` }] : [])])

  return (
    <>
      <div className="row wrap">
        <Seg<Page>
          value={page === 'materials' ? 'materials' : shown}
          onChange={go}
          options={[...(counts ? [{ value: 'materials' as const, label: 'Materials' }] : []), ...(q?.direct && page !== 'materials' ? [] : [{ value: 'quote' as const, label: 'Quote' }]), { value: 'invoice' as const, label: 'Invoice' }]}
        />
      </div>
      {page === 'materials' && <Materials rows={all} t={t} />}
      {page !== 'materials' && papers.length > 0 && (
        <div className="paper-pick">
          {names.length > 1 && <Select label="Showing" value={`${shown === 'invoice' && q?.invoice ? 'i' : 'q'}:${q ? paperId(q) : ''}`} options={names} onChange={pick} />}
          <button className="btn" onClick={() => setAdding('quote')}>
            <Plus size={16} /> Another
          </button>
        </div>
      )}
      {page !== 'materials' && (q && sum ? shown === 'quote' ? <QuotePage key={paperId(q)} q={q} sum={sum} now={now} t={t} /> : <InvoicePage key={paperId(q)} q={q} sum={sum} now={now} t={t} onQuote={() => go('quote')} /> : <Start t={t} kind={page} />)}
      {adding && <NewPaper kind={adding} job={p.only === 'paper' ? undefined : p.id} onClose={() => setAdding(undefined)} />}
    </>
  )
}

function Materials({ rows, t }: { rows: MatRow[]; t: Trade }) {
  const p = useProject()
  const cost = rows.reduce((a, r) => a + r.qty * (t.prices[r.key]?.cost ?? 0), 0)
  const blank = rows.filter((r) => r.group !== 'connector' && t.prices[r.key]?.cost === undefined).length
  const csv = () => {
    const lines: (string | number)[][] = [['Section', 'Item', 'Quantity', 'Unit', 'Cost each £', 'Cost £']]
    for (const g of MAT_GROUPS) for (const r of rows.filter((x) => x.group === g.id)) {
      const c = t.prices[r.key]?.cost
      lines.push([g.title, r.label, r.qty, g.unit || 'no.', c ?? '', c === undefined ? '' : Math.round(c * r.qty * 100) / 100])
    }
    saveCsv(lines, `${safeName(p.name)}-materials.csv`)
  }
  if (!rows.length) return <Empty icon={<FileText size={30} />} title="Nothing to count yet" text="Put items and circuits on the drawing, and everything it takes is listed here." />
  return (
    <>
      <div className="card row wrap gap12">
        <div className="grow">
          <div className="tiny muted">Cost of materials, before mark-up</div>
          <div className="price-big">{money(cost)}</div>
          {blank > 0 && <div className="tiny muted">{blank === 1 ? 'One line has' : `${blank} lines have`} no price yet</div>}
        </div>
        <button className="btn" onClick={() => void sendFile(new Blob([orderText(p, rows)], { type: 'text/plain' }), `${safeName(p.name)}-order.txt`, `Materials for ${p.name}`)}>
          <Send size={16} /> Send the list
        </button>
        <button className="btn" onClick={csv}>
          <Download size={16} /> Spreadsheet
        </button>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Type what you pay for each. Prices are kept on this device and used again on every job. They are yours alone: they never go in the client’s copy.
      </p>
      {MAT_GROUPS.map((g) => {
        const list = rows.filter((r) => r.group === g.id)
        if (!list.length) return null
        return (
          <div key={g.id} className="col gap8">
            <div className="section-title">{g.title}</div>
            <div className="price-list">
              {list.map((r) => {
                const c = t.prices[r.key]?.cost
                return (
                  <div key={r.key} className="price-row">
                    <span className="price-name">{r.label}</span>
                    <span className="price-qty">
                      {r.qty} {g.unit}
                    </span>
                    <label className="price-in">
                      <span>£</span>
                      <NumInput
                        value={c}
                        min={0}
                        allowEmpty
                        placeholder={g.unit ? `per ${g.unit}` : 'each'}
                        title={`What you pay for ${r.label}`}
                        onChange={(v) =>
                          setTrade((x) => {
                            x.prices[r.key] = { ...x.prices[r.key], cost: v }
                          })
                        }
                      />
                    </label>
                    <span className="price-sum">{c === undefined ? '—' : money(c * r.qty)}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
      <p className="tiny faint">
        Cable lengths are measured along the drawn runs, with {p.slackPct}% added. Treat them as an estimate and allow for waste and drum sizes.
      </p>
    </>
  )
}

function Start({ t, kind }: { t: Trade; kind: PaperKind }) {
  const p = useProject()
  const start = (what: PaperKind) => {
    let id: string | undefined
    act().mutate((d) => void (id = paperId(addPaper(d, what, t))))
    if (!id) return
    setTrade((x) => void (what === 'invoice' ? x.invoiceSeq++ : x.quoteSeq++))
    act().setUi({ pricePage: what, paperId: id })
  }
  const drawn = p.circuits.length > 0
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
    <Empty icon={<FileText size={30} />} title="No quote yet" text={drawn ? 'It is made from the drawing: everything counted, at your prices, with the time to fit it. You choose how much of that the customer sees.' : 'Type in what the work is and what it costs. You choose how much of that the customer sees.'}>
      <button className="btn primary" onClick={() => start('quote')}>
        <Plus size={16} /> Start a quote
      </button>
    </Empty>
  )
}

/** Change the one on the screen. */
const edit = (fn: (q: Quote, job: Project) => void, key?: string) => {
  const id = act().ui.paperId
  act().mutate((d) => {
    const q = paperIn(d, id)
    if (q) fn(q, d)
  }, key && `quote:${id ?? ''}:${key}`)
}
/** The same, for a change to what is counted in it. */
const counted = (fn: (q: Quote) => void) =>
  edit((q) => {
    fn(q)
    recount(act().project!, q, tradeOf(act().settings).prices)
  })
const spot = (p: Project, q: Quote, kind: PaperKind): PaperAt => ({ job: p.id, paper: paperId(q), kind })

/** The same again, under a new number. */
function again(q: Quote, t: Trade) {
  let id: string | undefined
  act().mutate((d) => {
    const c = copyPaper(d, paperId(q), t)
    if (c) id = paperId(c)
  })
  if (!id) return
  setTrade((x) => void (q.direct ? x.invoiceSeq++ : x.quoteSeq++))
  act().setUi({ paperId: id, pricePage: q.direct ? 'invoice' : 'quote' })
  act().toastUndo('Copied. This is the new one')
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
function Moved({ sum, told, children, keep, onKeep, onFine }: { sum: Sums; told: number; children: ReactNode; keep: string; onKeep: () => void; onFine: () => void }) {
  return (
    <div className="note-line warn">
      <TriangleAlert size={16} />
      <span className="grow">{children}</span>
      <button className="btn sm" onClick={onKeep}>
        {keep} {money(told)}
      </button>
      <button className="btn sm" onClick={onFine}>
        {money(sum.total)} is right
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
      <span className="grow">{theirs ? `This goes by the prices of whoever made it. At yours it would come to ${money(now.total)}.` : `It stays at what you ${kind === 'invoice' && q.invoice?.total === undefined ? 'quoted' : 'sent'}. With the drawing and your prices as they are now it would come to ${money(now.total)}.`}</span>
      <button
        className="btn sm"
        onClick={() => {
          edit((d, job) => {
            hold(job, d, now, t, true)
            if (d.sent) d.sent.total = now.total
            if (d.invoice?.total !== undefined) d.invoice.total = now.total
          })
          act().toastUndo(`Changed to ${money(now.total)}`)
        }}
      >
        Change it to {money(now.total)}
      </button>
    </div>
  )
}

function QuotePage({ q, sum, now, t }: { q: Quote; sum: Sums; now?: Sums; t: Trade }) {
  const p = useProject()
  const step = quoteStep(q)
  const old = step === 'sent' && addDays(q.date, q.validDays) < localToday()
  const said: Record<QuoteStep, string> = { draft: 'Marked as not sent', sent: 'Marked as sent', accepted: 'Marked as accepted', declined: 'Marked as turned down' }
  return (
    <>
      <div className="card col gap12">
        <div className="row wrap gap12">
          <div className="grow">
            <div className="tiny muted">
              {q.number} · {q.accepted ? `accepted ${fmtDate(q.accepted)}` : q.declined ? `turned down ${fmtDate(q.declined)}` : q.sent ? `sent ${fmtDate(q.sent.at)}${old ? ', and now out of date' : ''}` : 'not sent yet'}
            </div>
            <div className="price-big">{money(sum.total)}</div>
            <div className="tiny muted">{q.vat === undefined ? 'No VAT' : q.reverse ? `plus ${money(sum.vat)} VAT for the customer to account for` : `${money(sum.net)} + ${money(sum.vat)} VAT`}</div>
          </div>
          <PdfButton at={spot(p, q, 'quote')} />
          <button className="btn primary" onClick={() => sendPaper(spot(p, q, 'quote'))}>
            <Send size={16} /> Send the quote
          </button>
        </div>
        <Unpriced sum={sum} />
        {q.sent && differs(q.sent.total, sum.total) && (
          <Moved sum={sum} told={q.sent.total} keep="Keep it at" onKeep={() => edit((d) => chargeAgreed(d, sum))} onFine={() => edit((d) => void (d.sent && (d.sent.total = sum.total)))}>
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
            <InAccount at={spot(p, q, 'quote')} />
          </Suspense>
        )}
        <div className="row wrap gap8">
          {!q.invoice && (
            <button
              className="btn"
              onClick={() => {
                edit((d) => makeInvoice(d, t))
                setTrade((x) => void x.invoiceSeq++)
                act().setUi({ pricePage: 'invoice', paperId: paperId(q) })
                act().toastUndo('Invoice made from the quote')
              }}
            >
              <ReceiptText size={16} /> Make the invoice
            </button>
          )}
          <button className="btn ghost" onClick={() => again(q, t)}>
            <Copy size={16} /> Copy
          </button>
          <button className="btn ghost" onClick={() => void deletePaper(spot(p, q, 'quote'))}>
            <Trash2 size={16} /> Delete{q.invoice ? ', with its invoice' : ''}
          </button>
        </div>
      </div>
      <Figures q={q} sum={sum} t={t} kind="quote" />
    </>
  )
}

function Unpriced({ sum }: { sum: Sums }) {
  if (!sum.unpriced) return null
  return (
    <div className="note-line warn">
      <TriangleAlert size={16} />
      <span>
        {sum.unpriced === 1 ? 'One thing in it has' : `${sum.unpriced} things in it have`} no price, so {sum.unpriced === 1 ? 'it is' : 'they are'} counted as free. Put the prices in under Materials, or take {sum.unpriced === 1 ? 'it' : 'them'} out below.
      </span>
    </div>
  )
}

/** What this one does differently from the electrician's usual, and a way to make it the usual, or go back to it. */
function Usual({ q, t }: { q: Quote; t: Trade }) {
  const p = useProject()
  // somebody else's usual is not one's own
  if (byOthers(p, q)) return null
  const odd = [
    q.rate !== t.rate && `${money(q.rate)} an hour`,
    q.markup !== t.markup && `${q.markup}% mark-up`,
    (q.vat !== t.vat || !!q.reverse !== !!t.reverse) && (q.vat === undefined ? 'no VAT' : q.reverse ? 'reverse charge' : `VAT at ${q.vat}%`),
    q.detail !== t.detail && 'how the price is shown',
    q.terms !== t.terms && 'the terms',
    q.validDays !== t.validDays && `good for ${q.validDays} days`,
  ].filter(Boolean)
  if (!odd.length) return null
  const [last, rest] = [odd[odd.length - 1], odd.slice(0, -1)]
  return (
    <div className="note-line soft">
      <span>
        Only on this one: {rest.length ? `${rest.join(', ')} and ${last}` : last}.
      </span>
      <button
        className="btn sm"
        onClick={() =>
          act().changeSettings('These are now your usual for every new one', (s) => {
            const x = (s.trade = tradeOf(s))
            Object.assign(x, { rate: q.rate, markup: q.markup, detail: q.detail, terms: q.terms, validDays: q.validDays })
            if (q.vat === undefined) delete x.vat
            else x.vat = q.vat
            if (q.reverse) x.reverse = true
            else delete x.reverse
          })
        }
      >
        <Check size={15} /> Use for every new one
      </button>
      <button
        className="btn sm ghost"
        onClick={() => {
          edit((d) => {
            Object.assign(d, { rate: t.rate, markup: t.markup, detail: t.detail, terms: t.terms, validDays: t.validDays })
            if (t.vat === undefined) delete d.vat
            else d.vat = t.vat
            if (t.reverse) d.reverse = true
            else delete d.reverse
          })
          act().toastUndo('Back to your usual')
        }}
      >
        <Undo2 size={15} /> Back to my usual
      </button>
    </div>
  )
}

/** Everything the price is made of, and what is said about it. The same for a quote and for an invoice. */
function Figures({ q, sum, t, kind }: { q: Quote; sum: Sums; t: Trade; kind: PaperKind }) {
  const p = useProject()
  const [open, setOpen] = useState(false)
  const company = useCompany().name.trim()
  const drawn = p.only !== 'paper' && p.circuits.length > 0
  const both = <K extends 'rate' | 'markup' | 'detail' | 'terms' | 'validDays'>(k: K, v: Quote[K]) => edit((d) => void ((d as Pick<Quote, K>)[k] = v), k)
  const qty = (r: Sums['rows'][number], v: number | undefined) =>
    edit((d) => {
      d.qty = { ...d.qty }
      if (v === undefined || v === r.counted) delete d.qty[r.key]
      else d.qty[r.key] = v
      if (!Object.keys(d.qty).length) delete d.qty
    }, `qty${r.key}`)
  const vat = q.vat === undefined ? 'none' : q.reverse ? 'reverse' : 'vat'
  // with nothing counted, what is typed in is all there is to it, so that comes first
  const typed = !sum.rows.length
  const extras = (
      <div className="card col gap12">
        <div className="section-title">{typed ? 'What you are charging for' : 'Anything else to charge for'}</div>
        {q.lines.map((l) => (
          <div key={l.id} className="extra-row">
            <input value={l.text} placeholder="Such as: making good, skip, parking, certificate" aria-label="What it is" onChange={(e) => edit((d) => void (d.lines.find((x) => x.id === l.id)!.text = e.target.value), `lt${l.id}`)} />
            <NumInput value={l.qty} title="How many" onChange={(v) => edit((d) => void (d.lines.find((x) => x.id === l.id)!.qty = v ?? 0), `lq${l.id}`)} />
            <label className="price-in">
              <span>£</span>
              <NumInput value={l.price} title="Price each" onChange={(v) => edit((d) => void (d.lines.find((x) => x.id === l.id)!.price = v ?? 0), `lp${l.id}`)} />
            </label>
            <button
              className="icon-btn"
              aria-label="Remove this line"
              onClick={() => {
                edit((d) => void (d.lines = d.lines.filter((x) => x.id !== l.id)))
                act().toastUndo('Line removed')
              }}
            >
              <Trash2 size={17} />
            </button>
          </div>
        ))}
        <div>
          <button className={`btn ${typed && !q.lines.length ? 'primary' : ''}`} onClick={() => edit((d) => void d.lines.push(newLine()))}>
            <Plus size={16} /> Add a line
          </button>
        </div>
        {typed && <div className="tiny muted">Put a price on each line, or add your hours below, or both.</div>}
      </div>
  )

  return (
    <>
      {typed && extras}
      <div className="card col gap12">
        <div className="section-title">What it comes to</div>
        <div className="sum-list">
          {!typed && <SumRow name="Materials at cost" value={sum.cost} />}
          {!typed && <SumRow name={`Mark-up, ${q.markup}%`} value={sum.materials - sum.cost} />}
          <SumRow name={`Labour, ${sum.hours} hours at ${money(q.rate)}`} value={sum.labour} />
          {sum.extras !== 0 && <SumRow name={typed ? 'Your lines' : 'Added by you'} value={sum.extras} />}
          {sum.discount > 0 && <SumRow name="Discount" value={-sum.discount} />}
          <SumRow name={q.vat === undefined ? 'Total' : 'Total before VAT'} value={sum.net} bold />
          {!typed && <SumRow name="Left for you after paying for materials" value={sum.margin} quiet />}
        </div>
        <div className="grid c2">
          <Num label="Labour, an hour" unit="£" value={q.rate} min={0} required onChange={(v) => both('rate', v ?? 0)} />
          {!typed && <Num label="Mark-up on materials" unit="%" value={q.markup} min={0} required onChange={(v) => both('markup', v ?? 0)} />}
          <Num
            label="Hours to charge"
            value={q.hours}
            min={0}
            placeholder={typed ? 'None' : `${Math.ceil(sum.autoHours * 2 - 1e-6) / 2} worked out`}
            hint={typed ? 'Leave empty if your lines have the labour in them' : 'Leave empty to use the time worked out from the list below'}
            onChange={(v) => edit((d) => void (v === undefined ? delete d.hours : (d.hours = v)), 'hours')}
          />
          <Num label="Discount" unit="£" value={q.discount} min={0} onChange={(v) => edit((d) => void (v ? (d.discount = v) : delete d.discount), 'disc')} />
          <Select
            label="VAT"
            className="span2"
            value={vat}
            options={[
              { value: 'none', label: 'Not VAT registered' },
              { value: 'vat', label: 'Add VAT' },
              { value: 'reverse', label: 'Reverse charge (working for another builder)' },
            ]}
            onChange={(v) => {
              const set = (d: { vat?: number; reverse?: boolean }) => {
                if (v === 'none') delete d.vat
                else d.vat ??= 20
                if (v === 'reverse') d.reverse = true
                else delete d.reverse
              }
              edit(set)
            }}
          />
          {q.vat !== undefined && (
            <Num
              label="VAT rate"
              unit="%"
              value={q.vat}
              min={0}
              required
              onChange={(v) => edit((d) => void (d.vat = v ?? 0), 'vat')}
            />
          )}
        </div>
      </div>

      {!typed && extras}

      <Usual q={q} t={t} />

      {drawn && (
        <div className="card tight">
          <Toggle
            label="Count what is on the drawing"
            checked={!q.plain}
            onChange={(v) => {
              counted((d) => void (v ? delete d.plain : (d.plain = true)))
              act().toastUndo(v ? 'Priced from the drawing' : 'Only what you type in')
            }}
          />
        </div>
      )}

      {!typed || q.covers ? (
      <div className="card col gap12">
        <button className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="grow">
            <b>What is in the price</b>
            <span className="tiny muted">
              {sum.rows.filter((r) => !r.off).length} of {sum.rows.length} lines · take things out, change how many, set the time to fit each
            </span>
          </span>
          <ChevronDown size={18} style={{ rotate: open ? '180deg' : undefined }} />
        </button>
        {open && (
          <>
            <Covers q={q} />
            <p className="small muted" style={{ margin: 0 }}>
              The minutes are a rough guess to start you off. Change one and your own figure is used from then on, for every job.
            </p>
            {MAT_GROUPS.map((g) => {
              const list = sum.rows.filter((r) => r.group === g.id)
              if (!list.length) return null
              return (
                <div key={g.id} className="col gap8">
                  <div className="section-title">{g.title}</div>
                  <div className="price-list">
                    {list.map((r) => (
                      <div key={r.key} className={`price-row fit ${r.off ? 'off' : ''}`}>
                        <label className="price-name tick">
                          <input
                            type="checkbox"
                            checked={!r.off}
                            onChange={() =>
                              edit((d) => {
                                const s = new Set(d.skip)
                                if (!s.delete(r.key)) s.add(r.key)
                                if (s.size) d.skip = [...s]
                                else delete d.skip
                              })
                            }
                          />
                          {r.label}
                        </label>
                        <label className="price-in">
                          <NumInput value={r.qty} min={0} title={`How many: ${r.counted} on the drawing`} onChange={(v) => qty(r, v)} />
                          <span>{g.unit || 'off'}</span>
                        </label>
                        <label className={`price-in ${r.guess ? 'guess' : ''}`}>
                          <NumInput
                            value={r.mins}
                            min={0}
                            title={`Minutes to fit one${r.guess ? ' (a guess)' : ''}`}
                            onChange={(v) => {
                              const mins = v ?? usualMins(r)
                              setTrade((x) => void (x.prices[r.key] = { ...x.prices[r.key], mins }))
                              // one that no longer goes by the price list has a figure of its own
                              edit((d) => {
                                const own = d.held?.rows.find((x) => x.key === r.key)
                                if (own) {
                                  own.mins = mins
                                  delete own.guess
                                } else if (d.held && byOthers(p, q)) d.held.rows.push({ key: r.key, group: r.group, label: r.label, ...(r.kind ? { kind: r.kind } : {}), qty: r.counted, mins })
                              }, `mins${r.key}`)
                            }}
                          />
                          <span>min</span>
                        </label>
                        <span className="price-sum">{r.off ? 'left out' : money(r.materials + r.labour)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </>
        )}
      </div>
      ) : null}

      <div className="card col gap12">
        <div className="section-title">What the customer sees</div>
        <Text label="What it is for" value={q.title} placeholder={p.name} onChange={(v) => edit((d) => void (v ? (d.title = v) : delete d.title), 'title')} />
        <Select
          label="How the price is shown"
          value={q.detail}
          options={[
            { value: 'total', label: 'One price for the job' },
            { value: 'sections', label: 'Labour and materials separately' },
            { value: 'lines', label: 'Every line, with its price' },
          ]}
          onChange={(v) => both('detail', v)}
        />
        <Text label="The work" area rows={3} value={q.intro} placeholder="Such as: rewire the ground floor, new consumer unit, test and certify." onChange={(v) => edit((d) => void (v ? (d.intro = v) : delete d.intro), 'intro')} />
        {kind === 'quote' && <Text label="Not included" area rows={2} value={q.excludes} placeholder="Such as: making good, decorating, light fittings." onChange={(v) => edit((d) => void (v ? (d.excludes = v) : delete d.excludes), 'exc')} />}
        <Text label="Terms" area rows={2} value={q.terms} placeholder="Such as: 30% deposit, the rest on completion." onChange={(v) => both('terms', v)} />
        <div className="grid c2">
          {kind === 'quote' && <Text label="Date" type="date" value={q.date} onChange={(v) => v && edit((d) => void (d.date = v), 'date')} />}
          {kind === 'quote' && <Num label="Good for" unit="days" value={q.validDays} min={1} required onChange={(v) => both('validDays', v ?? 30)} />}
          {kind === 'quote' && <Text label="Quote number" value={q.number} onChange={(v) => edit((d) => void (d.number = v), 'no')} />}
          {q.vat !== undefined && !byOthers(p, q) && <Text label="Your VAT number" value={t.vatNo} onChange={(v) => setTrade((d) => void (d.vatNo = v))} />}
        </div>
        {!company && (
          <div className="tiny muted">
            Your name, address and logo go at the top, and are not filled in yet.{' '}
            <button className="link" style={{ padding: '6px 0' }} onClick={() => act().jump({ screen: 'settings' })}>
              Fill them in
            </button>
          </div>
        )}
      </div>

      <Who />
    </>
  )
}

/** Who it is for and where the work is, to be put right from here. */
function Who() {
  const p = useProject()
  const [open, setOpen] = useState(!p.client.name.trim())
  const set = (k: 'name' | 'email' | 'phone' | 'address' | 'postcode') => (v: string) => act().mutate((d) => void (d.client[k] = v), `cl${k}`)
  const line = [p.client.name, p.client.email, p.client.address.replace(/\s*\n\s*/g, ', '), p.client.postcode].map((x) => x.trim()).filter(Boolean).join(' · ')
  return (
    <div className="card col gap12">
      <button className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="grow">
          <b>Who it is for</b>
          <span className="tiny muted">{line || 'Nobody yet. Add their name and address.'}</span>
        </span>
        <ChevronDown size={18} style={{ rotate: open ? '180deg' : undefined }} />
      </button>
      {open && (
        <div className="grid c2">
          <Text label="Name" value={p.client.name} onChange={set('name')} />
          <Text label="Email" type="email" value={p.client.email} onChange={set('email')} />
          <Text label="Phone" type="tel" value={p.client.phone} onChange={set('phone')} />
          <Text label="Postcode" value={p.client.postcode} onChange={set('postcode')} />
          <Text label="Address" className="span2" area rows={2} value={p.client.address} onChange={set('address')} />
          <Text label="Where the work is, if not there" className="span2" area rows={2} value={p.siteAddress} onChange={(v) => act().mutate((d) => void (d.siteAddress = v), 'clsite')} />
        </div>
      )}
    </div>
  )
}

function SumRow({ name, value, bold, quiet }: { name: string; value: number; bold?: boolean; quiet?: boolean }) {
  return (
    <div className={`sum-row ${bold ? 'bold' : ''} ${quiet ? 'quiet' : ''}`}>
      <span>{name}</span>
      <span>{money(value)}</span>
    </div>
  )
}

/** The whole job, or some of its circuits: an addition, or a price for one part of the work. */
function Covers({ q }: { q: Quote }) {
  const p = useProject()
  const on = new Set(q.covers)
  return (
    <div className="col gap8">
      <Toggle label="The whole job" checked={!q.covers} onChange={(v) => counted((d) => void (v ? delete d.covers : (d.covers = p.circuits.map((c) => c.id))))} />
      {q.covers && (
        <div className="cover-list">
          {p.circuits.map((c) => (
            <button
              key={c.id}
              className={`cover ${on.has(c.id) ? 'on' : ''}`}
              aria-pressed={on.has(c.id)}
              onClick={() =>
                counted((d) => {
                  const s = new Set(d.covers)
                  if (!s.delete(c.id)) s.add(c.id)
                  d.covers = p.circuits.filter((x) => s.has(x.id)).map((x) => x.id)
                })
              }
            >
              <i style={{ background: c.color }} />
              <span className="ellipsis">
                {circuitRef(p, c)} {c.name}
              </span>
              {on.has(c.id) && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
      {q.covers && <div className="tiny muted">Boards are part of the whole job, so they are left out of a price for some of the circuits. Add one as a line of its own if you are changing it.</div>}
    </div>
  )
}

function InvoicePage({ q, sum, now, t, onQuote }: { q: Quote; sum: Sums; now?: Sums; t: Trade; onQuote: () => void }) {
  const p = useProject()
  const [figures, setFigures] = useState(!!q.direct)
  const inv = q.invoice
  if (!inv)
    return (
      <Empty icon={<ReceiptText size={30} />} title={`${money(sum.total)} to invoice`} text={q.accepted ? `They accepted your quote on ${fmtDate(q.accepted)}.` : 'The invoice uses the same figures as the quote. Check those first.'}>
        <div className="row wrap gap8" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={onQuote}>
            Look at the quote
          </button>
          <button
            className="btn primary"
            onClick={() => {
              edit((d) => makeInvoice(d, t))
              setTrade((x) => void x.invoiceSeq++)
            }}
          >
            <Plus size={16} /> Make the invoice
          </button>
        </div>
      </Empty>
    )
  const step = invoiceStep(q, sum.total)
  const left = Math.max(0, Math.round((sum.total - (inv.paid ?? 0)) * 100) / 100)
  const due = addDays(inv.date, inv.dueDays)
  const paid = step === 'paid'
  const late = step === 'sent' && due < localToday()
  const set = (fn: (x: NonNullable<Quote['invoice']>) => void, key?: string) => edit((d) => void (d.invoice && fn(d.invoice)), key)
  // what they have been told: on the invoice once it has gone, and on the quote until then
  const told = inv.total ?? q.sent?.total
  const pay = paidTo(p, q, t).payTo
  const said: Record<InvoiceStep, string> = { draft: 'Marked as not sent', sent: 'Marked as sent', paid: 'Marked as paid' }
  return (
    <>
      <div className="card col gap12">
        <div className="row wrap gap12">
          <div className="grow">
            <div className="tiny muted">
              {inv.number} · {paid ? 'paid' : step === 'draft' ? 'not sent yet' : late ? `overdue since ${fmtDate(due)}` : `to be paid by ${fmtDate(due)}`}
            </div>
            <div className="price-big" style={{ color: paid ? 'var(--ok)' : late ? 'var(--bad)' : undefined }}>
              {money(paid ? sum.total : left)}
            </div>
            <div className="tiny muted">{paid ? 'Paid in full' : inv.paid ? `left of ${money(sum.total)}` : 'to pay'}</div>
          </div>
          <PdfButton at={spot(p, q, 'invoice')} />
          <button className="btn primary" onClick={() => sendPaper(spot(p, q, 'invoice'))}>
            <Send size={16} /> Send the invoice
          </button>
        </div>
        <Unpriced sum={sum} />
        {told !== undefined && differs(told, sum.total) && (
          <Moved
            sum={sum}
            told={told}
            keep={inv.total === undefined ? 'Charge' : 'Keep it at'}
            onKeep={() => edit((d) => chargeAgreed(d, sum, told))}
            onFine={() =>
              edit((d) => {
                if (d.sent) d.sent.total = sum.total
                if (d.invoice?.total !== undefined) d.invoice.total = sum.total
              })
            }
          >
            {inv.total === undefined ? `Your quote was ${money(told)}. The job now comes to ${money(sum.total)}.` : `This was ${money(told)} when you sent it, and now comes to ${money(sum.total)}.`}
          </Moved>
        )}
        <Behind q={q} sum={sum} now={now} t={t} kind="invoice" />
        <div className="step-line">
          <span className="small muted">Where it has got to</span>
          <Seg<InvoiceStep>
            value={step}
            onChange={(v) => {
              if (v === step) return
              edit((d, job) => setInvoiceStep(job, d, v, sum, t))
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
            <InAccount at={spot(p, q, 'invoice')} />
          </Suspense>
        )}
        <div className="row wrap gap8">
          {q.direct && (
            <button className="btn ghost" onClick={() => again(q, t)}>
              <Copy size={16} /> Copy
            </button>
          )}
          <button className="btn ghost" onClick={() => void deletePaper(spot(p, q, 'invoice'))}>
            <Trash2 size={16} /> Delete the invoice
          </button>
        </div>
      </div>
      {!q.direct && (
        <button className="btn" style={{ alignSelf: 'flex-start' }} aria-expanded={figures} onClick={() => setFigures(!figures)}>
          <ChevronDown size={16} style={{ rotate: figures ? '180deg' : undefined }} /> {figures ? 'Put the figures away' : 'Change the figures or the wording'}
        </button>
      )}
      {!q.direct && figures && <p className="small muted" style={{ margin: 0 }}>The quote and its invoice share these, so changing them here changes both.</p>}
      {figures && <Figures q={q} sum={sum} t={t} kind="invoice" />}
      <div className="card col gap12">
        <div className="section-title">Paying it</div>
        <div className="grid c2">
          <Text label="Invoice number" value={inv.number} onChange={(v) => set((x) => void (x.number = v), 'ino')} />
          <Text label="Date" type="date" value={inv.date} onChange={(v) => v && set((x) => void (x.date = v), 'idate')} />
          <Num label="To be paid within" unit="days" value={inv.dueDays} min={0} required onChange={(v) => set((x) => void (x.dueDays = v ?? 14), 'idue')} />
          <Num label="Paid so far" unit="£" value={inv.paid} min={0} hint="A deposit, or a part payment" onChange={(v) => edit((d, job) => setPaid(job, d, v, sum, t), 'ipaid')} />
        </div>
        {inv.dueDays !== t.dueDays && (
          <div>
            <button className="btn sm" onClick={() => act().changeSettings(`${inv.dueDays} days is now your usual`, (s) => void ((s.trade = tradeOf(s)).dueDays = inv.dueDays))}>
              <Check size={15} /> Give {inv.dueDays} days on every new one
            </button>
          </div>
        )}
        {byOthers(p, q) ? (
          <Field label="How to pay" hint="As whoever made the invoice has it. Changed here, it changes on this one alone.">
            <textarea rows={3} value={pay} onChange={(e) => edit((d) => void (d.held = { rows: [], ...d.held, payTo: e.target.value }), 'payto')} />
          </Field>
        ) : (
          <Field label="How to pay you" hint="Printed on every invoice. Kept with your settings.">
            <textarea rows={3} value={pay} placeholder={'Bank transfer to:\nAccount name\nSort code and account number'} onChange={(e) => setTrade((x) => void (x.payTo = e.target.value))} />
          </Field>
        )}
      </div>
    </>
  )
}
