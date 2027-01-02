// How a job is charged, how it stands, and what there is to charge now. For one charged by the hour that is the time on it
// and the materials with the mark-up, visit by visit, less what has been invoiced. Only the creator has any of this.

import { Check, ChevronRight, Clock, PackagePlus, Pencil, Plus, ReceiptText, Send, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { addCharge, dueAfter, type Priced, type Rates, reprice as doReprice, startWith, UNPRICED } from '../data/doing'
import { recordInvoice } from '../data/passing'
import { add, change, del, listOf, set, theHost, useCp, useFull, useHas, useHourly, useMe, useRow, useRows } from '../data/store'
import { ratesThere } from '../data/usual'
import { forTime, minsOf, nextFor, nextNumber, type Piece, putAgainst, type Standing, standingOf, sumOf, type Terms, termsOf, vatOn } from '../model/charge'
import { called, isLive, nextVisit } from '../model/jobs'
import { balance, owed, pounds, received } from '../model/money'
import { profits } from '../model/profit'
import { onlyJob, papersFor, papersWith, type Told } from '../model/there'
import type { Charge, Day, ID, Job, Money } from '../model/types'
import { addDays, brief, dated, dayOf, daysBetween, full, long, near, saying, short, span, timeOf, today } from '../model/when'
import { Tag } from '../ui/brand'
import { Btn, Card, Choose, cls, Empty, Field, Item, Named, Name, Note, Pill, Pounds, Seg, Sheet, sure, Text, useAsked, useNow } from '../ui/kit'
import { Dotted, useClientOf } from '../ui/jobbits'
import { useDrawn } from '../ui/linked'
import { DayBox } from '../ui/liveday'
import { close, go, open, say, turn } from '../ui/nav'
import { LateFor, useInvoices } from '../ui/owing'
import { openThere } from '../ui/ways'
import { Figure } from './BossHome'
import { AddMaterial, BillForm } from './JobSheets'
import { NotYet } from './Missing'
import { CostForm } from './Money'
import { TakePayment, usePaid } from './Payments'
import { ReceiptForm } from './Receipt'
import { InvoicePaper, JobFigures } from './later'
import { TimeForm } from './Times'

// ── how it is charged ──

export const percent = (n: number | null) => `${Number(n ?? 0)}%`
export const vatName = (vat: number | null): string => (vat === null ? 'no VAT' : vat === 0 ? 'no VAT charged' : `VAT at ${percent(vat)}`)
const inWords = (r: Rates) => `${pounds(r.rate_pence)} an hour, ${percent(r.markup)} on materials, ${vatName(r.vat_rate === null ? null : Number(r.vat_rate))}`

export function Percent({ label, value, set: to, hint }: { label: string; value: number | null; set: (v: number | null) => void; hint?: ReactNode }) {
  const [text, setText] = useState(value === null ? '' : String(Number(value)))
  const [last, setLast] = useState(value)
  if (value !== last) {
    // changed from outside, not by typing here
    setLast(value)
    if (value === null || Number(text) !== Number(value)) setText(value === null ? '' : String(Number(value)))
  }
  const read = (s: string) => (/^\d{0,3}(\.\d{0,2})?$/.test(s.trim()) ? (s.trim() ? Number(s) : null) : undefined)
  return (
    <Field label={label} hint={hint} bad={read(text) === undefined && 'Enter a percentage, for example 15.'}>
      {(id) => (
        <div className="cp-with">
          <input
            id={id} className="cp-input cp-num" inputMode="decimal" autoComplete="off" value={text} placeholder="0"
            onChange={(e) => {
              setText(e.target.value)
              const n = read(e.target.value)
              if (n === undefined) return
              setLast(n)
              to(n)
            }}
          />
          <span className="cp-after">%</span>
        </div>
      )}
    </Field>
  )
}

/** The agreed price, or the rate and the mark-up. Shared by a new job and one that is there. */
export function Pricing({ value: v, set: to, beside, headed }: { value: Priced; set: (x: Partial<Priced>) => void; /** What goes next to the agreed price. */ beside?: ReactNode; /** It is under a heading that says what it is. */ headed?: boolean }) {
  const all = useCp((s) => s.all)
  const me = useMe()
  const can = useHourly() && me.boss
  const there = ratesThere()
  const same = !!there && there.rate_pence === v.rate_pence && there.markup === Number(v.markup ?? 0) && there.vat_rate === (v.vat_rate === null ? null : Number(v.vat_rate))
  const vats = [['none', 'Not VAT registered'], ['20', 'Add VAT at 20%'], ['5', 'Add VAT at 5%'], ['0', 'No VAT (reverse charge)']] as [string, string][]
  const vat = v.vat_rate === null ? 'none' : String(Number(v.vat_rate))
  const how = <Seg full label="Pricing" value={v.basis} set={(basis) => to(basis === 'hourly' && v.rate_pence === null ? { basis, ...startWith(all) } : { basis })} options={[['price', 'Agreed price'], ['hourly', 'Hourly rate plus materials']]} />
  return (
    <>
      {can && (headed ? how : <Named label="Pricing">{how}</Named>)}
      {v.basis === 'hourly' ? (
        <>
          <div className="cp-two half">
            <Pounds label="Hourly rate" value={v.rate_pence} set={(rate_pence) => to({ rate_pence })} hint="Excluding VAT" />
            <Percent label="Mark-up on materials" value={v.markup} set={(markup) => to({ markup })} />
          </div>
          <Choose label="VAT" value={vat} set={(x) => to({ vat_rate: x === 'none' ? null : Number(x) })} options={vats.some(([x]) => x === vat) ? vats : [...vats, [vat, `Add VAT at ${vat}%`]]} />
          {there && (
            <p className="cp-hint">
              {same ? (there.own ? 'These are your prices from EProject.' : 'These are the prices EProject starts with. You can set your own there under Settings, Prices and payment.') : (
                <>Your EProject prices are {inWords(there)}. <button type="button" className="cp-link" onClick={() => to({ rate_pence: there.rate_pence, markup: there.markup, vat_rate: there.vat_rate })}>Use these</button></>
              )}
            </p>
          )}
        </>
      ) : beside ? (
        <div className="cp-two half">
          <Pounds label="Agreed price" value={v.quote_pence} set={(quote_pence) => to({ quote_pence })} hint="Excluding VAT" />
          {beside}
        </div>
      ) : (
        <Pounds label="Agreed price" optional value={v.quote_pence} set={(quote_pence) => to({ quote_pence })} hint="Excluding VAT" />
      )}
    </>
  )
}

/** Change how a job is charged (data/doing.ts), and say why where that cannot be done. */
export function reprice(job: ID, x: Partial<Priced>): (() => void) | undefined {
  const undo = doReprice(job, x)
  if (typeof undo === 'function') return undo
  say(undo)
}
export function SetPrice({ job, basis }: { job: ID; basis: Priced['basis'] }) {
  const all = useCp((s) => s.all)
  const j = useRow('jobs', job)
  const [x, setX] = useState<Priced>(() => ({ ...UNPRICED, ...all.money[job], basis, ...(basis === 'hourly' ? startWith(all) : {}) }))
  const ready = x.basis === 'hourly' ? !!x.rate_pence : x.quote_pence !== null
  const save = () => {
    const undo = reprice(job, x.basis === 'hourly' ? { basis: 'hourly', rate_pence: x.rate_pence, markup: x.markup, vat_rate: x.vat_rate } : { basis: 'price', quote_pence: x.quote_pence })
    if (!undo) return
    close()
    say('Pricing saved', { name: 'Undo', act: undo })
  }
  return (
    <Sheet
      mid
      title="Pricing"
      more={j && <Tag>{j.number}</Tag>}
      foot={<Btn as="lead" big disabled={!ready} onClick={save}>Save</Btn>}
    >
      <Pricing headed value={x} set={(y) => setX({ ...x, ...y })} />
    </Sheet>
  )
}

// ── what has been quoted and invoiced in EProject ──

const DOES: Record<NonNullable<Told['does']>, string> = { price: 'Use as agreed price', invoice: 'Record invoice', correct: 'Use these figures', payment: 'Record payment', add: 'Add to this job', move: 'Move to this job' }
/** The quotes and the invoices made there for this job. What was accepted or sent is written down here by itself where that is plain (data/passing.ts), and the rest of it with a press. */
export function FromEProject({ job }: { job: Job }) {
  const all = useCp((s) => s.all)
  const there = theHost().eproject
  const d = useDrawn().find((x) => x.id === job.eproject)
  const m = useRow('money', job.id)
  // an account from before payments were kept has no VAT on an invoice either
  const full_ = useFull()
  // and one from before this has no place for which of them are whose
  const papered = useHas('invoices')
  const { got } = useAsked(async () => (d && there?.papers ? there.papers(d.id) : []), [d?.id, d?.updated, d?.has?.paper?.number, d?.has?.paper?.step])
  if (!d || !got?.length) return null
  const list = papersFor(full_ ? got : got.map((x) => ({ ...x, vat: 0 })), job, all)
  if (!list.length) return null
  const put = (x: Partial<Money>) => (m ? set('money', job.id, x) : add('money', { id: job.id, ...x }))
  const use = (t: Told) => {
    const undo = (act: () => void) => ({ name: 'Undo', act })
    const number = t.number.slice(0, 60)
    // which of them are this job's is kept with its figures, so that they are not used for another as well
    const papers = papersWith(m, t)
    // taken back on a job that it would be written down on by itself, it is known to have been here, so that it is not put back
    const [theirs, before] = t.papers ? [{ papers }, { papers: onlyJob(d.id, Object.values(all.jobs)) ? papers : (m?.papers ?? []) }] : [{}, {}]
    if (t.does === 'payment') return open(<TakePayment job={job.id} sum={t.net} />)
    if (t.does === 'price') {
      const was = { ...(m?.basis === 'hourly' ? { basis: m.basis } : {}), quote_pence: m?.quote_pence ?? null, ...before }
      put({ ...(m?.basis === 'hourly' ? { basis: 'price' as const } : {}), quote_pence: t.net, ...theirs })
      return say(`Agreed price set to ${pounds(t.net)}`, undo(() => set('money', job.id, was)))
    }
    if (t.does === 'add' || t.does === 'move') {
      const from = t.other
      const name = t.words.replace(/ \w+$/, '')
      const bring = () => {
        const back = from && change('money', from.job.id, { papers: from.papers, quote_pence: from.price })
        // what was agreed goes on the price. One for a job by the hour is offered as its price once it is here
        const more = t.agreed && m?.basis !== 'hourly' ? { quote_pence: Number(m?.quote_pence ?? 0) + t.net } : {}
        put({ ...more, ...theirs })
        say(from ? `${name} moved from ${from.job.number}` : 'quote_pence' in more ? `Agreed price set to ${pounds(more.quote_pence!)}` : `${name} added to this job`, undo(() => {
          set('money', job.id, { ...('quote_pence' in more ? { quote_pence: m?.quote_pence ?? null } : {}), ...before })
          back?.()
        }))
      }
      if (!from) return bring()
      return sure({ title: `Move this from ${from.job.number}?`, yes: 'Move to this job', act: bring, children: `${name}, ${pounds(t.net)} before VAT, is recorded on ${[from.job.number, from.job.title].filter(Boolean).join(', ')}.${t.agreed && from.price !== (all.money[from.job.id]?.quote_pence ?? null) ? (from.price ? ` Its agreed price becomes ${pounds(from.price)}.` : ' It is then left without an agreed price.') : ''}` })
    }
    if (m?.basis !== 'hourly') {
      const undoIt = recordInvoice(job, t)
      return say(t.does === 'correct' ? 'Invoice updated' : 'Invoice recorded', undo(() => (undoIt(), t.papers && set('money', job.id, { papers: onlyJob(d.id, Object.values(all.jobs)) ? papersWith(m, t, number || job.number) : (m?.papers ?? []) }))))
    }
    const c = all.charges[t.charge ?? '']
    const due = standingOf(all, job.id)!.due
    const row = { on_day: t.on, number, ...putAgainst(t.net, { labour: due.labour + Number(c?.labour_pence ?? 0), materials: due.materials + Number(c?.material_pence ?? 0) }), other_pence: 0, other_for: '', vat_pence: t.vat, ...(t.due ? { due_on: t.due } : {}) }
    put(theirs)
    const back = () => set('money', job.id, before)
    if (c) {
      const undoIt = change('charges', c.id, row)
      return say('Invoice updated', undo(() => (undoIt(), back())))
    }
    const id = addCharge({ job_id: job.id, ...row })
    say('Invoice recorded', undo(() => (del('charges', id), back())))
  }
  return (
    <Card title="Quotes and invoices in EProject" more={<Btn small as="plain" onClick={() => openThere(d.id)}>Open<ChevronRight size={16} /></Btn>}>
      <ul className="cp-offer cp-told">
        {list.map((t) => (
          <li key={t.key} className="cp-has">
            <span className="cp-grow">
              <span className="cp-b" style={{ display: 'block' }}>{t.words}</span>
              <span className="cp-num" style={{ display: 'block' }}>{pounds(t.net)}{t.vat > 0 && <span className="cp-2"> plus {pounds(t.vat)} VAT</span>}</span>
              {(t.more || t.hint) && <span className="cp-2 cp-sm" style={{ display: 'block' }}><Dotted of={t.more.split(' · ')} />{t.more && t.hint && <br />}{t.hint}</span>}
              {t.other && <span className="cp-sm" style={{ display: 'block' }}>Recorded on <button type="button" className="cp-link" onClick={() => go('job', { id: t.other!.job.id, tab: 'money' })}>{[t.other.job.number, t.other.job.title].filter(Boolean).join(', ')}</button></span>}
            </span>
            {t.does && (papered || (t.does !== 'add' && t.does !== 'move')) ? <Btn small onClick={() => use(t)}>{DOES[t.does]}</Btn> : t.same && <Pill look="good">Recorded</Pill>}
          </li>
        ))}
      </ul>
    </Card>
  )
}

// ── how it stands ──

/** With the VAT, where there is any. */
const withVat = (terms: Terms) => (terms.vat ? 'including VAT' : '')
const AddThings = ({ job, small }: { job: ID; small?: boolean }) => (
  <>
    <Btn small={small} onClick={() => open(<TimeForm job={job} />)}><Clock size={16} />Add time</Btn>
    <Btn small={small} onClick={() => open(<ReceiptForm job={job} />)}><ReceiptText size={16} />Add receipt or invoice</Btn>
    <Btn small={small} onClick={() => open(<AddMaterial job={job} />)}><PackagePlus size={16} />Add materials</Btn>
  </>
)
/** What is not in the figures, and why. */
function Missing({ is }: { is: Standing }) {
  const now = useNow()
  const me = useMe()
  return (
    <>
      {!is.terms.rate && <Note>No hourly rate has been entered for this job, so labour is not included.</Note>}
      {is.running.map((t) => (
        <Note key={t.id} as="info"><Name who={t.staff_id} first /> clocked in at {timeOf(t.starts)}{dayOf(t.starts) !== today() && ` ${saying(dayOf(t.starts))}`}. This time ({span(minsOf(t, now) / 60)}, {pounds(forTime(minsOf(t, now), is.terms.rate))} so far) is added when {t.staff_id === me.id ? 'you clock' : 'they clock'} out.</Note>
      ))}
      {is.bare.length > 0 && (
        <Note more={<Btn small onClick={() => openPiece(is.bare[0])}>Add price</Btn>}>
          {is.bare.length === 1 ? 'One item has no price and is not included: ' : `${is.bare.length} items have no price and are not included: `}{is.bare.map((b) => b.name).slice(0, 3).join(', ')}{is.bare.length > 3 && ` and ${is.bare.length - 3} more`}.
        </Note>
      )}
      {is.due.net < 0 && <Note>{pounds(-is.due.net)} more has been invoiced than the time and materials recorded. Add the time and materials it was for, so that the figures are right.</Note>}
    </>
  )
}
function openPiece(p: Piece): void {
  const { all } = useCp.getState()
  if (p.t === 'times') open(<TimeForm was={all.times[p.id]} />)
  if (p.t === 'bills') open(<BillForm was={all.bills[p.id]} />)
  if (p.t === 'materials') open(<AddMaterial job={all.materials[p.id].job_id} was={all.materials[p.id]} />)
  if (p.t === 'costs') open(<CostForm was={all.costs[p.id]} />)
}

/** Where a job is up to and where its money stands, before anything else about it. */
export function WhereItStands({ job, whole }: { job: Job; /** On the page that has the rest of it. */ whole?: boolean }) {
  const all = useCp((s) => s.all)
  const can = useHourly()
  const m = useRow('money', job.id)
  const had = usePaid(job.id)
  const is = standingOf(all, job.id)
  const times = useRows('times').filter((t) => t.job_id === job.id && t.ends)
  const next = nextVisit(useRows('visits'), job.id)
  const me = useMe()
  const on = useRows('times').filter((t) => t.job_id === job.id && !t.ends)
  const there = on.some((t) => t.staff_id === me.id) ? me.id : on[0]?.staff_id
  const been = new Set(times.map((t) => dayOf(t.starts))).size
  const got = received(had)
  const open_ = isLive(job)
  const upTo = [
    been ? `${been} ${been === 1 ? 'visit' : 'visits'} so far, ${span(times.reduce((n, t) => n + minsOf(t), 0) / 60)} in total` : 'No time recorded yet',
    open_ && (there ? `${there === me.id ? 'you are' : 'somebody is'} there now` : next && next.starts <= new Date().toISOString() ? `visit booked for today from ${timeOf(next.starts)}` : next ? `next visit ${saying(dayOf(next.starts))}${next.all_day ? '' : ` at ${timeOf(next.starts)}`}` : job.status === 'unfinished' ? 'return visit not scheduled' : ''),
  ].filter(Boolean).join(' · ')
  const paid = { name: 'Received', value: pounds(got), than: balance(m, had) > 0 ? `${pounds(balance(m, had))} outstanding` : owed(m) > 0 && m?.paid_on ? 'Paid in full' : undefined }
  const more = !whole && <Btn small as="plain" onClick={() => turn({ tab: 'money' })}>Financials<ChevronRight size={16} /></Btn>
  if (is)
    return (
      <Card title="Where this job stands" more={more}>
        <div className="cp-col">
          <p className="cp-2">{upTo}</p>
          <div className="cp-figures">
            <Figure name="Charge to date" value={pounds(is.sofar.total)} than={[is.terms.vat && `${pounds(is.sofar.net)} before VAT`, !is.terms.vat && `${pounds(is.sofar.labour)} labour`].filter(Boolean).join('')} />
            <Figure name="Invoiced" value={pounds(is.sent.total)} than={invoicesSaid(listOf(all, 'charges').filter((c) => c.job_id === job.id).length)} />
            <Figure {...paid} />
            <div className="cp-figure cp-due">
              <span className="cp-label">To charge now</span>
              <span className="cp-big cp-num">{pounds(Math.max(0, is.due.total))}</span>
              <span className="cp-sm cp-2">{is.due.total > 0 ? withVat(is.terms) || 'not yet invoiced' : is.sofar.total ? 'Everything is invoiced' : 'Nothing recorded yet'}</span>
            </div>
          </div>
          <Missing is={is} />
          <div className="cp-btns">
            {is.due.total > 0 && <Btn as="lead" onClick={() => open(<InvoiceSheet job={job.id} />)}><Plus size={16} />Record invoice</Btn>}
            <AddThings job={job.id} />
          </div>
        </div>
      </Card>
    )
  if (whole) return null
  const spent = profits(all).get(job.id)
  return (
    <Card title="Where this job stands" more={more}>
      <div className="cp-col">
        <p className="cp-2">{upTo}</p>
        {m?.quote_pence || owed(m) > 0 ? (
          <>
          <div className="cp-figures">
            <Figure name="Agreed price" value={m?.quote_pence ? pounds(m.quote_pence) : 'Not set'} than={m?.quote_pence ? 'Before VAT' : undefined} />
            <Figure name="Costs to date" value={pounds(spent ? spent.worth - spent.left : 0)} than="Labour and materials" />
            <Figure name="Invoiced" value={pounds(m?.invoiced_on ? owed(m) : 0)} than={m?.invoiced_on ? dated(m.invoiced_on) : 'Not invoiced'} />
            <Figure {...paid} />
          </div>
          {can && open_ && <div className="cp-btns"><Btn small onClick={() => open(<SetPrice job={job.id} basis="price" />)}>Change pricing</Btn></div>}
          </>
        ) : (
          <>
            <p>This job has no price yet. {can ? 'Choose how it is charged to see what it comes to.' : 'Enter the agreed price to see what it comes to.'}</p>
            <div className="cp-btns">
              {can && <Btn as="lead" onClick={() => open(<SetPrice job={job.id} basis="hourly" />)}>Hourly rate plus materials</Btn>}
              <Btn onClick={() => open(<SetPrice job={job.id} basis="price" />)}>Agreed price</Btn>
            </div>
          </>
        )}
      </div>
    </Card>
  )
}
const invoicesSaid = (n: number) => (n ? `${n} ${n === 1 ? 'invoice' : 'invoices'}` : 'No invoices yet')

/** One thing that is charged for, in a line. */
function PieceRow({ p, terms }: { p: Piece; terms: Terms }) {
  const me = useMe()
  return (
    <Item press={() => openPiece(p)}>
      <span className="cp-grow">
        <span className="cp-b">{p.t !== 'times' ? p.name : p.name === me.id ? 'Your labour' : <>Labour, <Name who={p.name} first /></>}</span>
        <span className="cp-2 cp-sm" style={{ display: 'block' }}>{p.t === 'times' ? `${span(p.mins / 60)} at ${pounds(terms.rate)} an hour` : `Cost ${pounds(p.cost)}${terms.markup ? ` plus ${percent(terms.markup)}` : ''}`}</span>
      </span>
      <b className="cp-b cp-num">{pounds(p.pence)}</b>
    </Item>
  )
}
/** What a job comes to, line by line, down to what there is to charge now. */
const Totals = ({ is }: { is: Standing }) => (
  <dl className="cp-dl cp-sums">
    <dt>Labour, {span(is.mins / 60)}</dt><dd>{pounds(is.sofar.labour)}</dd>
    <dt>Materials{is.terms.markup > 0 && is.cost > 0 && `, cost ${pounds(is.cost)} plus ${percent(is.terms.markup)}`}</dt><dd>{pounds(is.sofar.materials)}</dd>
    {is.sofar.other !== 0 && <><dt>{is.sofar.other > 0 ? 'Other charges' : 'Discount'}</dt><dd>{pounds(is.sofar.other)}</dd></>}
    {!!is.terms.vat && <><dt>VAT at {percent(is.terms.vat)}</dt><dd>{pounds(is.sofar.vat)}</dd></>}
    <dt className="cp-sumrow cp-b">Charge to date</dt><dd className="cp-sumrow">{pounds(is.sofar.total)}</dd>
    <dt>Already invoiced</dt><dd>{is.sent.total ? `−${pounds(is.sent.total)}` : pounds(0)}</dd>
    <dt className="cp-sumrow cp-h">To charge now</dt><dd className="cp-sumrow cp-h">{pounds(Math.max(0, is.due.total))}</dd>
  </dl>
)

/** The time and the materials, by the day, and what they add up to. */
export function Statement({ job }: { job: Job }) {
  const is = useCp((s) => standingOf(s.all, job.id))
  if (!is) return null
  return (
    <Card className="none" title="Time and materials" more={is.days.length > 0 && <Btn small onClick={() => open(<JobFigures job={job} />)}><Pencil size={15} />Edit</Btn>}>
      {is.days.map((d) => (
        <section key={d.day} className="cp-visited">
          <h3 className="cp-row far"><span>{near(d.day) === 'Today' ? `Today, ${brief(d.day)}` : long(d.day)}</span><span className="cp-num">{pounds(d.labour + d.materials)}</span></h3>
          <div className="cp-list">{d.pieces.map((p) => <PieceRow key={p.t + p.id} p={p} terms={is.terms} />)}</div>
        </section>
      ))}
      {is.days.length ? <div className="cp-reckon"><Totals is={is} /></div> : <Empty icon={<Clock />} title="Nothing recorded yet">Time is added when you clock in and out of this job, or by hand. Materials come from the receipts, supplier invoices and items added to it.</Empty>}
      {is.kept.length > 0 && <p className="cp-hint cp-aside">{is.kept.length === 1 ? '1 receipt is' : `${is.kept.length} receipts are`} kept as a record only, and not charged: {pounds(is.kept.reduce((n, p) => n + p.cost, 0))}</p>}
    </Card>
  )
}

// ── invoices ──

export function Invoices({ job }: { job: Job }) {
  const had = usePaid(job.id)
  const m = useRow('money', job.id)
  const charges = useCp((s) => s.all.charges)
  const list = useInvoices(job.id)
  return (
    <Card className="none" title="Invoices" more={<Btn small onClick={() => open(<InvoiceSheet job={job.id} />)}><Plus size={16} />Record invoice</Btn>}>
      {list.length ? (
        <>
          <div className="cp-list">
            {list.map((x) => (
              <Item key={x.charge} press={() => open(<InvoiceSheet job={job.id} was={charges[x.charge!]} />)} act={<Btn small as="plain" icon="Send invoice" onClick={() => open(<InvoicePaper job={job.id} charge={x.charge} />)}><Send size={17} /></Btn>}>
                <span className="cp-grow"><span className="cp-b">{x.number || 'No number'}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>{full(x.on)}{x.paid > 0 && !x.settled && ` · ${pounds(x.left)} outstanding`}</span></span>
                {x.settled ? <Pill look="good">Paid</Pill> : <LateFor invoice={x} />}
                <b className="cp-b cp-num">{pounds(x.total)}</b>
              </Item>
            ))}
          </div>
          {balance(m, had) > 0 && <div className="cp-row far cp-foot"><span className="cp-2">{pounds(balance(m, had))} outstanding</span><Btn small onClick={() => open(<TakePayment job={job.id} />)}>Record payment</Btn></div>}
        </>
      ) : (
        <Empty title="No invoices recorded">Record an invoice after each visit, or one at the end. Anything not yet invoiced stays under “To charge now”.</Empty>
      )}
    </Card>
  )
}

/** One invoice: everything that has not been charged for yet, unless some of it is left for the next. */
export function InvoiceSheet({ job, was }: { job: ID; was?: Charge }) {
  const all = useCp((s) => s.all)
  const j = useRow('jobs', job)
  const is = standingOf(all, job)
  const others = listOf(all, 'charges').filter((c) => c.job_id === job && c.id !== was?.id)
  const terms = is?.terms ?? termsOf(undefined)
  // what it could be for: what is left, and what is on this one already
  const could = nextFor({ labour: (is?.due.labour ?? 0) + Number(was?.labour_pence ?? 0), materials: (is?.due.materials ?? 0) + Number(was?.material_pence ?? 0) })
  const [labour, setLabour] = useState<number | null>(was ? Number(was.labour_pence) : could.labour)
  const [materials, setMaterials] = useState<number | null>(was ? Number(was.material_pence) : could.materials)
  const [extra, setExtra] = useState<'none' | 'more' | 'less'>(!was || !Number(was.other_pence) ? 'none' : was.other_pence > 0 ? 'more' : 'less')
  const [other, setOther] = useState<number | null>(was && Number(was.other_pence) ? Math.abs(was.other_pence) : null)
  const [what, setWhat] = useState(was?.other_for ?? '')
  const [on, setOn] = useState(was?.on_day ?? today())
  const [number, setNumber] = useState(was?.number ?? nextNumber(j?.number ?? '', others))
  const has = useHas('invoices')
  const day = on || today()
  // how long there is to pay it: the day it is due goes with the day on it
  const [term, setTerm] = useState(() => daysBetween(day, was?.due_on ?? dueAfter(job, day)))
  const row = { labour_pence: labour ?? 0, material_pence: materials ?? 0, other_pence: extra === 'none' ? 0 : (extra === 'less' ? -1 : 1) * (other ?? 0) }
  const net = row.labour_pence + row.material_pence + row.other_pence
  const vat = was && net === sumOf(was).net ? Number(was.vat_pence) : vatOn(net, terms)
  const left = could.labour + could.materials - row.labour_pence - row.material_pence
  const again = number.trim() && others.some((c) => c.number.trim().toUpperCase() === number.trim().toUpperCase())
  const save = () => {
    const full_ = { ...row, vat_pence: vat, other_for: extra === 'none' ? '' : what.trim(), on_day: day, number: number.trim(), ...(has ? { due_on: addDays(day, term) } : {}) }
    close()
    if (was) return say('Invoice updated', { name: 'Undo', act: change('charges', was.id, full_) })
    const id = addCharge({ job_id: job, ...full_ })
    // it is there to be looked at and sent, which is what comes next
    open(<InvoicePaper job={job} charge={id} />)
    say('Invoice recorded', { name: 'Undo', act: () => (close(), del('charges', id)) })
  }
  return (
    <Sheet title={was ? `Invoice ${was.number}`.trim() : 'Record invoice'} more={j && j.number !== was?.number && <Tag>{j.number}</Tag>} foot={<Btn as="lead" big disabled={net < 0 || net + vat === 0} onClick={save}>{was ? 'Save' : `Record invoice for ${pounds(net + vat)}`}</Btn>}>
      <div className="cp-two half">
        <Text label="Invoice number" value={number} set={(x) => setNumber(x.slice(0, 60))} bad={again && 'This number is already on another invoice for this job.'} />
        <Text label="Invoice date" type="date" value={on} set={setOn} />
        {has && (
          <Field label="Payment due" bad={term < 0 && 'This is before the invoice date.'} hint={term === 0 ? 'On the invoice date' : `${term} ${term === 1 ? 'day' : 'days'} after the invoice date`}>
            {(id) => <DayBox id={id} value={addDays(day, term)} set={(d) => d && setTerm(daysBetween(day, d))} />}
          </Field>
        )}
      </div>
      <div className="cp-two half">
        <Pounds label="Labour" value={labour} set={setLabour} hint={terms.rate && could.labour > 0 ? `${span(could.labour / terms.rate)} at ${pounds(terms.rate)} to charge` : 'No time to charge'} />
        <Pounds label="Materials" value={materials} set={setMaterials} hint={could.materials > 0 ? `${pounds(could.materials)} to charge${terms.markup ? ', with mark-up' : ''}` : 'No materials to charge'} />
      </div>
      <Named label="Anything else">
        <Seg full label="Anything else" value={extra} set={setExtra} options={[['none', 'Nothing'], ['more', 'Extra charge'], ['less', 'Discount']]} />
      </Named>
      {extra !== 'none' && (
        <div className="cp-two half">
          <Pounds label={extra === 'less' ? 'Discount' : 'Extra charge'} value={other} set={setOther} hint={terms.vat ? 'Excluding VAT' : undefined} />
          <Text label="What it is for" optional value={what} set={(x) => setWhat(x.slice(0, 200))} placeholder={extra === 'less' ? 'Agreed on site' : 'Call-out, parking'} />
        </div>
      )}
      <dl className="cp-dl cp-sums cp-sum">
        {!!terms.vat && <><dt>Before VAT</dt><dd>{pounds(net)}</dd><dt>VAT at {percent(terms.vat)}</dt><dd>{pounds(vat)}</dd></>}
        <dt className="cp-h">Total to charge</dt><dd className="cp-h">{pounds(net + vat)}</dd>
      </dl>
      {left > 0 && <Note as="info">{pounds(left)} of the work so far{terms.vat ? ', before VAT,' : ''} will be left for the next invoice. To take it off instead, enter a discount.</Note>}
      {left < 0 && <Note>This is {pounds(-left)} more than the time and materials recorded. To charge for something else, enter it as an extra charge.</Note>}
      {net < 0 && <Note>The discount is more than the invoice.</Note>}
      {was && (
        <Btn as="bad" onClick={() => sure({ title: 'Delete invoice?', children: 'What it was for goes back to being charged. Payments that have been recorded are kept.', yes: 'Delete invoice', as: 'stop', act: () => (del('charges', was.id), close(), say('Invoice deleted', { name: 'Undo', act: () => add('charges', was) })) })}>
          <Trash2 size={16} />
          Delete invoice
        </Btn>
      )}
    </Sheet>
  )
}

// ── at the end of a visit ──

/** The creator has just finished a visit: what it comes to, and what to charge for it now. */
export function AfterVisit({ job: id, done, day = today() }: { job: ID; /** The whole job is. */ done: boolean; /** When the visit began. One that went past midnight, or that they forgot to clock out of, is not today's. */ day?: Day }) {
  const job = useRow('jobs', id)
  const c = useClientOf(job)
  const is = useCp((s) => standingOf(s.all, id))
  if (!job || !is) return null
  const now = is.days.find((d) => d.day === day)
  const old = day !== today()
  const before = is.due.net - (now ? now.labour + now.materials : 0)
  return (
    <Sheet
      title={done ? 'Job completed' : 'Visit recorded'}
      more={<Tag>{job.number}</Tag>}
      loses={false}
      foot={<><Btn onClick={close}>Not yet</Btn><Btn as="lead" disabled={is.due.total <= 0} onClick={() => (close(), open(<InvoiceSheet job={id} />))}>Record invoice</Btn></>}
    >
      <div className="cp-row" style={{ gap: 14 }}>
        <span className="cp-done-mark"><Check size={17} /></span>
        <div className="cp-grow">
          <div className="cp-b">{called(job, c)}</div>
          <div className="cp-2 cp-sm">{[c?.name, done ? 'All work is finished' : 'A return visit is needed'].filter(Boolean).join(' · ')}</div>
        </div>
      </div>
      <div className="cp-card none">
        <section className="cp-visited">
          <h3 className="cp-row far"><span>{old ? `Visit on ${short(day)}` : 'Today’s visit'}</span><span className="cp-num">{pounds(now ? now.labour + now.materials : 0)}</span></h3>
          {now && <div className="cp-list">{now.pieces.map((p) => <PieceRow key={p.t + p.id} p={p} terms={is.terms} />)}</div>}
        </section>
        <div className="cp-reckon">
          <dl className="cp-dl cp-sums">
            {before !== 0 && <><dt>{before > 0 ? 'Earlier work not yet invoiced' : 'Already invoiced'}</dt><dd>{pounds(before)}</dd></>}
            {!!is.terms.vat && <><dt>VAT at {percent(is.terms.vat)}</dt><dd>{pounds(is.due.vat)}</dd></>}
            <dt className={cls('cp-h', (before !== 0 || !!is.terms.vat) && 'cp-sumrow')}>To charge now</dt><dd className={cls('cp-h', (before !== 0 || !!is.terms.vat) && 'cp-sumrow')}>{pounds(Math.max(0, is.due.total))}</dd>
          </dl>
        </div>
      </div>
      {!now?.mins && !is.running.length && <Note>No time has been recorded for {old ? 'this visit' : 'today'}, so labour is not included. Add the hours you worked.</Note>}
      <Missing is={is} />
      <div className="cp-btns"><AddThings job={id} /></div>
      {done && <NotYet job={id} />}
    </Sheet>
  )
}
