// Materials and prices: what the drawing takes, what each thing costs and how long it takes to fit,
// and from those the quote for the customer and the invoice after it.

import { Check, ChevronDown, Download, FileText, Plus, ReceiptText, Send, Trash2, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { safeName, saveCsv } from '../model/actions'
import { settingsOn } from '../model/company'
import { MAT_GROUPS, orderText, type MatRow } from '../model/materials'
import { circuitRef } from '../model/ops'
import { fmtDate, localToday, moveOn } from '../model/progress'
import { addDays, chargeAgreed, makeInvoice, money, newLine, newQuote, priceUp, quoteRows, tradeOf, usualMins, type Sums } from '../model/quote'
import { useProject, useStore, useUi } from '../model/store'
import type { Project, Quote, Trade } from '../model/types'
import { sendFile } from '../platform/send'
import { twice } from '../ui/lazy'
import { useCompany } from '../ui/Company'
import { Empty, Field, Num, NumInput, Seg, Select, Text, Toggle, confirmDialog } from '../ui/kit'
import './work.css'

const act = () => useStore.getState()
const setTrade = (fn: (t: Trade) => void) =>
  act().setSettings((s) => {
    s.trade = tradeOf(s)
    fn(s.trade)
  })

export function PricesView() {
  const p = useProject()
  const settings = useStore((s) => s.settings)
  const t = useMemo(() => tradeOf(settings), [settings])
  const page = useUi().pricePage ?? 'materials'
  const go = (v: typeof page) => act().setUi({ pricePage: v })
  const q = p.quote
  // counted again only when the drawing or what is covered has changed, not for every figure typed
  const covers = q?.covers
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => quoteRows(p, {}), [p.cables, p.points, p.circuits, p.boards, p.buildings, p.switching, p.slackPct])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mine = useMemo(() => (covers ? quoteRows(p, { covers }) : all), [all, covers])
  const sum = useMemo(() => (q ? priceUp(p, q, t.prices, mine) : undefined), [p, q, t.prices, mine])

  return (
    <>
      <div className="row wrap">
        <Seg
          value={page}
          onChange={go}
          options={[
            { value: 'materials', label: 'Materials' },
            { value: 'quote', label: 'Quote' },
            { value: 'invoice', label: 'Invoice' },
          ]}
        />
      </div>
      {page === 'materials' && <Materials rows={all} t={t} />}
      {page === 'quote' && (q && sum ? <QuotePage q={q} sum={sum} t={t} /> : <Start t={t} />)}
      {page === 'invoice' && (q && sum ? <InvoicePage q={q} sum={sum} t={t} onQuote={() => go('quote')} /> : <Start t={t} invoice />)}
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

function Start({ t, invoice }: { t: Trade; invoice?: boolean }) {
  return (
    <Empty
      icon={invoice ? <ReceiptText size={30} /> : <FileText size={30} />}
      title={invoice ? 'Price the job first' : 'No quote yet'}
      text={invoice ? 'The invoice is made from the quote. Start one, even if you never send it, and the invoice follows from it.' : 'It is made from the drawing: everything counted, at your prices, with the time to fit it. You choose how much of that the customer sees.'}
    >
      <button
        className="btn primary"
        onClick={() => {
          act().mutate((d) => void (d.quote = newQuote(t)))
          setTrade((x) => void x.quoteSeq++)
        }}
      >
        <Plus size={16} /> Start a quote
      </button>
    </Empty>
  )
}

const edit = (fn: (q: Quote, job: Project) => void, key?: string) => act().mutate((d) => void (d.quote && fn(d.quote, d)), key && `quote:${key}`)

async function give(kind: 'quote' | 'invoice') {
  const { project: p, settings, toast } = act()
  const q = p?.quote
  if (!p || !q) return
  try {
    const m = await twice(() => import('../print/quotePdf'))
    const doc = await m.buildQuotePdf(p, q, settingsOn(p, settings), kind)
    const no = kind === 'invoice' ? q.invoice?.number : q.number
    await sendFile(doc.output('blob'), m.quoteFile(p, q, kind), `${kind === 'invoice' ? 'Invoice' : 'Quote'} ${no ?? ''} — ${p.name}`)
  } catch {
    toast('The PDF could not be made. Please try again.')
  }
}

function QuotePage({ q, sum, t }: { q: Quote; sum: Sums; t: Trade }) {
  const p = useProject()
  const [open, setOpen] = useState(false)
  const company = useCompany().name.trim()
  const moved = q.sent && Math.abs(q.sent.total - sum.total) >= 0.01
  /** A choice about how work is priced carries on to the next quote as well. */
  const both = <K extends 'rate' | 'markup' | 'detail' | 'terms' | 'validDays'>(k: K, v: (Quote & Trade)[K]) => {
    edit((d) => void ((d as Pick<Quote, K>)[k] = v), k)
    setTrade((d) => void ((d as Pick<Trade, K>)[k] = v))
  }
  const qty = (r: Sums['rows'][number], v: number | undefined) =>
    edit((d) => {
      d.qty = { ...d.qty }
      if (v === undefined || v === r.counted) delete d.qty[r.key]
      else d.qty[r.key] = v
      if (!Object.keys(d.qty).length) delete d.qty
    }, `qty${r.key}`)
  const vat = q.vat === undefined ? 'none' : q.reverse ? 'reverse' : 'vat'

  return (
    <>
      <div className="card col gap12">
        <div className="row wrap gap12">
          <div className="grow">
            <div className="tiny muted">
              {q.number} · {q.accepted ? `accepted ${fmtDate(q.accepted)}` : q.sent ? `sent ${fmtDate(q.sent.at)}` : 'not sent yet'}
            </div>
            <div className="price-big">{money(sum.total)}</div>
            <div className="tiny muted">{q.vat === undefined ? 'No VAT' : q.reverse ? `plus ${money(sum.vat)} VAT for the customer to account for` : `${money(sum.net)} + ${money(sum.vat)} VAT`}</div>
          </div>
          <button
            className="btn primary"
            onClick={() => {
              edit((d, job) => {
                d.sent = { at: localToday(), total: sum.total }
                moveOn(job, 'quoted')
              })
              void give('quote')
            }}
          >
            <Send size={16} /> Send the quote
          </button>
        </div>
        {sum.unpriced > 0 && (
          <div className="note-line warn">
            <TriangleAlert size={16} />
            <span>
              {sum.unpriced === 1 ? 'One thing in it has' : `${sum.unpriced} things in it have`} no price, so {sum.unpriced === 1 ? 'it is' : 'they are'} counted as free. Put the prices in under Materials, or take {sum.unpriced === 1 ? 'it' : 'them'} out below.
            </span>
          </div>
        )}
        {moved && (
          <div className="note-line warn">
            <TriangleAlert size={16} />
            <span className="grow">
              This was {money(q.sent!.total)} when you sent it, and now comes to {money(sum.total)}.
            </span>
            <button className="btn sm" onClick={() => edit((d) => chargeAgreed(d, sum))}>
              Keep it at {money(q.sent!.total)}
            </button>
          </div>
        )}
        <div className="row wrap gap8">
          {q.sent && (
            <button className={`btn ${q.accepted ? 'on' : ''}`} onClick={() =>
                edit((d, job) => {
                  if (d.accepted) return void delete d.accepted
                  d.accepted = localToday()
                  moveOn(job, 'booked')
                })
              }>
              <Check size={16} /> {q.accepted ? 'Accepted' : 'Mark as accepted'}
            </button>
          )}
          <button
            className="btn ghost"
            onClick={async () => {
              if (await confirmDialog('Delete this quote?', q.invoice ? 'The invoice made from it goes too. Your prices are kept.' : 'What you typed on it goes. Your prices are kept.')) act().mutate((d) => void delete d.quote)
            }}
          >
            <Trash2 size={16} /> Delete
          </button>
        </div>
      </div>

      <div className="card col gap12">
        <div className="section-title">What it comes to</div>
        <div className="sum-list">
          <SumRow name="Materials at cost" value={sum.cost} />
          <SumRow name={`Mark-up, ${q.markup}%`} value={sum.materials - sum.cost} />
          <SumRow name={`Labour, ${sum.hours} hours at ${money(q.rate)}`} value={sum.labour} />
          {sum.extras !== 0 && <SumRow name="Added by you" value={sum.extras} />}
          {sum.discount > 0 && <SumRow name="Discount" value={-sum.discount} />}
          <SumRow name={q.vat === undefined ? 'Total' : 'Total before VAT'} value={sum.net} bold />
          <SumRow name="Left for you after paying for materials" value={sum.margin} quiet />
        </div>
        <div className="grid c2">
          <Num label="Labour, an hour" unit="£" value={q.rate} min={0} required onChange={(v) => both('rate', v ?? 0)} />
          <Num label="Mark-up on materials" unit="%" value={q.markup} min={0} required onChange={(v) => both('markup', v ?? 0)} />
          <Num
            label="Hours to charge"
            value={q.hours}
            min={0}
            placeholder={`${Math.ceil(sum.autoHours * 2 - 1e-6) / 2} worked out`}
            hint="Leave empty to use the time worked out from the list below"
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
              setTrade(set)
            }}
          />
          {q.vat !== undefined && (
            <Num
              label="VAT rate"
              unit="%"
              value={q.vat}
              min={0}
              required
              onChange={(v) => {
                edit((d) => void (d.vat = v ?? 0), 'vat')
                setTrade((d) => void (d.vat = v ?? 0))
              }}
            />
          )}
        </div>
      </div>

      <div className="card col gap12">
        <div className="section-title">Anything else to charge for</div>
        {q.lines.map((l) => (
          <div key={l.id} className="extra-row">
            <input value={l.text} placeholder="Such as: making good, skip, parking, certificate" aria-label="What it is" onChange={(e) => edit((d) => void (d.lines.find((x) => x.id === l.id)!.text = e.target.value), `lt${l.id}`)} />
            <NumInput value={l.qty} title="How many" onChange={(v) => edit((d) => void (d.lines.find((x) => x.id === l.id)!.qty = v ?? 0), `lq${l.id}`)} />
            <label className="price-in">
              <span>£</span>
              <NumInput value={l.price} title="Price each" onChange={(v) => edit((d) => void (d.lines.find((x) => x.id === l.id)!.price = v ?? 0), `lp${l.id}`)} />
            </label>
            <button className="icon-btn" aria-label="Remove this line" onClick={() => edit((d) => void (d.lines = d.lines.filter((x) => x.id !== l.id)))}>
              <Trash2 size={17} />
            </button>
          </div>
        ))}
        <div>
          <button className="btn" onClick={() => edit((d) => void d.lines.push(newLine()))}>
            <Plus size={16} /> Add a line
          </button>
        </div>
      </div>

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
                            onChange={(v) =>
                              setTrade((x) => {
                                x.prices[r.key] = { ...x.prices[r.key], mins: v ?? usualMins(r) }
                              })
                            }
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

      <div className="card col gap12">
        <div className="section-title">What the customer sees</div>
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
        <Text label="Not included" area rows={2} value={q.excludes} placeholder="Such as: making good, decorating, light fittings." onChange={(v) => edit((d) => void (v ? (d.excludes = v) : delete d.excludes), 'exc')} />
        <Text label="Terms" area rows={2} value={q.terms} placeholder="Such as: 30% deposit, the rest on completion." onChange={(v) => both('terms', v)} />
        <div className="grid c2">
          <Text label="Date" type="date" value={q.date} onChange={(v) => v && edit((d) => void (d.date = v), 'date')} />
          <Num label="Good for" unit="days" value={q.validDays} min={1} required onChange={(v) => both('validDays', v ?? 30)} />
          <Text label="Quote number" value={q.number} onChange={(v) => edit((d) => void (d.number = v), 'no')} />
          {q.vat !== undefined && <Text label="Your VAT number" value={t.vatNo} onChange={(v) => setTrade((d) => void (d.vatNo = v))} />}
        </div>
        {!company && (
          <div className="tiny muted">
            Your name, address and logo go at the top, and are not filled in yet.{' '}
            <button className="link" onClick={() => act().setUi({ screen: 'settings' })}>
              Fill them in
            </button>
          </div>
        )}
        {!p.client.name.trim() && (
          <div className="tiny muted">
            There is no client on this job yet.{' '}
            <button className="link" onClick={() => act().setUi({ moreView: 'project' })}>
              Add their name and address
            </button>
          </div>
        )}
      </div>
    </>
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
      <Toggle label="The whole job" checked={!q.covers} onChange={(v) => edit((d) => void (v ? delete d.covers : (d.covers = p.circuits.map((c) => c.id))))} />
      {q.covers && (
        <div className="cover-list">
          {p.circuits.map((c) => (
            <button
              key={c.id}
              className={`cover ${on.has(c.id) ? 'on' : ''}`}
              aria-pressed={on.has(c.id)}
              onClick={() =>
                edit((d) => {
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

function InvoicePage({ q, sum, t, onQuote }: { q: Quote; sum: Sums; t: Trade; onQuote: () => void }) {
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
  const left = Math.round((sum.total - (inv.paid ?? 0)) * 100) / 100
  const due = addDays(inv.date, inv.dueDays)
  const late = left > 0 && due < localToday()
  const set = (fn: (x: NonNullable<Quote['invoice']>) => void, key?: string) => edit((d) => void (d.invoice && fn(d.invoice)), key)
  const moved = q.sent && Math.abs(q.sent.total - sum.total) >= 0.01
  return (
    <>
      <div className="card col gap12">
        <div className="row wrap gap12">
          <div className="grow">
            <div className="tiny muted">
              {inv.number} · {left <= 0 ? 'paid' : late ? 'overdue' : `to be paid by ${fmtDate(due)}`}
            </div>
            <div className="price-big" style={{ color: left <= 0 ? 'var(--ok)' : late ? 'var(--bad)' : undefined }}>
              {money(left <= 0 ? sum.total : left)}
            </div>
            <div className="tiny muted">{left <= 0 ? 'Paid in full' : inv.paid ? `left of ${money(sum.total)}` : 'to pay'}</div>
          </div>
          <button className="btn primary" onClick={() => {
              edit((_, job) => moveOn(job, 'invoiced'))
              void give('invoice')
            }}
          >
            <Send size={16} /> Send the invoice
          </button>
        </div>
        {moved && (
          <div className="note-line warn">
            <TriangleAlert size={16} />
            <span className="grow">
              Your quote was {money(q.sent!.total)}. The job now comes to {money(sum.total)}.
            </span>
            <button className="btn sm" onClick={() => edit((d) => chargeAgreed(d, sum))}>
              Charge {money(q.sent!.total)}
            </button>
          </div>
        )}
        <div className="row wrap gap8">
          <button className={`btn ${left <= 0 ? 'on' : ''}`} onClick={() =>
              edit((d, job) => {
                if (!d.invoice) return
                if (left > 0) {
                  d.invoice.paid = sum.total
                  return moveOn(job, 'paid')
                }
                delete d.invoice.paid
                if (job.status === 'paid') job.status = 'invoiced'
              })
            }
          >
            <Check size={16} /> {left <= 0 ? 'Paid' : 'Mark as paid'}
          </button>
          <button
            className="btn ghost"
            onClick={async () => {
              if (await confirmDialog('Delete this invoice?', 'The quote stays. If you have already sent the invoice, keep it for your records.')) edit((d) => void delete d.invoice)
            }}
          >
            <Trash2 size={16} /> Delete
          </button>
        </div>
      </div>
      <div className="card col gap12">
        <div className="grid c2">
          <Text label="Invoice number" value={inv.number} onChange={(v) => set((x) => void (x.number = v), 'ino')} />
          <Text label="Date" type="date" value={inv.date} onChange={(v) => v && set((x) => void (x.date = v), 'idate')} />
          <Num
            label="To be paid within"
            unit="days"
            value={inv.dueDays}
            min={0}
            required
            onChange={(v) => {
              set((x) => void (x.dueDays = v ?? 14), 'idue')
              setTrade((x) => void (x.dueDays = v ?? 14))
            }}
          />
          <Num label="Paid so far" unit="£" value={inv.paid} min={0} hint="A deposit, or a part payment" onChange={(v) => set((x) => void (v ? (x.paid = v) : delete x.paid), 'ipaid')} />
        </div>
        <Field label="How to pay you" hint="Printed on every invoice. Kept on this device.">
          <textarea rows={3} value={t.payTo} placeholder={'Bank transfer to:\nAccount name\nSort code and account number'} onChange={(e) => setTrade((x) => void (x.payTo = e.target.value))} />
        </Field>
      </div>
    </>
  )
}
