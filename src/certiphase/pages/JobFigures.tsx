// The hours and the costs of a job in one place, to be put right once it is done as well as while it goes on. What is typed here takes
// the place of what was there. To add to it is something else, and says so.

import { Clock, PackagePlus, RotateCcw, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { add, change, del, useCp, useHas, useMe, useRow, useRows } from '../data/store'
import { boughtFor, costOf, isHourly, type Piece, standingOf, termsOf } from '../model/charge'
import { type Fixes, inLine, LONGEST, nothingPut, timesFor, withFixes } from '../model/figures'
import { worked } from '../model/hours'
import { pounds } from '../model/money'
import { NONE, profits } from '../model/profit'
import type { ID, Job, Material, Time } from '../model/types'
import { brief, dayOf, meets, span, timeOf, today } from '../model/when'
import { Tag } from '../ui/brand'
import { Btn, cls, Face, isNumeral, Name, Note, numberIn, Pounds, Sheet, Tick, useAmount } from '../ui/kit'
import { close, open, say } from '../ui/nav'
import { Percent, percent, reprice } from './Charges'
import { AddMaterial } from './JobSheets'
import { HoursBox, TimeForm } from './Times'

/** An amount with nothing round it, for a line in a list. */
function PriceBox({ label, value, set }: { label: string; value: number | null; set: (v: number | null) => void }) {
  const [text, put] = useAmount(value, set)
  return (
    <div className="cp-with cp-each">
      <span className="cp-before">£</span>
      <input className="cp-input cp-num" inputMode="decimal" autoComplete="off" aria-label={label} placeholder="0" value={text} onFocus={(e) => e.currentTarget.select()} onChange={(e) => put(e.target.value)} />
    </div>
  )
}
function QtyBox({ label, value, set }: { label: string; value: number; set: (v: number) => void }) {
  const [text, setText] = useState(String(value))
  return (
    <input
      className="cp-input cp-num cp-qty"
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        if (!isNumeral(e.target.value)) return
        setText(e.target.value)
        set(numberIn(e.target.value) ?? 0)
      }}
      onBlur={() => setText(String(numberIn(text) ?? 0))}
    />
  )
}
/** One thing on the job, with its boxes, and the way to take it out. */
function Line({ name, more, out, flip, hint, children }: { name: ReactNode; more: ReactNode; out?: boolean; flip?: () => void; hint?: ReactNode; children?: ReactNode }) {
  return (
    <li className={cls('cp-fix', out && 'out')}>
      <span className="cp-fix-name">
        {name}
        <span className="cp-2 cp-sm">{more}</span>
      </span>
      <span className="cp-fix-boxes">
        {!out && children}
        {flip && (out ? <Btn small onClick={flip}><RotateCcw size={15} />Keep</Btn> : <Btn small as="plain" icon="Remove" onClick={flip}><X size={17} /></Btn>)}
      </span>
      {hint && !out && <span className="cp-hint cp-fix-hint">{hint}</span>}
    </li>
  )
}
const Part = ({ title, more, children }: { title: string; more?: ReactNode; children: ReactNode }) => (
  <section className="cp-fixes">
    <div className="cp-row far"><h3 className="cp-h">{title}</h3>{more}</div>
    {children}
  </section>
)

export function JobFigures({ job }: { job: Job }) {
  const all = useCp((s) => s.all)
  const me = useMe()
  const can = useHas('record_only')
  const m = useRow('money', job.id)
  const hourly = isHourly(m)
  const times = useRows('times').filter((t) => t.job_id === job.id).sort((a, b) => (a.starts < b.starts ? 1 : -1))
  const materials = useRows('materials').filter((x) => x.job_id === job.id && x.state !== 'spare').sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  const [typed, setTyped] = useState<Record<ID, number | undefined>>({})
  const [f, setF] = useState<Fixes>(nothingPut)
  const [bill, setBill] = useState(false)
  const put = (x: Partial<Fixes>) => setF((was) => ({ ...was, ...x }))
  const flip = (id: ID) => put({ out: f.out.includes(id) ? f.out.filter((x) => x !== id) : [...f.out, id] })
  const wrong = (id: ID) => !f.out.includes(id) && id in typed && !(typed[id] && typed[id]! <= LONGEST)

  // only what is not as it was: an entry put back to the hours that it had is not touched
  const mins = (t: Time) => Math.round(worked(t) * 60)
  const fixed: Fixes = {
    ...f,
    times: Object.fromEntries(times.filter((t) => t.ends && typed[t.id] && typed[t.id] !== mins(t)).map((t) => [t.id, typed[t.id]!])),
    materials: Object.fromEntries(materials.filter((x) => f.materials[x.id] && (f.materials[x.id].qty !== Number(x.qty) || f.materials[x.id].pence !== x.pence)).map((x) => [x.id, f.materials[x.id]])),
  }
  const then = withFixes(all, job.id, fixed)
  const own = isHourly(then.money[job.id]) && termsOf(then.money[job.id]).vat === null
  const bought = boughtFor(all, job.id, own)
  const receipts = [...bought.counted, ...bought.kept, ...bought.bare].filter((p) => p.t !== 'materials')
  const record = (p: Piece) => (p.t === 'bills' ? f.bills[p.id] : f.costs[p.id]) ?? bought.kept.includes(p)
  const setRecord = (p: Piece, to: boolean) => put(p.t === 'bills' ? { bills: { ...f.bills, [p.id]: to } } : { costs: { ...f.costs, [p.id]: to } })

  const [was, now] = [standingOf(all, job.id), standingOf(then, job.id)]
  const [before, after] = [profits(all).get(job.id) ?? NONE, profits(then).get(job.id) ?? NONE]
  const line = inLine(all, then, job.id)
  const due = f.money.quote_pence === undefined ? (m?.quote_pence ?? null) : f.money.quote_pence
  const same = { rate: f.money.rate_pence === undefined || f.money.rate_pence === (m?.rate_pence ?? null), markup: f.money.markup === undefined || Number(f.money.markup ?? 0) === Number(m?.markup ?? 0), quote: due === (m?.quote_pence ?? null) }
  const money = { ...(same.rate ? {} : { rate_pence: f.money.rate_pence }), ...(same.markup ? {} : { markup: f.money.markup }), ...(same.quote ? {} : { quote_pence: due }) }
  const flipped = receipts.filter((p) => record(p) !== bought.kept.includes(p))
  const some = Object.keys(fixed.times).length + Object.keys(fixed.materials).length + Object.keys(money).length + flipped.length + f.out.length + (bill && line ? 1 : 0)
  const bad = times.some((t) => wrong(t.id)) || (hourly && f.money.rate_pence === null)

  const save = () => {
    if (!some || bad) return
    const back: (() => void)[] = []
    for (const [id, n] of Object.entries(fixed.times)) if (!f.out.includes(id)) back.push(change('times', id, timesFor(all.times[id], n)))
    for (const [id, x] of Object.entries(fixed.materials)) if (!f.out.includes(id)) back.push(change('materials', id, x))
    for (const p of flipped) back.push(p.t === 'bills' ? change('bills', p.id, { record_only: record(p) }) : change('costs', p.id, { record_only: record(p) }))
    for (const id of f.out) {
      const t = all.times[id] ? 'times' as const : 'materials' as const
      const row = all[t][id]
      if (!row) continue
      del(t, id)
      back.push(() => add(t, row))
    }
    if (Object.keys(money).length) {
      const undo = reprice(job.id, money)
      if (undo) back.push(undo)
    }
    if (bill && line) back.push(line.charge ? change('charges', line.charge, line.row) : change('money', job.id, line.row))
    close()
    say('Hours and costs updated', { name: 'Undo', act: () => back.reverse().forEach((undo) => undo()) })
  }
  /** What it was, beside what it would be. */
  const was_ = (a: number, b: number) => (a === b ? null : <span className="cp-3 cp-sm"> was {pounds(a)}</span>)
  return (
    <Sheet
      wide
      title="Edit hours and costs"
      more={<Tag>{job.number}</Tag>}
      form={save}
      foot={
        <>
          <span className="cp-grow cp-fix-sum">
            <span className="cp-2 cp-sm">{hourly ? `Charge to date${now?.terms.vat ? ', with VAT' : ''}` : 'Cost of the job'}</span>
            <span><b className="cp-h cp-num">{pounds(hourly ? (now?.sofar.total ?? 0) : after.worth - after.left)}</b>{hourly ? was_(was?.sofar.total ?? 0, now?.sofar.total ?? 0) : was_(before.worth - before.left, after.worth - after.left)}</span>
          </span>
          <Btn as="lead" big disabled={!some || bad} onClick={save}>Save changes</Btn>
        </>
      }
    >
      <Part title="Hours" more={<Btn small as="plain" onClick={() => open(<TimeForm job={job.id} />)}><Clock size={15} />Add a separate entry</Btn>}>
        {times.length ? (
          <>
            <ul className="cp-fix-list">
              {times.map((t) => {
                const at = t.ends ? (typed[t.id] && !wrong(t.id) ? timesFor(t, typed[t.id]!) : { starts: t.starts, ends: t.ends }) : undefined
                const over = at && typed[t.id] && typed[t.id] !== mins(t) ? Object.values(all.times).find((x) => x.id !== t.id && x.staff_id === t.staff_id && !f.out.includes(x.id) && meets(x, at)) : undefined
                return (
                  <Line
                    key={t.id}
                    name={<span className="cp-row tight"><Face who={t.staff_id} size="s" /><span className="cp-b">{t.staff_id === me.id ? 'You' : <Name who={t.staff_id} first />}</span></span>}
                    more={<>{dayOf(t.starts) === today() ? 'Today' : brief(dayOf(t.starts))}, {at ? `${timeOf(at.starts)} to ${timeOf(at.ends)}` : `from ${timeOf(t.starts)}, still clocked in`}{t.break_mins > 0 && `, ${t.break_mins} min break`}</>}
                    out={f.out.includes(t.id)}
                    flip={t.ends ? () => flip(t.id) : undefined}
                    hint={wrong(t.id) ? <span className="bad" role="alert">Enter the hours worked, for example 7.5.</span> : over && `This overlaps another entry, ${timeOf(over.starts)} to ${over.ends ? timeOf(over.ends) : 'now'}.`}
                  >
                    {t.ends && <HoursBox label={`Hours worked on ${brief(dayOf(t.starts))}`} mins={t.id in typed ? typed[t.id] : mins(t)} set={(n) => setTyped((x) => ({ ...x, [t.id]: n }))} bad={wrong(t.id)} />}
                  </Line>
                )
              })}
            </ul>
            <p className="cp-hint">The hours you enter replace the ones that are there. They are changed on the timesheet as well.</p>
          </>
        ) : (
          <p className="cp-2">No time has been recorded for this job.</p>
        )}
      </Part>

      <Part title="Materials" more={<Btn small as="plain" onClick={() => open(<AddMaterial job={job.id} />)}><PackagePlus size={15} />Add materials</Btn>}>
        {materials.length ? (
          <ul className="cp-fix-list">
            {materials.map((x) => {
              const v: Pick<Material, 'qty' | 'pence'> = f.materials[x.id] ?? { qty: Number(x.qty), pence: x.pence }
              const on = x.bill_id ? all.bills[x.bill_id] : undefined
              const to = (y: Partial<typeof v>) => put({ materials: { ...f.materials, [x.id]: { ...v, ...y } } })
              return (
                <Line
                  key={x.id}
                  name={<span className="cp-b">{x.name}</span>}
                  more={v.pence === null ? 'No price' : `${pounds(costOf({ ...x, ...v }))} in total`}
                  out={f.out.includes(x.id)}
                  flip={() => flip(x.id)}
                  hint={on && !(f.bills[on.id] ?? on.record_only) ? `Counted with ${on.supplier ? `the invoice from ${on.supplier}` : 'the supplier’s invoice'}` : undefined}
                >
                  <QtyBox label={`Quantity of ${x.name}`} value={v.qty} set={(qty) => to({ qty })} />
                  <span className="cp-3">at</span>
                  <PriceBox label={`Price of each ${x.name}`} value={v.pence} set={(pence) => to({ pence })} />
                </Line>
              )
            })}
          </ul>
        ) : (
          <p className="cp-2">No materials have been recorded for this job.</p>
        )}
      </Part>

      {receipts.length > 0 && (
        <Part title="Receipts and supplier invoices">
          <ul className="cp-fix-list">
            {receipts.map((p) => (
              <Line key={p.id} name={<span className="cp-b">{p.name}</span>} more={`${brief(p.day)}, ${bought.bare.includes(p) ? 'no amount' : `${pounds(p.cost)}${own ? '' : ' before VAT'}`}`}>
                {can && <Tick className="cp-fix-tick" on={!record(p)} set={(on) => setRecord(p, !on)}>Add to cost</Tick>}
              </Line>
            ))}
          </ul>
          {can && <p className="cp-hint">One that is not added to the cost is still kept with the job, as a record only.</p>}
        </Part>
      )}

      <Part title={hourly ? 'Rate and mark-up' : 'Agreed price'}>
        {hourly ? (
          <div className="cp-two half">
            <Pounds label="Hourly rate" value={f.money.rate_pence === undefined ? (m?.rate_pence ?? null) : f.money.rate_pence} set={(rate_pence) => put({ money: { ...f.money, rate_pence } })} hint="Excluding VAT" />
            <Percent label="Mark-up on materials" value={f.money.markup === undefined ? (m?.markup ?? null) : f.money.markup} set={(markup) => put({ money: { ...f.money, markup } })} />
          </div>
        ) : (
          <div className="cp-two half">
            <Pounds label="Agreed price" value={due} set={(quote_pence) => put({ money: { ...f.money, quote_pence } })} hint="Excluding VAT" />
          </div>
        )}
      </Part>

      <dl className="cp-dl cp-sums cp-sum">
        {hourly && now ? (
          <>
            <dt>Labour, {span(now.mins / 60)}</dt><dd>{pounds(now.sofar.labour)}</dd>
            <dt>Materials{now.terms.markup > 0 && now.cost > 0 && `, cost ${pounds(now.cost)} plus ${percent(now.terms.markup)}`}</dt><dd>{pounds(now.sofar.materials)}</dd>
            {now.sofar.other !== 0 && <><dt>{now.sofar.other > 0 ? 'Other charges' : 'Discount'}</dt><dd>{pounds(now.sofar.other)}</dd></>}
            {!!now.terms.vat && <><dt>VAT at {percent(now.terms.vat)}</dt><dd>{pounds(now.sofar.vat)}</dd></>}
            <dt className="cp-sumrow cp-b">Charge to date</dt><dd className="cp-sumrow">{pounds(now.sofar.total)}</dd>
          </>
        ) : (
          <>
            <dt>Labour</dt><dd>{pounds(after.labour)}</dd>
            <dt>Materials</dt><dd>{pounds(after.parts)}</dd>
            {after.costs > 0 && <><dt>Expenses</dt><dd>{pounds(after.costs)}</dd></>}
            <dt className="cp-sumrow cp-b">Cost of the job</dt><dd className="cp-sumrow">{pounds(after.worth - after.left)}</dd>
            {after.worth > 0 && <><dt>Margin</dt><dd>{pounds(after.left)}</dd></>}
          </>
        )}
      </dl>
      {after.short && !hourly && <Note as="info">Labour has no cost for anybody without an hourly cost on their Details page.</Note>}
      {line && (
        <div className="cp-col tight">
          <Tick on={bill} set={setBill}>Change invoice {line.number} from {pounds(line.was)} to {pounds(line.now)} as well</Tick>
          <p className="cp-hint">{line.paid ? 'A payment has been recorded for this invoice, which stays as it is.' : 'If the customer has the invoice already, they will need the new one.'}</p>
        </div>
      )}
    </Sheet>
  )
}
